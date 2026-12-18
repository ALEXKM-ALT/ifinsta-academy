const express = require('express');
const router = express.Router();
const { requireRole } = require('../middleware/auth');

const courseCardSelect = `
  c.*,
  (SELECT COUNT(*) FROM modules m WHERE m.course_id = c.id) as module_count,
  (SELECT COUNT(*) FROM lessons l JOIN modules m ON l.module_id = m.id WHERE m.course_id = c.id) as lesson_count,
  (SELECT COUNT(*) FROM enrollments e2 WHERE e2.course_id = c.id) as enrollment_count,
  (SELECT ROUND(AVG(r.rating), 1) FROM reviews r WHERE r.course_id = c.id) as rating,
  (SELECT COUNT(*) FROM reviews r WHERE r.course_id = c.id) as review_count
`;

// Student dashboard
router.get('/student', requireRole('student', 'super_admin', 'instructor', 'tutor'), (req, res) => {
  const db = req.db;
  const userId = req.auth.id;

  const enrollments = db.all(
    `SELECT e.*, ${courseCardSelect},
       (SELECT COUNT(*) FROM lessons l JOIN modules m ON l.module_id = m.id
          LEFT JOIN lesson_progress lp ON lp.lesson_id = l.id AND lp.enrollment_id = e.id
          WHERE m.course_id = c.id AND lp.completed = 1) as completed_lessons,
       (SELECT MAX(lp.updated_at) FROM lesson_progress lp WHERE lp.enrollment_id = e.id) as last_activity
     FROM enrollments e JOIN courses c ON e.course_id = c.id
     WHERE e.user_id = ? ORDER BY e.enrolled_at DESC`,
    [userId]
  );

  const certificates = db.all(
    `SELECT cert.*, co.title as course_title FROM certificates cert
     JOIN courses co ON cert.course_id = co.id
     WHERE cert.user_id = ? ORDER BY cert.issued_at DESC`,
    [userId]
  );

  const assessments = db.all(
    `SELECT a.*, co.title as course_title,
       (SELECT COUNT(*) FROM questions q WHERE q.assessment_id = a.id) as question_count,
       (SELECT MAX(s.score) FROM submissions s WHERE s.assessment_id = a.id AND s.student_id = ?) as best_score,
       (SELECT COUNT(*) FROM submissions s WHERE s.assessment_id = a.id AND s.student_id = ?) as attempts
     FROM assessments a
     JOIN courses co ON a.course_id = co.id
     JOIN enrollments e ON e.course_id = a.course_id AND e.user_id = ?
     ORDER BY CASE WHEN a.type = 'exam' THEN 1 ELSE 0 END, a.id ASC`,
    [userId, userId, userId]
  );

  const badges = db.all(
    `SELECT ub.*, b.slug as badge_slug, b.name as badge_name, b.description as badge_description,
            b.icon as badge_icon, b.color as badge_color, b.criteria as badge_criteria,
            co.title as course_title
     FROM user_badges ub
     JOIN badges b ON b.id = ub.badge_id
     LEFT JOIN courses co ON co.id = ub.course_id
     WHERE ub.user_id = ? ORDER BY ub.awarded_at DESC`,
    [userId]
  );

  const recommended = db.all(
    `SELECT ${courseCardSelect} FROM courses c
     WHERE c.id NOT IN (SELECT course_id FROM enrollments WHERE user_id = ?)
     ORDER BY c.featured DESC, c.created_at DESC LIMIT 3`,
    [userId]
  );

  const completed = enrollments.filter(e => Number(e.progress) >= 100 || Number(e.completed) === 1).length;
  const avgProgress = enrollments.length
    ? Math.round(enrollments.reduce((sum, e) => sum + Number(e.progress || 0), 0) / enrollments.length)
    : 0;

  res.json({
    stats: {
      enrolled: enrollments.length,
      completed,
      certificates: certificates.length,
      avg_progress: avgProgress,
      lessons_completed: enrollments.reduce((sum, e) => sum + Number(e.completed_lessons || 0), 0),
      assessments_passed: assessments.filter(a => Number(a.best_score) >= Number(a.pass_score || 70)).length,
      badges: badges.filter(b => (b.status || 'earned') === 'earned').length
    },
    enrollments,
    certificates,
    badges,
    assessments,
    recommended
  });
});

