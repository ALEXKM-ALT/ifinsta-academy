const crypto = require('crypto');

const BADGE_DEFINITIONS = [
  {
    slug: 'course-graduate',
    name: 'Course Graduate',
    description: 'Completed an IFINSTA Academy course and claimed a verifiable certificate.',
    icon: '🎓',
    color: '#168a64',
    criteria: 'Complete all lessons in a course, satisfy any payment requirement, and claim the course certificate.'
  },
  {
    slug: 'first-certificate',
    name: 'First Certificate',
    description: 'Earned a first verifiable IFINSTA Academy certificate.',
    icon: '⭐',
    color: '#d97706',
    criteria: 'Receive your first issued IFINSTA Academy certificate.'
  },
  {
    slug: 'course-creator',
    name: 'Course Creator',
    description: 'Published a course on IFINSTA Academy.',
    icon: '🛠️',
    color: '#2563eb',
    criteria: 'Create and publish at least one course as an IFINSTA instructor.'
  },
  {
    slug: 'ai-course-creator',
    name: 'AI Course Creator',
    description: 'Created and published an artificial intelligence course on IFINSTA Academy.',
    icon: '🤖',
    color: '#0f766e',
    criteria: 'Publish a course in Data & AI, or a course whose title focuses on artificial intelligence, machine learning, or data science.'
  },
  {
    slug: 'lab-champion',
    name: 'IFINSTA Lab Champion',
    description: 'Passed hands-on IFINSTA Lab data exercises.',
    icon: '🧪',
    color: '#db2777',
    criteria: 'Pass IFINSTA Lab exercises awarded by an instructor or administrator.'
  }
];

function queryRows(db, sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

function ensureBadgeCatalog(db) {
  BADGE_DEFINITIONS.forEach(badge => {
    db.run(
      `INSERT OR IGNORE INTO badges (slug, name, description, icon, color, criteria)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [badge.slug, badge.name, badge.description, badge.icon, badge.color, badge.criteria]
    );
  });
}

function makeBadgeCredential() {
  return `IFINSTA-BADGE-${new Date().getFullYear()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

function withBadgeMeta(award) {
  if (!award) return award;
  return {
    ...award,
    badge_credential_id: award.credential_id,
    verification_url: `/badge/?id=${encodeURIComponent(award.credential_id || award.id)}`,
    valid: (award.status || 'earned') === 'earned'
  };
}

function awardSelect() {
  return `
    SELECT ub.*, ub.credential_id,
           b.slug as badge_slug, b.name as badge_name, b.description as badge_description,
           b.icon as badge_icon, b.color as badge_color, b.criteria as badge_criteria,
           u.first_name, u.last_name, u.email,
           c.title as course_title
    FROM user_badges ub
    JOIN badges b ON b.id = ub.badge_id
    JOIN users u ON u.id = ub.user_id
    LEFT JOIN courses c ON c.id = ub.course_id
  `;
}

function getAwardById(db, id) {
  const rows = queryRows(db, `${awardSelect()} WHERE ub.id = ?`, [id]);
  return rows.length ? withBadgeMeta(rows[0]) : null;
}

function getAwardByCredential(db, credentialId) {
  const rows = queryRows(db, `${awardSelect()} WHERE ub.credential_id = ? OR ub.id = ?`, [credentialId, credentialId]);
  return rows.length ? withBadgeMeta(rows[0]) : null;
}

function findExistingAward(db, userId, badgeId, courseId) {
  const rows = courseId
    ? queryRows(db, 'SELECT * FROM user_badges WHERE user_id = ? AND badge_id = ? AND course_id = ?', [userId, badgeId, courseId])
    : queryRows(db, 'SELECT * FROM user_badges WHERE user_id = ? AND badge_id = ? AND course_id IS NULL', [userId, badgeId]);
  return rows.length ? rows[0] : null;
}

function awardBadge(db, { userId, slug, courseId = null, awardedBy = null, evidence = null }) {
  ensureBadgeCatalog(db);
  const definitions = queryRows(db, 'SELECT * FROM badges WHERE slug = ?', [slug]);
  if (!definitions.length) throw new Error(`Unknown badge: ${slug}`);
  const badge = definitions[0];

  const existing = findExistingAward(db, userId, badge.id, courseId);
  if (existing) return { ...getAwardById(db, existing.id), alreadyEarned: true };

  db.run(
    `INSERT INTO user_badges (user_id, badge_id, course_id, credential_id, evidence, awarded_by, status)
     VALUES (?, ?, ?, ?, ?, ?, 'earned')`,
    [userId, badge.id, courseId || null, makeBadgeCredential(), evidence, awardedBy]
  );
  const inserted = queryRows(db, 'SELECT last_insert_rowid() AS id');
  const id = inserted.length ? inserted[0].id : null;
  return { ...getAwardById(db, id), alreadyEarned: false };
}

function awardBadgesForCertificate(db, cert, awardedBy = null) {
  if (!cert || !cert.user_id || !cert.course_id) return [];
  const awards = [];
  try {
    awards.push(awardBadge(db, {
      userId: cert.user_id,
      slug: 'course-graduate',
      courseId: cert.course_id,
      awardedBy,
      evidence: `Certificate ${cert.credential_id || cert.id} issued for course ${cert.course_id}.`
    }));
    const counts = queryRows(db, 'SELECT COUNT(*) as count FROM certificates WHERE user_id = ?', [cert.user_id]);
    if (counts.length && Number(counts[0].count) <= 1) {
      awards.push(awardBadge(db, {
        userId: cert.user_id,
        slug: 'first-certificate',
        courseId: null,
        awardedBy,
        evidence: `First certificate ${cert.credential_id || cert.id} issued.`
      }));
    }
  } catch (err) {
    console.error('Failed to award certificate badges:', err.message);
  }
  return awards;
}

function isAiCourse(course) {
  const haystack = `${course && course.title || ''} ${course && course.category || ''}`.toLowerCase();
  return /data & ai|artificial intelligence|\bai\b|machine learning|data science/.test(haystack);
}

function awardBadgesForCourseCreated(db, course, awardedBy = null) {
  if (!course || !course.created_by) return [];
  const awards = [];
  try {
    awards.push(awardBadge(db, {
      userId: course.created_by,
      slug: 'course-creator',
      courseId: course.id,
      awardedBy,
      evidence: `Published course: ${course.title}`
    }));
    if (isAiCourse(course)) {
      awards.push(awardBadge(db, {
        userId: course.created_by,
        slug: 'ai-course-creator',
        courseId: course.id,
        awardedBy,
        evidence: `Published AI course: ${course.title}`
      }));
    }
  } catch (err) {
    console.error('Failed to award course-creator badges:', err.message);
  }
  return awards;
}

module.exports = {
  BADGE_DEFINITIONS,
  ensureBadgeCatalog,
  makeBadgeCredential,
  withBadgeMeta,
  getAwardById,
  getAwardByCredential,
  awardBadge,
  awardBadgesForCertificate,
  awardBadgesForCourseCreated,
  isAiCourse
};
