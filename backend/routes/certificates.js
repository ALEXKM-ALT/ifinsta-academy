const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const { getAuth, requireAuth, requireRole } = require('../middleware/auth');
const { notify } = require('../lib/notify');
const { awardBadgesForCertificate, withBadgeMeta } = require('../lib/badges');

function makeCredentialId() {
  const year = new Date().getFullYear();
  return `IFINSTA-${year}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

function withMeta(cert) {
  return {
    ...cert,
    certificate_number: cert.credential_id || `IFINSTA-${cert.id}`,
    verification_url: `/verify?id=${encodeURIComponent(cert.credential_id || cert.id)}`,
    valid: (cert.status || 'issued') === 'issued'
  };
}

// Claim/issue certificate for current user (must be enrolled, completed, and paid)
router.post('/claim', requireAuth, (req, res) => {
  const db = req.db;
  const { course_id } = req.body || {};
  if (!course_id) return res.status(400).json({ error: 'course_id is required' });

  const enrollment = db.get(
    'SELECT * FROM enrollments WHERE user_id = ? AND course_id = ?',
    [req.auth.id, course_id]
  );
  if (!enrollment) return res.status(404).json({ error: 'Enrollment not found' });
  if (!enrollment.completed && Number(enrollment.progress) < 100) {
    return res.status(400).json({ error: 'Complete the course before claiming your certificate.' });
  }
  if (enrollment.payment_status === 'pending') {
    return res.status(402).json({ error: 'Complete your course payment before claiming your certificate.' });
  }

  const existing = db.get(
    'SELECT * FROM certificates WHERE user_id = ? AND course_id = ?',
    [req.auth.id, course_id]
  );
  if (existing) {
    awardBadgesForCertificate(db, existing, req.auth.id);
    return res.json({ ...withMeta(existing), alreadyIssued: true });
  }

  const credentialId = makeCredentialId();
  const result = db.run(
    'INSERT INTO certificates (user_id, course_id, certificate_url, credential_id, status) VALUES (?, ?, ?, ?, ?)',
    [req.auth.id, course_id, null, credentialId, 'issued']
  );
  const cert = db.get('SELECT * FROM certificates WHERE id = ?', [result.lastInsertRowid]);
  awardBadgesForCertificate(db, cert, req.auth.id);
  const course = db.get('SELECT title FROM courses WHERE id = ?', [course_id]);

  notify(
    db,
    req.auth.id,
    'Certificate issued',
    `Your certificate for ${course ? course.title : 'your course'} is ready. Credential ID: ${credentialId}`,
    `/verify?id=${encodeURIComponent(credentialId)}`
  );

  res.status(201).json({ ...withMeta(cert), alreadyIssued: false });
});

// Issue certificate (admin/instructor)
router.post('/', requireRole('super_admin', 'instructor'), (req, res) => {
  const { user_id, course_id } = req.body || {};
  const db = req.db;
  if (!user_id || !course_id) return res.status(400).json({ error: 'user_id and course_id are required' });
  try {
    const existing = db.get('SELECT * FROM certificates WHERE user_id = ? AND course_id = ?', [user_id, course_id]);
    if (existing) {
      awardBadgesForCertificate(db, existing, req.auth.id);
      return res.json({ ...withMeta(existing), alreadyIssued: true });
    }

    const result = db.run(
      'INSERT INTO certificates (user_id, course_id, certificate_url, credential_id, status) VALUES (?, ?, ?, ?, ?)',
      [user_id, course_id, null, makeCredentialId(), 'issued']
    );
    const cert = db.get('SELECT * FROM certificates WHERE id = ?', [result.lastInsertRowid]);
    awardBadgesForCertificate(db, cert, req.auth.id);
    notify(db, user_id, 'Certificate issued', 'A certificate has been issued to your account.', '/core/dashboards/Student/index.html?tab=certificates');
    res.status(201).json(withMeta(cert));
  } catch (err) {
    res.status(400).json({ error: 'Could not issue certificate' });
  }
});

// Get my certificates
router.get('/me', requireAuth, (req, res) => {
  const db = req.db;
  const certs = db.all(
    `SELECT c.*, u.first_name, u.last_name, co.title as course_title, co.description as course_description
     FROM certificates c
     JOIN users u ON c.user_id = u.id
     JOIN courses co ON c.course_id = co.id
     WHERE c.user_id = ?
     ORDER BY c.issued_at DESC`,
    [req.auth.id]
  );
  res.json(certs.map(withMeta));
});

// Get user certificates (admin/self)
router.get('/user/:userId', requireAuth, (req, res) => {
  const db = req.db;
  if (req.auth.role !== 'super_admin' && String(req.auth.id) !== String(req.params.userId)) {
    return res.status(403).json({ error: 'Not authorized' });
  }
  const certs = db.all(
    `SELECT c.*, u.first_name, u.last_name, co.title as course_title
     FROM certificates c
     JOIN users u ON c.user_id = u.id
     JOIN courses co ON c.course_id = co.id
     WHERE c.user_id = ?
     ORDER BY c.issued_at DESC`,
    [req.params.userId]
  );
  res.json(certs.map(withMeta));
});

// Get all certificates (admin)
router.get('/', requireRole('super_admin'), (req, res) => {
  const db = req.db;
  const certs = db.all(
    `SELECT c.*, u.first_name, u.last_name, u.email, co.title as course_title
     FROM certificates c
     JOIN users u ON c.user_id = u.id
     JOIN courses co ON c.course_id = co.id
     ORDER BY c.issued_at DESC`
  );
  res.json(certs.map(withMeta));
});

// Revoke certificate (admin)
router.post('/:id/revoke', requireRole('super_admin'), (req, res) => {
  const db = req.db;
  db.run("UPDATE certificates SET status = 'revoked' WHERE id = ?", [req.params.id]);
  res.json({ message: 'Certificate revoked' });
});

// Verify certificate (public) - accepts numeric id or credential id
router.get('/verify/:id', (req, res) => {
  const db = req.db;
  const key = String(req.params.id).trim();
  const cert = db.get(
    `SELECT c.*, u.first_name, u.last_name, co.title as course_title, co.description as course_description
     FROM certificates c
     JOIN users u ON c.user_id = u.id
     JOIN courses co ON c.course_id = co.id
     WHERE c.credential_id = ? OR c.id = ?`,
    [key, key]
  );
  if (!cert) return res.status(404).json({ error: 'Certificate not found', valid: false });
  const meta = withMeta(cert);
  try {
    meta.badges = db.all(
      `SELECT ub.*, b.slug as badge_slug, b.name as badge_name, b.description as badge_description,
              b.icon as badge_icon, b.color as badge_color, b.criteria as badge_criteria,
              c.title as course_title
       FROM user_badges ub
       JOIN badges b ON b.id = ub.badge_id
       LEFT JOIN courses c ON c.id = ub.course_id
       WHERE ub.user_id = ? AND (ub.course_id = ? OR ub.course_id IS NULL)
       ORDER BY ub.awarded_at DESC`,
      [cert.user_id, cert.course_id]
    ).map(withBadgeMeta);
  } catch (err) {
    meta.badges = [];
  }
  if (!meta.valid) {
    return res.status(410).json({ error: 'This certificate has been revoked.', valid: false, certificate: meta });
  }
  res.json(meta);
});

module.exports = router;