// Instructor dashboard
router.get('/instructor', requireRole('instructor', 'super_admin'), (req, res) => {
  const db = req.db;
  const userId = req.auth.id;

  const courses = db.all(
    `SELECT ${courseCardSelect},
       (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) as students,
       (SELECT COUNT(*) FROM assessments a WHERE a.course_id = c.id) as assessment_count
     FROM courses c WHERE c.created_by = ? ORDER BY c.created_at DESC`,
    [userId]
  );

  const courseIds = courses.map(c => c.id);
  const inClause = courseIds.length ? `(${courseIds.map(() => '?').join(',')})` : '(NULL)';

  const students = courseIds.length ? db.all(
    `SELECT DISTINCT u.id, u.first_name, u.last_name, u.email, u.avatar_url,
       COUNT(DISTINCT e.course_id) as course_count,
       ROUND(AVG(e.progress), 0) as avg_progress
     FROM users u
     JOIN enrollments e ON e.user_id = u.id
     WHERE e.course_id IN ${inClause}
     GROUP BY u.id ORDER BY avg_progress DESC LIMIT 100`,
    courseIds
  ) : [];

  const pendingSubmissions = courseIds.length ? db.all(
    `SELECT s.*, u.first_name, u.last_name, a.title as assessment_title, a.type, c.title as course_title
     FROM submissions s
     JOIN assessments a ON s.assessment_id = a.id
     JOIN courses c ON a.course_id = c.id
     JOIN users u ON s.student_id = u.id
     WHERE c.id IN ${inClause} AND s.graded_at IS NULL
     ORDER BY s.submitted_at DESC LIMIT 50`,
    courseIds
  ) : [];

  const revenue = courseIds.length ? (db.get(
    `SELECT COALESCE(SUM(p.amount), 0) as total FROM payments p
     WHERE p.course_id IN ${inClause} AND p.status = 'completed'`,
    courseIds
  ) || { total: 0 }).total : 0;

  const liveClasses = db.all(
    `SELECT lc.*, c.title as course_title FROM live_classes lc
     JOIN courses c ON lc.course_id = c.id
     WHERE lc.created_by = ? ORDER BY lc.scheduled_at DESC LIMIT 20`,
    [userId]
  );

  const avgRating = courses.length
    ? Math.round(courses.reduce((sum, c) => sum + Number(c.rating || 0), 0) / courses.length * 10) / 10
    : 0;

  res.json({
    stats: {
      courses: courses.length,
      students: students.length,
      pending_grades: pendingSubmissions.length,
      revenue: Number(revenue || 0),
      avg_rating: avgRating,
      live_classes: liveClasses.length
    },
    courses,
    students,
    pending_submissions: pendingSubmissions,
    live_classes: liveClasses
  });
});

// Tutor dashboard
router.get('/tutor', requireRole('tutor', 'super_admin'), (req, res) => {
  const db = req.db;
  const userId = req.auth.id;

  let students = db.all(
    `SELECT u.id, u.first_name, u.last_name, u.email, u.avatar_url,
       ta.course_id, c.title as course_title,
       COALESCE(e.progress, 0) as progress
     FROM tutor_assignments ta
     JOIN users u ON ta.student_id = u.id
     LEFT JOIN courses c ON ta.course_id = c.id
     LEFT JOIN enrollments e ON e.user_id = u.id AND e.course_id = ta.course_id
     WHERE ta.tutor_id = ?
     ORDER BY progress ASC`,
    [userId]
  );

  // If no explicit assignments exist, surface learners so tutors can start helping.
  if (!students.length) {
    students = db.all(
      `SELECT u.id, u.first_name, u.last_name, u.email, u.avatar_url,
         NULL as course_id, NULL as course_title, COALESCE(ROUND(AVG(e.progress), 0), 0) as progress
       FROM users u LEFT JOIN enrollments e ON e.user_id = u.id
       WHERE u.role = 'student'
       GROUP BY u.id ORDER BY progress ASC LIMIT 50`
    );
  }

  const sessions = db.all(
    `SELECT lc.*, c.title as course_title FROM live_classes lc
     JOIN courses c ON lc.course_id = c.id
     WHERE lc.created_by = ? ORDER BY lc.scheduled_at DESC LIMIT 20`,
    [userId]
  );

  const avgProgress = students.length
    ? Math.round(students.reduce((sum, s) => sum + Number(s.progress || 0), 0) / students.length)
    : 0;

  res.json({
    stats: {
      students: students.length,
      sessions: sessions.length,
      avg_progress: avgProgress,
      at_risk: students.filter(s => Number(s.progress) < 25).length
    },
    students,
    sessions
  });
});

