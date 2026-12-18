const express = require('express');
const router = express.Router();
const { requireRole, getAuth, requireAuth } = require('../middleware/auth');
const { notify } = require('../lib/notify');

// Public contact form
router.post('/contact', (req, res) => {
  const db = req.db;
  const { name, email, subject, message } = req.body || {};
  if (!name || !email || !message) {
    return res.status(400).json({ error: 'Name, email and message are required.' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email))) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }
  const result = db.run(
    'INSERT INTO contact_messages (name, email, subject, message) VALUES (?, ?, ?, ?)',
    [String(name).trim(), String(email).trim().toLowerCase(), subject ? String(subject).trim() : null, String(message).trim()]
  );
  res.status(201).json({ id: result.lastInsertRowid, message: 'Thanks - your message has been received. We usually respond within one business day.' });
});

// Contact messages (admin)
router.get('/contact', requireRole('super_admin'), (req, res) => {
  const db = req.db;
  res.json(db.all('SELECT * FROM contact_messages ORDER BY created_at DESC'));
});

// Update contact message status (admin)
router.put('/contact/:id', requireRole('super_admin'), (req, res) => {
  const db = req.db;
  const { status } = req.body || {};
  db.run('UPDATE contact_messages SET status = ? WHERE id = ?', [status || 'reviewed', req.params.id]);
  res.json({ message: 'Contact message updated' });
});

// Get all tickets (admin sees all, user sees own)
router.get('/', requireAuth, (req, res) => {
  const db = req.db;
  const userId = req.auth.role === 'super_admin' ? (req.query.user_id || '') : String(req.auth.id);
  const status = req.query.status || '';
  let query = `SELECT t.*, u.first_name, u.last_name, u.email FROM support_tickets t
               LEFT JOIN users u ON t.user_id = u.id`;
  const params = [];
  const conditions = [];
  if (userId) { conditions.push('t.user_id = ?'); params.push(userId); }
  if (status) { conditions.push('t.status = ?'); params.push(status); }
  if (conditions.length) query += ' WHERE ' + conditions.join(' AND ');
  query += ' ORDER BY t.created_at DESC';
  const tickets = db.all(query, ...params);
  res.json(tickets);
});

// Get one ticket
router.get('/:id', requireAuth, (req, res) => {
  const db = req.db;
  const ticket = db.get(
    `SELECT t.*, u.first_name, u.last_name, u.email FROM support_tickets t
     LEFT JOIN users u ON t.user_id = u.id WHERE t.id = ?`,
    [req.params.id]
  );
  if (!ticket) return res.status(404).json({ error: 'Ticket not found' });
  if (req.auth.role !== 'super_admin' && String(ticket.user_id) !== String(req.auth.id)) {
    return res.status(403).json({ error: 'Not authorized' });
  }
  res.json(ticket);
});

// Create ticket
router.post('/', requireAuth, (req, res) => {
  const db = req.db;
  const { subject, description, priority } = req.body || {};
  if (!subject) return res.status(400).json({ error: 'subject is required' });
  const result = db.run(
    'INSERT INTO support_tickets (user_id, subject, description, priority) VALUES (?, ?, ?, ?)',
    [req.auth.id, String(subject).trim(), description || '', priority || 'medium']
  );
  notify(db, req.auth.id, 'Support request received', `We received your request: ${subject}. Our team will follow up.`, '/Help Center/');
  res.status(201).json({ id: result.lastInsertRowid });
});

// Update ticket (admin)
router.put('/:id', requireRole('super_admin'), (req, res) => {
  const db = req.db;
  const { status, priority, response, assigned_to } = req.body || {};
  const existing = db.get('SELECT * FROM support_tickets WHERE id = ?', [req.params.id]);
  if (!existing) return res.status(404).json({ error: 'Ticket not found' });

  db.run(
    `UPDATE support_tickets SET status = ?, priority = ?, response = ?, assigned_to = ?,
       updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
    [
      status || existing.status,
      priority || existing.priority,
      response ?? existing.response,
      assigned_to ?? existing.assigned_to,
      req.params.id
    ]
  );

  if (response && response !== existing.response) {
    notify(db, existing.user_id, 'Support replied to your request', response, '/Help Center/');
  }
  res.json({ message: 'Ticket updated' });
});

module.exports = router;
