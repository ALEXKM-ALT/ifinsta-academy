const express = require('express');
const router = express.Router();
const { requireRole } = require('../middleware/auth');

// Get analytics overview (admin)
router.get('/overview', requireRole('super_admin'), (req, res) => {
  const db = req.db;
  const totalUsers = db.get('SELECT COUNT(*) as count FROM users').count;
  const totalCourses = db.get('SELECT COUNT(*) as count FROM courses').count;
  const totalEnrollments = db.get('SELECT COUNT(*) as count FROM enrollments').count;
  const totalRevenue = db.get("SELECT SUM(amount) as total FROM payments WHERE status = 'completed'").total || 0;
  const totalCertificates = db.get('SELECT COUNT(*) as count FROM certificates').count;
  const completed = db.get('SELECT COUNT(*) as count FROM enrollments WHERE completed = 1 OR progress >= 100').count;
  const avgRating = db.get('SELECT ROUND(AVG(rating), 1) as rating FROM reviews').rating || 0;

  res.json({
    total_users: totalUsers,
    total_courses: totalCourses,
    total_enrollments: totalEnrollments,
    total_revenue: totalRevenue,
    total_certificates: totalCertificates,
    completion_rate: totalEnrollments ? Math.round((completed / totalEnrollments) * 100) : 0,
    avg_rating: avgRating
  });
});

// Get user growth (last 7 days)
router.get('/users-growth', requireRole('super_admin'), (req, res) => {
  const db = req.db;
  const data = db.all(
    "SELECT DATE(created_at) as date, COUNT(*) as count FROM users WHERE created_at >= date('now', '-7 days') GROUP BY DATE(created_at) ORDER BY date"
  );
  res.json(data);
});

// Get course enrollment stats
router.get('/course-stats', requireRole('super_admin'), (req, res) => {
  const db = req.db;
  const data = db.all(
    `SELECT c.title, COUNT(e.id) as enrollments,
       ROUND(AVG(e.progress), 0) as avg_progress,
       (SELECT ROUND(AVG(r.rating), 1) FROM reviews r WHERE r.course_id = c.id) as rating
     FROM courses c LEFT JOIN enrollments e ON c.id = e.course_id
     GROUP BY c.id ORDER BY enrollments DESC LIMIT 10`
  );
  res.json(data);
});

// Revenue and enrollment trends (admin)
router.get('/trends', requireRole('super_admin'), (req, res) => {
  const db = req.db;
  const enrollments = db.all(
    `SELECT DATE(enrolled_at) as date, COUNT(*) as count FROM enrollments
     WHERE enrolled_at >= date('now', '-30 days')
     GROUP BY DATE(enrolled_at) ORDER BY date`
  );
  const revenue = db.all(
    `SELECT strftime('%Y-%m', created_at) as month, SUM(amount) as total FROM payments
     WHERE status = 'completed' GROUP BY month ORDER BY month DESC LIMIT 6`
  );
  res.json({ enrollments, revenue });
});

// Instructor analytics (own courses)
router.get('/instructor', requireRole('super_admin', 'instructor'), (req, res) => {
  const db = req.db;
  const isAdmin = req.auth.role === 'super_admin';
  const courses = isAdmin
    ? db.all('SELECT id, title FROM courses ORDER BY created_at DESC')
    : db.all('SELECT id, title FROM courses WHERE created_by = ? ORDER BY created_at DESC', [req.auth.id]);

  const courseIds = courses.map(c => c.id);
  if (!courseIds.length) {
    return res.json({
      courses: [],
      stats: { students: 0, enrollments: 0, completion_rate: 0, revenue: 0, avg_rating: 0 }
    });
  }
  const inClause = `(${courseIds.map(() => '?').join(',')})`;
  const enrollments = db.get(
    `SELECT COUNT(*) as count, SUM(CASE WHEN progress >= 100 OR completed = 1 THEN 1 ELSE 0 END) as completed
     FROM enrollments WHERE course_id IN ${inClause}`,
    courseIds
  );
  const students = db.get(
    `SELECT COUNT(DISTINCT user_id) as count FROM enrollments WHERE course_id IN ${inClause}`,
    courseIds
  ).count;
  const revenue = db.get(
    `SELECT COALESCE(SUM(amount), 0) as total FROM payments WHERE course_id IN ${inClause} AND status = 'completed'`,
    courseIds
  ).total;
  const rating = db.get(
    `SELECT ROUND(AVG(rating), 1) as rating FROM reviews WHERE course_id IN ${inClause}`,
    courseIds
  ).rating || 0;

  res.json({
    courses,
    stats: {
      students,
      enrollments: enrollments.count || 0,
      completion_rate: enrollments.count ? Math.round(((enrollments.completed || 0) / enrollments.count) * 100) : 0,
      revenue: Number(revenue || 0),
      avg_rating: rating
    }
  });
});

module.exports = router;
