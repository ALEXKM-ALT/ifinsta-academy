const express = require('express');
const router = express.Router();
const { requireRole } = require('../middleware/auth');

// Get system settings (admin)
router.get('/settings', requireRole('super_admin'), (req, res) => {
  const db = req.db;
  const settings = db.all('SELECT * FROM settings');
  const settingsObj = {};
  settings.forEach(s => { settingsObj[s.key] = s.value; });
  res.json(settingsObj);
});

// Update settings (admin)
router.put('/settings', requireRole('super_admin'), (req, res) => {
  const db = req.db;
  const settings = req.body || {};
  const upsert = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');
  for (const [key, value] of Object.entries(settings)) {
    upsert.run(key, String(value));
  }
  upsert.free();
  res.json({ message: 'Settings updated' });
});

// Get all enrollments (admin)
router.get('/enrollments', requireRole('super_admin'), (req, res) => {
  const db = req.db;
  const data = db.all(
    `SELECT e.*, u.first_name, u.last_name, u.email, c.title as course_title
     FROM enrollments e
     JOIN users u ON e.user_id = u.id
     JOIN courses c ON e.course_id = c.id
     ORDER BY e.enrolled_at DESC`
  );
  res.json(data);
});

// Get dashboard stats (admin)
router.get('/dashboard', requireRole('super_admin'), (req, res) => {
  const db = req.db;
  res.json({
    users: db.get('SELECT COUNT(*) as count FROM users').count,
    courses: db.get('SELECT COUNT(*) as count FROM courses').count,
    enrollments: db.get('SELECT COUNT(*) as count FROM enrollments').count,
    revenue: db.get("SELECT SUM(amount) as total FROM payments WHERE status = 'completed'").total || 0,
    certificates: db.get('SELECT COUNT(*) as count FROM certificates').count,
    open_tickets: db.get("SELECT COUNT(*) as count FROM support_tickets WHERE status = 'open'").count,
    pending_payments: db.get("SELECT COUNT(*) as count FROM payments WHERE status = 'pending'").count,
    pending_reviews: db.get('SELECT COUNT(*) as count FROM reviews').count
  });
});

// Recent activity feed (admin)
router.get('/activity', requireRole('super_admin'), (req, res) => {
  const db = req.db;
  const activity = db.all(
    `SELECT 'user' as type, id, (first_name || ' ' || last_name) as title, email as detail, created_at as at FROM users
     UNION ALL
     SELECT 'enrollment' as type, e.id, c.title as title, (u.first_name || ' ' || u.last_name) as detail, e.enrolled_at as at
       FROM enrollments e JOIN users u ON e.user_id = u.id JOIN courses c ON e.course_id = c.id
     UNION ALL
     SELECT 'payment' as type, p.id, ('KES ' || p.amount) as title, (u.first_name || ' ' || u.last_name) as detail, p.created_at as at
       FROM payments p JOIN users u ON p.user_id = u.id
     UNION ALL
     SELECT 'certificate' as type, c.id, c.credential_id as title, (u.first_name || ' ' || u.last_name) as detail, c.issued_at as at
       FROM certificates c JOIN users u ON c.user_id = u.id
     ORDER BY at DESC LIMIT 30`
  );
  res.json(activity);
});

module.exports = router;
