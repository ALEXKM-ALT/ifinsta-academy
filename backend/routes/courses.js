const express = require('express');
const router = express.Router();
const { getAuth, requireAuth, requireRole } = require('../middleware/auth');
const { awardBadgesForCourseCreated } = require('../lib/badges');

const courseSelect = `
  c.*,
  p.name as program_name,
  u.first_name as instructor_first_name,
  u.last_name as instructor_last_name,
  u.headline as instructor_headline,
  (SELECT COUNT(*) FROM modules m WHERE m.course_id = c.id) as module_count,
  (SELECT COUNT(*) FROM lessons l JOIN modules m ON l.module_id = m.id WHERE m.course_id = c.id) as lesson_count,
  (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) as enrollment_count,
  (SELECT ROUND(AVG(r.rating), 1) FROM reviews r WHERE r.course_id = c.id) as rating,
  (SELECT COUNT(*) FROM reviews r WHERE r.course_id = c.id) as review_count
`;

function ensureDefaultProgram(db) {
  const existing = db.get('SELECT id FROM programs LIMIT 1');
  if (existing) return existing.id;
  const school = db.run('INSERT INTO schools (name, description) VALUES (?, ?)', [
    'IFINSTA School', 'Default school created for new courses.'
  ]);
  const dept = db.run('INSERT INTO departments (school_id, name, description) VALUES (?, ?, ?)', [
    school.lastInsertRowid, 'General Studies', 'General programs.'
  ]);
  const program = db.run('INSERT INTO programs (department_id, name, description, duration_weeks) VALUES (?, ?, ?, ?)', [
    dept.lastInsertRowid, 'General Program', 'Flexible skills program.', 12
  ]);
  return program.lastInsertRowid;
}

// Get all courses with pagination
router.get('/', (req, res) => {
  const db = req.db;
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 12, 1), 100);
  const offset = (page - 1) * limit;
  const search = String(req.query.search || '').trim();
  const level = String(req.query.level || '').trim();
  const programId = req.query.program_id || '';
  const category = String(req.query.category || '').trim();
  const price = String(req.query.price || '').trim();
  const featured = String(req.query.featured || '').trim();

  const filters = [];
  const filterParams = [];

  if (search) {
    filters.push(' AND (c.title LIKE ? OR c.description LIKE ? OR p.name LIKE ? OR u.first_name LIKE ? OR u.last_name LIKE ?)');
    const like = `%${search}%`;
    filterParams.push(like, like, like, like, like);
  }
  if (level) {
    filters.push(' AND c.level = ?');
    filterParams.push(level);
  }
  if (programId) {
    filters.push(' AND c.program_id = ?');
    filterParams.push(programId);
  }
  if (category) {
    filters.push(' AND (c.category = ? OR c.title LIKE ? OR c.description LIKE ?)');
    filterParams.push(category, `%${category}%`, `%${category}%`);
  }
  if (price === 'free') {
    filters.push(' AND (c.is_free = 1 OR c.price = 0)');
  } else if (price === 'paid') {
    filters.push(' AND (c.is_free = 0 AND c.price > 0)');
  }
  if (featured === '1' || featured === 'true') {
    filters.push(' AND c.featured = 1');
  }

  const where = filters.join('');
  const courses = db.all(
    `SELECT ${courseSelect}
     FROM courses c
     LEFT JOIN programs p ON c.program_id = p.id
     LEFT JOIN users u ON c.created_by = u.id
     WHERE 1=1${where}
     ORDER BY c.featured DESC, c.created_at DESC LIMIT ? OFFSET ?`,
    [...filterParams, limit, offset]
  );
  const total = db.get(
    `SELECT COUNT(*) as count FROM courses c
     LEFT JOIN programs p ON c.program_id = p.id
     LEFT JOIN users u ON c.created_by = u.id
     WHERE 1=1${where}`,
    ...filterParams
  ).count;

  res.json({ courses, total, page, limit });
});

// Featured courses
router.get('/featured', (req, res) => {
  const db = req.db;
  const limit = Math.min(parseInt(req.query.limit) || 6, 12);
  const courses = db.all(
    `SELECT ${courseSelect}
     FROM courses c
     LEFT JOIN programs p ON c.program_id = p.id
     LEFT JOIN users u ON c.created_by = u.id
     ORDER BY c.featured DESC, c.created_at DESC LIMIT ?`,
    [limit]
  );
  res.json({ courses });
});

