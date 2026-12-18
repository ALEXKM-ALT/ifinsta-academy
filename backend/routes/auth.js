const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const router = express.Router();
const { JWT_SECRET, requireAuth } = require('../middleware/auth');
const { rateLimit } = require('../middleware/security');
const { notify } = require('../lib/notify');

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 60, message: 'Too many attempts. Please wait a few minutes and try again.' });

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const ALLOWED_ROLES = ['student', 'instructor', 'tutor'];

function publicUser(user) {
  return {
    id: user.id,
    email: user.email,
    first_name: user.first_name,
    last_name: user.last_name,
    role: user.role,
    avatar_url: user.avatar_url,
    phone: user.phone,
    organization_id: user.organization_id,
    headline: user.headline,
    bio: user.bio,
    verified: user.verified
  };
}

function issueToken(user) {
  return jwt.sign({ id: user.id, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
}

// Register
router.post('/register', authLimiter, (req, res) => {
  const { email, password, first_name, last_name, role, phone } = req.body || {};
  const db = req.db;
  const accountRole = role || 'student';

  if (!email || !password || !first_name || !last_name) {
    return res.status(400).json({ error: 'First name, last name, email and password are required.' });
  }
  if (!EMAIL_RE.test(String(email))) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }
  if (String(password).length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  }
  if (!ALLOWED_ROLES.includes(accountRole)) {
    return res.status(400).json({ error: 'Invalid account type.' });
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const existing = db.get('SELECT id FROM users WHERE LOWER(email) = ?', [normalizedEmail]);
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists. Try signing in.' });
  }

  const hashedPassword = bcrypt.hashSync(String(password), 10);
  try {
    const result = db.run(
      'INSERT INTO users (email, password, first_name, last_name, role, phone) VALUES (?, ?, ?, ?, ?, ?)',
      [normalizedEmail, hashedPassword, String(first_name).trim(), String(last_name).trim(), accountRole, phone ? String(phone).trim() : null]
    );

    const user = db.get('SELECT * FROM users WHERE id = ?', [result.lastInsertRowid]);
    const token = issueToken(user);
    notify(db, user.id, 'Welcome to IFINSTA Academy', 'Start with a course, track your progress, and earn a verifiable certificate.', '/Courses/');

    res.status(201).json({ token, user: publicUser(user) });
  } catch (err) {
    console.error('Registration failed:', err.message);
    res.status(500).json({ error: 'Unable to create your account right now. Please try again.' });
  }
});

// Login
router.post('/login', authLimiter, (req, res) => {
  const { email, password } = req.body || {};
  const db = req.db;

  if (typeof email !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  try {
    const user = db.get('SELECT * FROM users WHERE LOWER(email) = ?', [email.trim().toLowerCase()]);
    if (!user || !bcrypt.compareSync(password, user.password)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    if (Number(user.is_active) === 0) {
      return res.status(403).json({ error: 'This account has been deactivated. Contact support for help.' });
    }

    db.run('UPDATE users SET last_login_at = CURRENT_TIMESTAMP WHERE id = ?', [user.id]);
    const token = issueToken(user);
    res.json({ token, user: publicUser(user) });
  } catch (err) {
    console.error('Login failed:', err);
    res.status(500).json({ error: 'Unable to log in. Please try again later.' });
  }
});

// Get current user
router.get('/me', requireAuth, (req, res) => {
  const db = req.db;
  const user = db.get(
    `SELECT id, email, first_name, last_name, role, avatar_url, phone, organization_id,
            headline, bio, verified, created_at, last_login_at
     FROM users WHERE id = ?`,
    [req.auth.id]
  );
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(user);
});

// Update my profile
router.put('/me', requireAuth, (req, res) => {
  const db = req.db;
  const { first_name, last_name, phone, headline, bio, avatar_url } = req.body || {};
  const existing = db.get('SELECT * FROM users WHERE id = ?', [req.auth.id]);
  if (!existing) return res.status(404).json({ error: 'User not found' });

  db.run(
    `UPDATE users SET first_name = ?, last_name = ?, phone = ?, headline = ?, bio = ?, avatar_url = ?,
       updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
    [
      first_name ?? existing.first_name,
      last_name ?? existing.last_name,
      phone ?? existing.phone,
      headline ?? existing.headline,
      bio ?? existing.bio,
      avatar_url ?? existing.avatar_url,
      req.auth.id
    ]
  );
  res.json({ message: 'Profile updated' });
});

// Change password
router.put('/password', requireAuth, (req, res) => {
  const db = req.db;
  const { current_password, new_password } = req.body || {};
  if (!current_password || !new_password) {
    return res.status(400).json({ error: 'Current and new password are required.' });
  }
  if (String(new_password).length < 8) {
    return res.status(400).json({ error: 'New password must be at least 8 characters.' });
  }
  const user = db.get('SELECT * FROM users WHERE id = ?', [req.auth.id]);
  if (!user || !bcrypt.compareSync(current_password, user.password)) {
    return res.status(400).json({ error: 'Current password is incorrect.' });
  }
  db.run('UPDATE users SET password = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [
    bcrypt.hashSync(String(new_password), 10),
    req.auth.id
  ]);
  res.json({ message: 'Password updated' });
});

// Request password reset
router.post('/forgot-password', authLimiter, (req, res) => {
  const db = req.db;
  const { email } = req.body || {};
  if (!email) return res.status(400).json({ error: 'Email is required.' });

  const user = db.get('SELECT * FROM users WHERE LOWER(email) = ?', [String(email).trim().toLowerCase()]);
  // Always respond the same way to avoid account enumeration.
  if (!user) {
    return res.json({ message: 'If an account exists for that email, a reset link has been created.' });
  }

  const token = crypto.randomBytes(24).toString('hex');
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
  db.run('INSERT INTO password_resets (user_id, token, expires_at) VALUES (?, ?, ?)', [user.id, token, expiresAt]);

  const response = { message: 'If an account exists for that email, a reset link has been created.' };
  if (process.env.NODE_ENV !== 'production') {
    response.reset_token = token;
    response.reset_url = `/reset-password?token=${token}`;
  }
  res.json(response);
});

// Reset password with token
router.post('/reset-password', authLimiter, (req, res) => {
  const db = req.db;
  const { token, password } = req.body || {};
  if (!token || !password) return res.status(400).json({ error: 'Token and new password are required.' });
  if (String(password).length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters.' });

  const record = db.get('SELECT * FROM password_resets WHERE token = ? AND used = 0', [token]);
  if (!record) return res.status(400).json({ error: 'This reset link is invalid or has already been used.' });
  if (new Date(record.expires_at).getTime() < Date.now()) {
    return res.status(400).json({ error: 'This reset link has expired. Request a new one.' });
  }

  db.run('UPDATE users SET password = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [
    bcrypt.hashSync(String(password), 10),
    record.user_id
  ]);
  db.run('UPDATE password_resets SET used = 1 WHERE id = ?', [record.id]);
  res.json({ message: 'Password reset successfully. You can now sign in.' });
});

// Logout (client clears token; endpoint kept for symmetry)
router.post('/logout', (req, res) => {
  res.json({ message: 'Signed out' });
});

module.exports = router;
