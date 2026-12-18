const express = require('express');
const router = express.Router();
const { getAuth, requireAuth } = require('../middleware/auth');

function recomputeProgress(db, enrollmentId) {
  const enrollment = db.get('SELECT * FROM enrollments WHERE id = ?', [enrollmentId]);
  if (!enrollment) return null;
  const total = db.get(
    `SELECT COUNT(*) as count FROM lessons l JOIN modules m ON l.module_id = m.id WHERE m.course_id = ?`,
    [enrollment.course_id]
  ).count;
  const completed = db.get(
    'SELECT COUNT(*) as count FROM lesson_progress WHERE enrollment_id = ? AND completed = 1',
    [enrollmentId]
  ).count;
  const progress = total > 0 ? Math.round((completed / total) * 100) : Number(enrollment.progress || 0);
  const done = progress >= 100 ? 1 : 0;
  db.run('UPDATE enrollments SET progress = ?, completed = ?, last_accessed_at = CURRENT_TIMESTAMP WHERE id = ?', [progress, done, enrollmentId]);
  return { progress, completed: !!done, total_lessons: total, completed_lessons: completed };
}

// Get learning data for an enrollment (modules/lessons + completion state)
router.get('/enrollment/:enrollmentId', requireAuth, (req, res) => {
  const db = req.db;
  const enrollment = db.get(
    `SELECT e.*, c.title as course_title, c.description as course_description, c.level, c.category
     FROM enrollments e JOIN courses c ON e.course_id = c.id WHERE e.id = ?`,
    [req.params.enrollmentId]
  );
  if (!enrollment) return res.status(404).json({ error: 'Enrollment not found' });
  if (req.auth.role !== 'super_admin' && String(req.auth.id) !== String(enrollment.user_id)) {
    return res.status(403).json({ error: 'Not authorized' });
  }
  if (enrollment.payment_status === 'pending') {
    return res.status(402).json({ error: 'Payment is pending for this course.', payment_required: true });
  }

  const modules = db.all('SELECT * FROM modules WHERE course_id = ? ORDER BY order_index, id', [enrollment.course_id]);
  modules.forEach(m => {
    m.lessons = db.all(
      `SELECT l.*, COALESCE(lp.completed, 0) as completed, lp.completed_at
       FROM lessons l
       LEFT JOIN lesson_progress lp ON lp.lesson_id = l.id AND lp.enrollment_id = ?
       WHERE l.module_id = ?
       ORDER BY l.order_index, l.id`,
      [enrollment.id, m.id]
    );
  });

  const totalLessons = modules.reduce((s, m) => s + m.lessons.length, 0);
  const completedLessons = modules.reduce((s, m) => s + m.lessons.filter(l => Number(l.completed) === 1).length, 0);

  res.json({ enrollment, modules, total_lessons: totalLessons, completed_lessons: completedLessons });
});

// Mark lesson complete/incomplete (evidence-based progress)
router.post('/lessons/:lessonId/progress', requireAuth, (req, res) => {
  const db = req.db;
  const { enrollment_id, completed } = req.body || {};
  if (!enrollment_id) return res.status(400).json({ error: 'enrollment_id is required' });

  const enrollment = db.get('SELECT * FROM enrollments WHERE id = ?', [enrollment_id]);
  if (!enrollment) return res.status(404).json({ error: 'Enrollment not found' });
  if (req.auth.role !== 'super_admin' && String(req.auth.id) !== String(enrollment.user_id)) {
    return res.status(403).json({ error: 'Not authorized' });
  }
  if (enrollment.payment_status === 'pending') {
    return res.status(402).json({ error: 'Payment is pending for this course.', payment_required: true });
  }

  const lesson = db.get(
    `SELECT l.*, m.course_id FROM lessons l JOIN modules m ON l.module_id = m.id WHERE l.id = ?`,
    [req.params.lessonId]
  );
  if (!lesson) return res.status(404).json({ error: 'Lesson not found' });
  if (String(lesson.course_id) !== String(enrollment.course_id)) {
    return res.status(400).json({ error: 'Lesson does not belong to this course' });
  }

  const isDone = completed === false || completed === 0 ? 0 : 1;
  const existing = db.get(
    'SELECT * FROM lesson_progress WHERE enrollment_id = ? AND lesson_id = ?',
    [enrollment_id, lesson.id]
  );
  if (existing) {
    db.run(
      'UPDATE lesson_progress SET completed = ?, completed_at = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [isDone, isDone ? new Date().toISOString() : null, existing.id]
    );
  } else {
    db.run(
      `INSERT INTO lesson_progress (enrollment_id, lesson_id, user_id, completed, completed_at, updated_at)
       VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
      [enrollment_id, lesson.id, enrollment.user_id, isDone, isDone ? new Date().toISOString() : null]
    );
  }

  const summary = recomputeProgress(db, enrollment_id);
  res.json({ message: 'Lesson progress updated', ...summary });
});

module.exports = router;
