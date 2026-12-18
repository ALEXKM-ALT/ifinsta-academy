const express = require('express');
const router = express.Router();
const { getAuth, requireAuth, requireRole } = require('../middleware/auth');
const { notify } = require('../lib/notify');

function completePayment(db, payment) {
  db.run(
    "UPDATE payments SET status = 'completed', transaction_id = COALESCE(transaction_id, ?) WHERE id = ?",
    [`SIM-${Date.now()}`, payment.id]
  );
  if (payment.course_id) {
    db.run(
      "UPDATE enrollments SET payment_status = 'paid' WHERE user_id = ? AND course_id = ?",
      [payment.user_id, payment.course_id]
    );
  }
  const course = payment.course_id
    ? db.get('SELECT title FROM courses WHERE id = ?', [payment.course_id])
    : null;
  notify(
    db,
    payment.user_id,
    'Payment received',
    course ? `Your payment for ${course.title} is complete. Your course is unlocked.` : 'Your payment has been recorded.',
    '/core/dashboards/Student/index.html?tab=learning'
  );
}

// Create payment (logged-in user)
router.post('/', requireAuth, (req, res) => {
  const { course_id, amount, currency, payment_method, transaction_id } = req.body || {};
  const db = req.db;
  if (!amount || Number(amount) <= 0) {
    return res.status(400).json({ error: 'A valid payment amount is required.' });
  }
  const result = db.run(
    'INSERT INTO payments (user_id, course_id, amount, currency, payment_method, transaction_id, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [req.auth.id, course_id || null, Number(amount), currency || 'KES', payment_method || 'manual', transaction_id || null, 'pending']
  );
  res.status(201).json({ id: result.lastInsertRowid, status: 'pending' });
});

// Get my payments
router.get('/me', requireAuth, (req, res) => {
  const db = req.db;
  const payments = db.all(
    'SELECT p.*, c.title as course_title FROM payments p LEFT JOIN courses c ON p.course_id = c.id WHERE p.user_id = ? ORDER BY p.created_at DESC',
    [req.auth.id]
  );
  res.json(payments);
});

// Get user payments (admin/self)
router.get('/user/:userId', requireAuth, (req, res) => {
  const db = req.db;
  if (req.auth.role !== 'super_admin' && String(req.auth.id) !== String(req.params.userId)) {
    return res.status(403).json({ error: 'Not authorized' });
  }
  const payments = db.all(
    'SELECT p.*, c.title as course_title FROM payments p LEFT JOIN courses c ON p.course_id = c.id WHERE p.user_id = ? ORDER BY p.created_at DESC',
    [req.params.userId]
  );
  res.json(payments);
});

// Simulate paying a pending payment (demo checkout)
router.post('/:id/pay', requireAuth, (req, res) => {
  const db = req.db;
  const payment = db.get('SELECT * FROM payments WHERE id = ?', [req.params.id]);
  if (!payment) return res.status(404).json({ error: 'Payment not found' });
  if (req.auth.role !== 'super_admin' && String(payment.user_id) !== String(req.auth.id)) {
    return res.status(403).json({ error: 'Not authorized' });
  }
  if (payment.status === 'completed') {
    return res.json({ message: 'Payment already completed', status: 'completed' });
  }
  completePayment(db, payment);
  res.json({ message: 'Payment completed', status: 'completed' });
});

// Update payment status (admin)
router.put('/:id', requireRole('super_admin'), (req, res) => {
  const db = req.db;
  const { status, transaction_id } = req.body || {};
  if (!['pending', 'completed', 'failed', 'refunded'].includes(status)) {
    return res.status(400).json({ error: 'Invalid payment status.' });
  }
  const payment = db.get('SELECT * FROM payments WHERE id = ?', [req.params.id]);
  if (!payment) return res.status(404).json({ error: 'Payment not found' });

  db.run('UPDATE payments SET status = ?, transaction_id = ? WHERE id = ?', [
    status, transaction_id || payment.transaction_id || null, req.params.id
  ]);
  if (status === 'completed') {
    db.run(
      "UPDATE enrollments SET payment_status = 'paid' WHERE user_id = ? AND course_id = ?",
      [payment.user_id, payment.course_id]
    );
  }
  res.json({ message: 'Payment updated' });
});

// Get all payments (admin)
router.get('/', requireRole('super_admin'), (req, res) => {
  const db = req.db;
  const payments = db.all(
    'SELECT p.*, u.first_name, u.last_name, u.email, c.title as course_title FROM payments p JOIN users u ON p.user_id = u.id LEFT JOIN courses c ON p.course_id = c.id ORDER BY p.created_at DESC'
  );
  res.json(payments);
});

module.exports = router;