// Categories with counts
router.get('/categories', (req, res) => {
  const db = req.db;
  const rows = db.all(
    `SELECT COALESCE(NULLIF(TRIM(category), ''), 'Professional') as name, COUNT(*) as count
     FROM courses GROUP BY name ORDER BY count DESC`
  );
  res.json(rows);
});

// Public platform stats (used on the home page)
router.get('/stats', (req, res) => {
  const db = req.db;
  const learners = db.get("SELECT COUNT(*) as count FROM users WHERE role = 'student'").count;
  const courses = db.get('SELECT COUNT(*) as count FROM courses').count;
  const certificates = db.get("SELECT COUNT(*) as count FROM certificates WHERE status = 'issued'").count;
  const reviews = db.get('SELECT COUNT(*) as count FROM reviews').count;
  const avgRating = db.get('SELECT ROUND(AVG(rating), 1) as rating FROM reviews').rating || 0;
  res.json({ learners, courses, certificates, reviews, avg_rating: avgRating });
});

// Recent learner reviews (used on the home page)
router.get('/reviews/recent', (req, res) => {
  const db = req.db;
  const limit = Math.min(parseInt(req.query.limit) || 6, 12);
  const reviews = db.all(
    `SELECT r.*, u.first_name, u.last_name, u.headline, c.title as course_title, c.category
     FROM reviews r
     JOIN users u ON r.user_id = u.id
     JOIN courses c ON r.course_id = c.id
     WHERE r.rating >= 4
     ORDER BY r.created_at DESC LIMIT ?`,
    [limit]
  );
  res.json(reviews);
});

// Get course by ID with modules, lessons, reviews, instructor and related courses
router.get('/:id', (req, res) => {
  const db = req.db;
  const course = db.get(
    `SELECT ${courseSelect},
       d.name as department_name,
       s.name as school_name
     FROM courses c
     LEFT JOIN programs p ON c.program_id = p.id
     LEFT JOIN departments d ON p.department_id = d.id
     LEFT JOIN schools s ON d.school_id = s.id
     LEFT JOIN users u ON c.created_by = u.id
     WHERE c.id = ?`,
    [req.params.id]
  );
  if (!course) {
    return res.status(404).json({ error: 'Course not found' });
  }

  const modules = db.all('SELECT * FROM modules WHERE course_id = ? ORDER BY order_index, id', [req.params.id]);
  modules.forEach(module => {
    module.lessons = db.all(
      'SELECT id, module_id, title, content, video_url, duration_minutes, order_index, is_preview FROM lessons WHERE module_id = ? ORDER BY order_index, id',
      [module.id]
    );
  });

  course.modules = modules;
  course.lesson_count = modules.reduce((sum, m) => sum + (m.lessons ? m.lessons.length : 0), 0);

  const parseListField = (value) => {
    if (!value) return [];
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed;
    } catch { /* fall through to line split */ }
    return String(value).split(/\r?\n|\|/).map(s => s.trim()).filter(Boolean);
  };
  course.outcomes = parseListField(course.outcomes);
  course.requirements = parseListField(course.requirements);

  course.reviews = db.all(
    `SELECT r.*, u.first_name, u.last_name, u.avatar_url
     FROM reviews r JOIN users u ON r.user_id = u.id
     WHERE r.course_id = ? ORDER BY r.created_at DESC LIMIT 20`,
    [req.params.id]
  );

  course.instructor = course.instructor_first_name
    ? {
        first_name: course.instructor_first_name,
        last_name: course.instructor_last_name,
        headline: course.instructor_headline
      }
    : null;

  course.related = db.all(
    `SELECT ${courseSelect}
     FROM courses c
     LEFT JOIN programs p ON c.program_id = p.id
     LEFT JOIN users u ON c.created_by = u.id
     WHERE c.id != ? AND (c.category = ? OR c.program_id = ?)
     ORDER BY c.created_at DESC LIMIT 3`,
    [course.id, course.category, course.program_id]
  );

  res.json(course);
});