// Organization dashboard
router.get('/organization', requireRole('organization', 'super_admin'), (req, res) => {
  const db = req.db;
  const orgId = req.auth.id;

  const organization = db.get('SELECT * FROM organizations WHERE id = ?', [orgId]) || {
    id: orgId, name: 'Your organization', plan: 'team', seats: 0
  };

  const team = db.all(
    `SELECT u.id, u.first_name, u.last_name, u.email, u.avatar_url, u.role,
       (SELECT COUNT(*) FROM enrollments e WHERE e.user_id = u.id) as course_count,
       (SELECT COALESCE(ROUND(AVG(e.progress), 0), 0) FROM enrollments e WHERE e.user_id = u.id) as avg_progress,
       (SELECT COUNT(*) FROM certificates c WHERE c.user_id = u.id) as certificates
     FROM users u WHERE u.organization_id = ? ORDER BY avg_progress DESC`,
    [orgId]
  );

  const teamIds = team.map(t => t.id);
  const inClause = teamIds.length ? `(${teamIds.map(() => '?').join(',')})` : '(NULL)';

  const spend = teamIds.length ? (db.get(
    `SELECT COALESCE(SUM(amount), 0) as total FROM payments WHERE user_id IN ${inClause} AND status = 'completed'`,
    teamIds
  ) || { total: 0 }).total : 0;

  const enrollments = teamIds.length ? db.all(
    `SELECT e.*, u.first_name, u.last_name, c.title as course_title
     FROM enrollments e JOIN users u ON e.user_id = u.id JOIN courses c ON e.course_id = c.id
     WHERE e.user_id IN ${inClause} ORDER BY e.enrolled_at DESC LIMIT 100`,
    teamIds
  ) : [];

  res.json({
    organization,
    stats: {
      members: team.length,
      enrollments: enrollments.length,
      certificates: team.reduce((sum, t) => sum + Number(t.certificates || 0), 0),
      avg_progress: team.length ? Math.round(team.reduce((sum, t) => sum + Number(t.avg_progress || 0), 0) / team.length) : 0,
      spend: Number(spend || 0)
    },
    team,
    enrollments
  });
});

// Parent / guardian dashboard
router.get('/parent', requireRole('parent', 'super_admin'), (req, res) => {
  const db = req.db;
  const parentId = req.auth.id;

  let children = db.all(
    `SELECT u.id, u.first_name, u.last_name, u.email, u.avatar_url,
       (SELECT COUNT(*) FROM enrollments e WHERE e.user_id = u.id) as course_count,
       (SELECT COALESCE(ROUND(AVG(e.progress), 0), 0) FROM enrollments e WHERE e.user_id = u.id) as avg_progress,
       (SELECT COUNT(*) FROM certificates c WHERE c.user_id = u.id) as certificates
     FROM parent_links pl JOIN users u ON pl.student_id = u.id
     WHERE pl.parent_id = ?`,
    [parentId]
  );

  if (!children.length) {
    children = db.all(
      `SELECT u.id, u.first_name, u.last_name, u.email, u.avatar_url,
         (SELECT COUNT(*) FROM enrollments e WHERE e.user_id = u.id) as course_count,
         (SELECT COALESCE(ROUND(AVG(e.progress), 0), 0) FROM enrollments e WHERE e.user_id = u.id) as avg_progress,
         (SELECT COUNT(*) FROM certificates c WHERE c.user_id = u.id) as certificates
       FROM users u WHERE u.role = 'student' ORDER BY avg_progress DESC LIMIT 10`
    );
  }

  const childIds = children.map(c => c.id);
  const inClause = childIds.length ? `(${childIds.map(() => '?').join(',')})` : '(NULL)';
  const progress = childIds.length ? db.all(
    `SELECT e.*, u.first_name, u.last_name, c.title as course_title
     FROM enrollments e JOIN users u ON e.user_id = u.id JOIN courses c ON e.course_id = c.id
     WHERE e.user_id IN ${inClause} ORDER BY e.progress DESC`,
    childIds
  ) : [];

  res.json({
    stats: {
      children: children.length,
      courses: progress.length,
      certificates: children.reduce((sum, c) => sum + Number(c.certificates || 0), 0),
      avg_progress: children.length ? Math.round(children.reduce((sum, c) => sum + Number(c.avg_progress || 0), 0) / children.length) : 0
    },
    children,
    progress
  });
});

module.exports = router;
