const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');

// List my notifications
router.get('/', requireAuth, (req, res) => {
  const db = req.db;
  const limit = Math.min(parseInt(req.query.limit) || 30, 100);
  const notifications = db.all(
    'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT ?',
    [req.auth.id, limit]
  );
  res.json(notifications);
});

// Unread count
router.get('/unread-count', requireAuth, (req, res) => {
  const db = req.db;
  const row = db.get(
    'SELECT COUNT(*) as count FROM notifications WHERE user_id = ? AND read = 0',
    [req.auth.id]
  );
  res.json({ count: row ? row.count : 0 });
});

// Mark one read
router.put('/:id/read', requireAuth, (req, res) => {
  const db = req.db;
  db.run(
    'UPDATE notifications SET read = 1 WHERE id = ? AND user_id = ?',
    [req.params.id, req.auth.id]
  );
  res.json({ message: 'Notification updated' });
});

// Mark all read
router.put('/read-all', requireAuth, (req, res) => {
  const db = req.db;
  db.run('UPDATE notifications SET read = 1 WHERE user_id = ?', [req.auth.id]);
  res.json({ message: 'All notifications marked read' });
});

// Delete one
router.delete('/:id', requireAuth, (req, res) => {
  const db = req.db;
  db.run('DELETE FROM notifications WHERE id = ? AND user_id = ?', [req.params.id, req.auth.id]);
  res.json({ message: 'Notification deleted' });
});

module.exports = router;
