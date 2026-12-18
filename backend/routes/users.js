const express = require('express');
const router = express.Router();
const { requireRole, requireAuth, getAuth } = require('../middleware/auth');

const ROLES = ['super_admin', 'instructor', 'tutor', 'student', 'organization', 'parent'];

// Public instructor directory
router.get('/instructors', (req, res) => {
  const db = req.db;
  const instructors = db.all(
    `SELECT u.id, u.first_name, u.last_name, u.role, u.headline, u.bio, u.avatar_url,
       (SELECT COUNT(*) FROM courses c WHERE c.created_by = u.id) as course_count,
       (SELECT COUNT(*) FROM enrollments e JOIN courses c ON e.course_id = c.id WHERE c.created_by = u.id) as student_count
     FROM users u WHERE u.role IN ('instructor', 'tutor') AND u.is_active = 1
     ORDER BY course_count DESC, u.first_name`
  );
  res.json(instructors);
});

// Get all users (admin only)
router.get('/', requireRole('super_admin'), (req, res) => {
  const db = req.db;
  const role = req.query.role || '';
  const search = String(req.query.search || '').trim();
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 20, 1), 100);
  const offset = (page - 1) * limit;

  const filters = [];
  const params = [];
  if (role) { filters.push('role = ?'); params.push(role); }
  if (search) {
    filters.push('(first_name LIKE ? OR last_name LIKE ? OR email LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like);
  }
  const where = filters.length ? ` WHERE ${filters.join(' AND ')}` : '';

  const users = db.all(
    `SELECT id, email, first_name, last_name, role, avatar_url, phone, organization_id,
            is_active, created_at, last_login_at
     FROM users${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  const total = db.get(`SELECT COUNT(*) as count FROM users${where}`, ...params).count;
  res.json({ users, total, page, limit });
});

// Get user by ID (self or admin)
router.get('/:id', requireAuth, (req, res) => {
  const db = req.db;
  if (req.auth.role !== 'super_admin' && String(req.auth.id) !== String(req.params.id)) {
    return res.status(403).json({ error: 'Not authorized' });
  }
  const user = db.get(
    `SELECT id, email, first_name, last_name, role, avatar_url, phone, organization_id,
            headline, bio, verified, is_active, created_at, last_login_at
     FROM users WHERE id = ?`,
    [req.params.id]
  );
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(user);
});

// Update user (self limited or admin)
router.put('/:id', requireAuth, (req, res) => {
  const db = req.db;
  const isAdmin = req.auth.role === 'super_admin';
  if (!isAdmin && String(req.auth.id) !== String(req.params.id)) {
    return res.status(403).json({ error: 'Not authorized' });
  }
  const existing = db.get('SELECT * FROM users WHERE id = ?', [req.params.id]);
  if (!existing) return res.status(404).json({ error: 'User not found' });

  const { first_name, last_name, role, phone, avatar_url, organization_id, is_active, headline, bio } = req.body || {};
  if (isAdmin && role && !ROLES.includes(role)) {
    return res.status(400).json({ error: 'Invalid role.' });
  }

  const nextRole = isAdmin ? (role ?? existing.role) : existing.role;
  const nextOrg = isAdmin ? (organization_id ?? existing.organization_id) : existing.organization_id;
  const nextActive = isAdmin ? (is_active ?? existing.is_active) : existing.is_active;

  db.run(
    `UPDATE users SET first_name = ?, last_name = ?, role = ?, phone = ?, avatar_url = ?,
       organization_id = ?, is_active = ?, headline = ?, bio = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [
      first_name ?? existing.first_name,
      last_name ?? existing.last_name,
      nextRole,
      phone ?? existing.phone,
      avatar_url ?? existing.avatar_url,
      nextOrg,
      nextActive ? 1 : 0,
      headline ?? existing.headline,
      bio ?? existing.bio,
      req.params.id
    ]
  );
  res.json({ message: 'User updated' });
});

// Delete user (admin only)
router.delete('/:id', requireRole('super_admin'), (req, res) => {
  const db = req.db;
  if (String(req.auth.id) === String(req.params.id)) {
    return res.status(400).json({ error: 'You cannot delete your own account.' });
  }
  db.run('DELETE FROM users WHERE id = ?', [req.params.id]);
  res.json({ message: 'User deleted' });
});

module.exports = router;