// Get course reviews
router.get('/:id/reviews', (req, res) => {
  const db = req.db;
  const reviews = db.all(
    `SELECT r.*, u.first_name, u.last_name, u.avatar_url
     FROM reviews r JOIN users u ON r.user_id = u.id
     WHERE r.course_id = ? ORDER BY r.created_at DESC LIMIT 100`,
    [req.params.id]
  );
  const summary = db.get(
    `SELECT ROUND(AVG(rating), 1) as rating, COUNT(*) as count,
       SUM(CASE WHEN rating = 5 THEN 1 ELSE 0 END) as five,
       SUM(CASE WHEN rating = 4 THEN 1 ELSE 0 END) as four,
       SUM(CASE WHEN rating = 3 THEN 1 ELSE 0 END) as three,
       SUM(CASE WHEN rating = 2 THEN 1 ELSE 0 END) as two,
       SUM(CASE WHEN rating = 1 THEN 1 ELSE 0 END) as one
     FROM reviews WHERE course_id = ?`,
    [req.params.id]
  );
  res.json({ reviews, summary: summary || { rating: 0, count: 0 } });
});

// Create or update my review (must be enrolled)
router.post('/:id/reviews', requireAuth, (req, res) => {
  const db = req.db;
  const rating = Math.max(1, Math.min(5, parseInt(req.body.rating, 10) || 0));
  const comment = String(req.body.comment || '').trim();
  if (!rating) return res.status(400).json({ error: 'Rating must be between 1 and 5.' });

  const course = db.get('SELECT * FROM courses WHERE id = ?', [req.params.id]);
  if (!course) return res.status(404).json({ error: 'Course not found' });

  const enrollment = db.get(
    'SELECT id FROM enrollments WHERE user_id = ? AND course_id = ?',
    [req.auth.id, req.params.id]
  );
  if (!enrollment && req.auth.role !== 'super_admin') {
    return res.status(403).json({ error: 'Enroll in the course before reviewing it.' });
  }

  const existing = db.get(
    'SELECT * FROM reviews WHERE user_id = ? AND course_id = ?',
    [req.auth.id, req.params.id]
  );
  if (existing) {
    db.run(
      'UPDATE reviews SET rating = ?, comment = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [rating, comment || null, existing.id]
    );
    return res.json({ id: existing.id, message: 'Review updated' });
  }

  const result = db.run(
    'INSERT INTO reviews (user_id, course_id, rating, comment) VALUES (?, ?, ?, ?)',
    [req.auth.id, req.params.id, rating, comment || null]
  );
  res.status(201).json({ id: result.lastInsertRowid, message: 'Review added' });
});

// Get enrolled students (instructor/admin)
router.get('/:id/students', requireRole('super_admin', 'instructor', 'tutor'), (req, res) => {
  const db = req.db;
  const course = db.get('SELECT * FROM courses WHERE id = ?', [req.params.id]);
  if (!course) return res.status(404).json({ error: 'Course not found' });
  if (req.auth.role !== 'super_admin' && String(course.created_by) !== String(req.auth.id)) {
    return res.status(403).json({ error: 'Not authorized for this course' });
  }
  const students = db.all(
    `SELECT u.id, u.first_name, u.last_name, u.email, u.avatar_url,
       e.id as enrollment_id, e.progress, e.completed, e.enrolled_at, e.payment_status
     FROM enrollments e JOIN users u ON e.user_id = u.id
     WHERE e.course_id = ? ORDER BY e.progress DESC`,
    [req.params.id]
  );
  res.json(students);
});

