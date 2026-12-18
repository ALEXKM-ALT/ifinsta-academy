const express = require('express');
const router = express.Router();
const { getAuth, requireAuth, requireRole } = require('../middleware/auth');

function canAccessClass(db, auth, liveClass) {
  if (!auth) return false;
  if (auth.role === 'super_admin') return true;
  const course = db.get('SELECT created_by FROM courses WHERE id = ?', [liveClass.course_id]);
  if (course && String(course.created_by) === String(auth.id)) return true;
  const enrollment = db.get(
    'SELECT id FROM enrollments WHERE user_id = ? AND course_id = ?',
    [auth.id, liveClass.course_id]
  );
  return !!enrollment;
}

// Get live classes
router.get('/', (req, res) => {
  const db = req.db;
  const auth = getAuth(req);
  const courseId = req.query.course_id;
  let query = `SELECT lc.*, c.title as course_title, u.first_name, u.last_name
               FROM live_classes lc
               JOIN courses c ON lc.course_id = c.id
               LEFT JOIN users u ON lc.created_by = u.id`;
  const params = [];
  if (courseId) {
    query += ' WHERE lc.course_id = ?';
    params.push(courseId);
  }
  query += ' ORDER BY lc.scheduled_at DESC';
  const classes = db.all(query, ...params).map(lc => {
    const access = canAccessClass(db, auth, lc);
    if (!access) delete lc.meeting_url;
    lc.can_join = access;
    return lc;
  });
  res.json(classes);
});

// Upcoming classes for my enrolled courses
router.get('/upcoming', requireAuth, (req, res) => {
  const db = req.db;
  const classes = db.all(
    `SELECT lc.*, c.title as course_title
     FROM live_classes lc JOIN courses c ON lc.course_id = c.id
     WHERE (lc.course_id IN (SELECT course_id FROM enrollments WHERE user_id = ?)
        OR c.created_by = ?)
       AND lc.scheduled_at >= datetime('now')
     ORDER BY lc.scheduled_at ASC LIMIT 20`,
    [req.auth.id, req.auth.id]
  );
  res.json(classes);
});

// Create live class
router.post('/', requireRole('super_admin', 'instructor', 'tutor'), (req, res) => {
  const db = req.db;
  const { course_id, title, description, scheduled_at, duration_minutes, meeting_url } = req.body || {};
  if (!course_id || !title || !scheduled_at) {
    return res.status(400).json({ error: 'course_id, title and scheduled_at are required.' });
  }
  const course = db.get('SELECT * FROM courses WHERE id = ?', [course_id]);
  if (!course) return res.status(404).json({ error: 'Course not found' });
  if (req.auth.role !== 'super_admin' && String(course.created_by) !== String(req.auth.id)) {
    return res.status(403).json({ error: 'You can only schedule classes for your own courses.' });
  }
  const result = db.run(
    `INSERT INTO live_classes (course_id, title, description, scheduled_at, duration_minutes, meeting_url, created_by, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      course_id, title, description || '', scheduled_at, duration_minutes || 60,
      meeting_url || null, req.auth.id, 'scheduled'
    ]
  );
  res.status(201).json({ id: result.lastInsertRowid });
});

// Update live class
router.put('/:id', requireRole('super_admin', 'instructor', 'tutor'), (req, res) => {
  const db = req.db;
  const existing = db.get('SELECT * FROM live_classes WHERE id = ?', [req.params.id]);
  if (!existing) return res.status(404).json({ error: 'Live class not found' });
  if (req.auth.role !== 'super_admin' && String(existing.created_by) !== String(req.auth.id)) {
    return res.status(403).json({ error: 'Not authorized' });
  }
  const { title, description, scheduled_at, duration_minutes, meeting_url, status } = req.body || {};
  db.run(
    `UPDATE live_classes SET title = ?, description = ?, scheduled_at = ?, duration_minutes = ?,
       meeting_url = ?, status = ? WHERE id = ?`,
    [
      title ?? existing.title,
      description ?? existing.description,
      scheduled_at ?? existing.scheduled_at,
      duration_minutes ?? existing.duration_minutes,
      meeting_url ?? existing.meeting_url,
      status ?? existing.status,
      req.params.id
    ]
  );
  res.json({ message: 'Live class updated' });
});

// Delete live class
router.delete('/:id', requireRole('super_admin', 'instructor', 'tutor'), (req, res) => {
  const db = req.db;
  const existing = db.get('SELECT * FROM live_classes WHERE id = ?', [req.params.id]);
  if (!existing) return res.status(404).json({ error: 'Live class not found' });
  if (req.auth.role !== 'super_admin' && String(existing.created_by) !== String(req.auth.id)) {
    return res.status(403).json({ error: 'Not authorized' });
  }
  db.run('DELETE FROM live_classes WHERE id = ?', [req.params.id]);
  res.json({ message: 'Live class deleted' });
});

// Join live class
router.post('/:id/join', requireAuth, (req, res) => {
  const db = req.db;
  const liveClass = db.get('SELECT * FROM live_classes WHERE id = ?', [req.params.id]);
  if (!liveClass) return res.status(404).json({ error: 'Live class not found' });
  if (!canAccessClass(db, req.auth, liveClass)) {
    return res.status(403).json({ error: 'Enroll in the course to join this class.' });
  }
  res.json({ meeting_url: liveClass.meeting_url, title: liveClass.title, scheduled_at: liveClass.scheduled_at });
});

module.exports = router;
