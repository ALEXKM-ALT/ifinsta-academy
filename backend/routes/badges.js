const express = require('express');
const router = express.Router();
const { requireAuth, requireRole } = require('../middleware/auth');
const { notify } = require('../lib/notify');
const { ensureBadgeCatalog, awardBadge, getAwardByCredential, withBadgeMeta } = require('../lib/badges');

function awardQuery(where = '') {
  return `
    SELECT ub.*, b.slug as badge_slug, b.name as badge_name,
           b.description as badge_description, b.icon as badge_icon,
           b.color as badge_color, b.criteria as badge_criteria,
           u.first_name, u.last_name, u.email, c.title as course_title
    FROM user_badges ub
    JOIN badges b ON b.id = ub.badge_id
    JOIN users u ON u.id = ub.user_id
    LEFT JOIN courses c ON c.id = ub.course_id
    ${where}
  `;
}

function listAwards(db, userId) {
  ensureBadgeCatalog(db);
  return db.all(`${awardQuery('WHERE ub.user_id = ?')} ORDER BY ub.awarded_at DESC, ub.id DESC`, [userId])
    .map(withBadgeMeta);
}

// Badge catalogue
router.get('/catalog', (req, res) => {
  const db = req.db;
  ensureBadgeCatalog(db);
  res.json(db.all('SELECT * FROM badges ORDER BY name'));
});

// My badges
router.get('/me', requireAuth, (req, res) => {
  res.json(listAwards(req.db, req.auth.id));
});

// Badges for a user (self or admin)
router.get('/user/:userId', requireAuth, (req, res) => {
  if (req.auth.role !== 'super_admin' && String(req.auth.id) !== String(req.params.userId)) {
    return res.status(403).json({ error: 'Not authorized' });
  }
  res.json(listAwards(req.db, req.params.userId));
});

// Award a badge (admin, or instructor for their own course / creator badges)
router.post('/award', requireRole('super_admin', 'instructor'), (req, res) => {
  const db = req.db;
  const body = req.body || {};
  const userId = body.user_id;
  const slug = body.slug || body.badge_slug;
  const courseId = body.course_id || null;

  if (!userId || !slug) return res.status(400).json({ error: 'user_id and slug are required' });

  const user = db.get('SELECT id, first_name, last_name FROM users WHERE id = ?', [userId]);
  if (!user) return res.status(404).json({ error: 'User not found' });

  let course = null;
  if (courseId) {
    course = db.get('SELECT * FROM courses WHERE id = ?', [courseId]);
    if (!course) return res.status(404).json({ error: 'Course not found' });
  }

  if (req.auth.role === 'instructor') {
    const isSelf = String(req.auth.id) === String(userId);
    const ownsCourse = course && String(course.created_by) === String(req.auth.id);
    const creatorBadge = ['course-creator', 'ai-course-creator'].includes(slug);
    if (!ownsCourse && !(isSelf && creatorBadge)) {
      return res.status(403).json({ error: 'Instructors can only award badges for their own courses.' });
    }
    if (isSelf && course && !ownsCourse) {
      return res.status(403).json({ error: 'Instructors can only award badges for their own courses.' });
    }
  }

  try {
    const award = awardBadge(db, {
      userId,
      slug,
      courseId,
      awardedBy: req.auth.id,
      evidence: body.evidence || (course ? `Awarded for ${course.title}` : 'Awarded by IFINSTA Academy')
    });
    if (!award.alreadyEarned) {
      notify(
        db,
        userId,
        `Badge earned: ${award.badge_name}`,
        `You earned the ${award.badge_name} badge${course ? ` for ${course.title}` : ''}.`,
        award.verification_url
      );
    }
    res.status(award.alreadyEarned ? 200 : 201).json(award);
  } catch (err) {
    res.status(400).json({ error: err.message || 'Could not award badge' });
  }
});

// Revoke a badge award (admin)
router.post('/:id/revoke', requireRole('super_admin'), (req, res) => {
  const db = req.db;
  db.run("UPDATE user_badges SET status = 'revoked' WHERE id = ?", [req.params.id]);
  res.json({ message: 'Badge revoked' });
});

// Verify a badge (public) - accepts badge credential ID or award id
router.get('/verify/:id', (req, res) => {
  const db = req.db;
  ensureBadgeCatalog(db);
  const award = getAwardByCredential(db, String(req.params.id).trim());
  if (!award) return res.status(404).json({ error: 'Badge not found', valid: false });
  if (!award.valid) {
    return res.status(410).json({ error: 'This badge has been revoked.', valid: false, badge: award });
  }
  res.json(award);
});

module.exports = router;