// Create course (instructor/admin)
router.post('/', requireRole('super_admin', 'instructor', 'tutor'), (req, res) => {
  const db = req.db;
  const {
    program_id, title, description, thumbnail_url, price, level, is_free,
    category, outcomes, requirements, duration_weeks, featured, language
  } = req.body || {};

  if (!title || String(title).trim().length < 3) {
    return res.status(400).json({ error: 'A course title of at least 3 characters is required.' });
  }
  if (level && !['beginner', 'intermediate', 'advanced'].includes(level)) {
    return res.status(400).json({ error: 'Invalid level.' });
  }

  const programId = program_id || ensureDefaultProgram(db);
  const result = db.run(
    `INSERT INTO courses
      (program_id, title, description, thumbnail_url, price, level, is_free, created_by,
       category, outcomes, requirements, duration_weeks, featured, language, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
    [
      programId,
      String(title).trim(),
      description || '',
      thumbnail_url || null,
      Number(price || 0),
      level || 'beginner',
      is_free || Number(price || 0) === 0 ? 1 : 0,
      req.auth.id,
      category || 'Professional',
      outcomes || null,
      requirements || null,
      duration_weeks ? Number(duration_weeks) : null,
      req.auth.role === 'super_admin' && featured ? 1 : 0,
      language || 'English'
    ]
  );

  const createdCourse = db.get('SELECT * FROM courses WHERE id = ?', [result.lastInsertRowid]);
  const badges = awardBadgesForCourseCreated(db, createdCourse, req.auth.id);

  res.status(201).json({ id: result.lastInsertRowid, message: 'Course created', badges });
});

// Update course
router.put('/:id', requireRole('super_admin', 'instructor', 'tutor'), (req, res) => {
  const db = req.db;
  const existing = db.get('SELECT * FROM courses WHERE id = ?', [req.params.id]);
  if (!existing) return res.status(404).json({ error: 'Course not found' });
  if (req.auth.role !== 'super_admin' && String(existing.created_by) !== String(req.auth.id)) {
    return res.status(403).json({ error: 'You can only edit your own courses.' });
  }

  const {
    title, description, thumbnail_url, price, level, is_free,
    category, outcomes, requirements, duration_weeks, featured, language
  } = req.body || {};

  db.run(
    `UPDATE courses SET title = ?, description = ?, thumbnail_url = ?, price = ?, level = ?,
       is_free = ?, category = ?, outcomes = ?, requirements = ?, duration_weeks = ?,
       featured = ?, language = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
    [
      title ?? existing.title,
      description ?? existing.description,
      thumbnail_url ?? existing.thumbnail_url,
      price ?? existing.price,
      level ?? existing.level,
      (is_free ?? existing.is_free) ? 1 : 0,
      category ?? existing.category,
      outcomes ?? existing.outcomes,
      requirements ?? existing.requirements,
      duration_weeks ?? existing.duration_weeks,
      req.auth.role === 'super_admin' ? ((featured ?? existing.featured) ? 1 : 0) : existing.featured,
      language ?? existing.language,
      req.params.id
    ]
  );

  res.json({ message: 'Course updated' });
});

// Delete course (admin or owner)
router.delete('/:id', requireRole('super_admin', 'instructor'), (req, res) => {
  const db = req.db;
  const existing = db.get('SELECT * FROM courses WHERE id = ?', [req.params.id]);
  if (!existing) return res.status(404).json({ error: 'Course not found' });
  if (req.auth.role !== 'super_admin' && String(existing.created_by) !== String(req.auth.id)) {
    return res.status(403).json({ error: 'You can only delete your own courses.' });
  }

  const lessonRows = db.all(
    'SELECT l.id FROM lessons l JOIN modules m ON l.module_id = m.id WHERE m.course_id = ?',
    [req.params.id]
  );
  lessonRows.forEach(l => db.run('DELETE FROM lesson_progress WHERE lesson_id = ?', [l.id]));
  db.run('DELETE FROM lessons WHERE module_id IN (SELECT id FROM modules WHERE course_id = ?)', [req.params.id]);
  db.run('DELETE FROM modules WHERE course_id = ?', [req.params.id]);
  db.run('DELETE FROM questions WHERE assessment_id IN (SELECT id FROM assessments WHERE course_id = ?)', [req.params.id]);
  db.run('DELETE FROM submissions WHERE assessment_id IN (SELECT id FROM assessments WHERE course_id = ?)', [req.params.id]);
  db.run('DELETE FROM assessments WHERE course_id = ?', [req.params.id]);
  db.run('DELETE FROM reviews WHERE course_id = ?', [req.params.id]);
  db.run('DELETE FROM live_classes WHERE course_id = ?', [req.params.id]);
  db.run('DELETE FROM tutor_assignments WHERE course_id = ?', [req.params.id]);
  db.run('DELETE FROM enrollments WHERE course_id = ?', [req.params.id]);
  db.run('DELETE FROM user_badges WHERE course_id = ?', [req.params.id]);
  db.run('DELETE FROM certificates WHERE course_id = ?', [req.params.id]);
  db.run('DELETE FROM courses WHERE id = ?', [req.params.id]);
  res.json({ message: 'Course deleted' });
});

module.exports = router;
