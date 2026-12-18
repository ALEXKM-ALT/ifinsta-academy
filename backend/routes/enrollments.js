const express = require('express');
const router = express.Router();
const { getAuth, requireAuth } = require('../middleware/auth');
const { notify } = require('../lib/notify');

const enrollmentSelect = `
  e.*, c.title as course_title, c.description as course_description, c.price, c.level, c.is_free,
  c.category, c.duration_weeks,
  (SELECT COUNT(*) FROM modules m WHERE m.course_id = c.id) as module_count,
  (SELECT COUNT(*) FROM lessons l JOIN modules m ON l.module_id = m.id WHERE m.course_id = c.id) as lesson_count,
  (SELECT COUNT(*) FROM lessons l JOIN modules m ON l.module_id = m.id
     LEFT JOIN lesson_progress lp ON lp.lesson_id = l.id AND lp.enrollment_id = e.id
     WHERE m.course_id = c.id AND lp.completed = 1) as completed_lessons,
  (SELECT cert.id FROM certificates cert WHERE cert.user_id = e.user_id AND cert.course_id = c.id LIMIT 1) as certificate_id
`;

// Get my enrollments (logged-in user)
router.get('/me', requireAuth, (req, res) => {
  const db = req.db;
  const enrollments = db.all(
    `SELECT ${enrollmentSelect}
     FROM enrollments e JOIN courses c ON e.course_id = c.id
     WHERE e.user_id = ?
     ORDER BY e.enrolled_at DESC`,
    [req.auth.id]
  );
  res.json(enrollments);
});

// Get enrollments for a user (admin/self)
router.get('/user/:userId', requireAuth, (req, res) => {
  const db = req.db;
  if (req.auth.role !== 'super_admin' && String(req.auth.id) !== String(req.params.userId)) {
    return res.status(403).json({ error: 'Not authorized' });
  }
  const enrollments = db.all(
    `SELECT ${enrollmentSelect}
     FROM enrollments e JOIN courses c ON e.course_id = c.id
     WHERE e.user_id = ? ORDER BY e.enrolled_at DESC`,
    [req.params.userId]
  );
  res.json(enrollments);
});

// Get one enrollment (owner/admin)
router.get('/:id', requireAuth, (req, res) => {
  const db = req.db;
  const enrollment = db.get(
    `SELECT ${enrollmentSelect}
     FROM enrollments e JOIN courses c ON e.course_id = c.id
     WHERE e.id = ?`,
    [req.params.id]
  );
  if (!enrollment) return res.status(404).json({ error: 'Enrollment not found' });
  if (req.auth.role !== 'super_admin' && String(req.auth.id) !== String(enrollment.user_id)) {
    return res.status(403).json({ error: 'Not authorized' });
  }
  res.json(enrollment);
});

// Enroll current user in a course
router.post('/', requireAuth, (req, res) => {
  const db = req.db;
  const user_id = req.auth.role === 'super_admin' && req.body.user_id ? req.body.user_id : req.auth.id;
  const course_id = req.body.course_id;

  if (!course_id) return res.status(400).json({ error: 'course_id is required' });

  const user = db.get('SELECT id, first_name FROM users WHERE id = ?', [user_id]);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const course = db.get('SELECT id, title, is_free, price FROM courses WHERE id = ?', [course_id]);
  if (!course) return res.status(404).json({ error: 'Course not found' });

  const existing = db.get(
    'SELECT id FROM enrollments WHERE user_id = ? AND course_id = ?',
    [user_id, course_id]
  );
  if (existing) {
    return res.status(200).json({ id: existing.id, message: 'Already enrolled', alreadyEnrolled: true });
  }

  const isFree = Number(course.is_free) === 1 || Number(course.price) === 0;
  let paymentId = null;
  let paymentStatus = 'paid';

  if (!isFree) {
    const completed = db.get(
      "SELECT id FROM payments WHERE user_id = ? AND course_id = ? AND status = 'completed' LIMIT 1",
      [user_id, course_id]
    );
    if (!completed) {
      const payment = db.run(
        'INSERT INTO payments (user_id, course_id, amount, currency, payment_method, status) VALUES (?, ?, ?, ?, ?, ?)',
        [user_id, course_id, Number(course.price || 0), 'KES', 'pending', 'pending']
      );
      paymentId = payment.lastInsertRowid;
      paymentStatus = 'pending';
    }
  }

  const result = db.run(
    'INSERT INTO enrollments (user_id, course_id, progress, completed, payment_status) VALUES (?, ?, 0, 0, ?)',
    [user_id, course_id, paymentStatus]
  );

  notify(
    db,
    user_id,
    paymentStatus === 'pending' ? 'Enrollment created - payment pending' : 'You are enrolled',
    paymentStatus === 'pending'
      ? `Complete payment to unlock ${course.title}.`
      : `You are enrolled in ${course.title}. Start learning now.`,
    '/core/dashboards/Student/index.html?tab=learning'
  );

  res.status(201).json({
    id: result.lastInsertRowid,
    message: 'Enrolled successfully',
    alreadyEnrolled: false,
    payment_required: paymentStatus === 'pending',
    payment_id: paymentId
  });
});

// Update enrollment progress (manual)
router.put('/:id/progress', requireAuth, (req, res) => {
  const db = req.db;
  const enrollment = db.get('SELECT * FROM enrollments WHERE id = ?', [req.params.id]);
  if (!enrollment) return res.status(404).json({ error: 'Enrollment not found' });
  if (req.auth.role !== 'super_admin' && String(req.auth.id) !== String(enrollment.user_id)) {
    return res.status(403).json({ error: 'Not authorized' });
  }

  const progress = Math.max(0, Math.min(100, parseInt(req.body.progress, 10) || 0));
  const completed = progress >= 100 ? 1 : 0;
  db.run(
    'UPDATE enrollments SET progress = ?, completed = ?, last_accessed_at = CURRENT_TIMESTAMP WHERE id = ?',
    [progress, completed, req.params.id]
  );
  res.json({ message: 'Progress updated', progress, completed: !!completed });
});

module.exports = router;
