function tableColumns(db, table) {
  try {
    const result = db.exec(`PRAGMA table_info(${table})`);
    if (!result.length) return [];
    const nameIndex = result[0].columns.indexOf('name');
    return result[0].values.map(row => row[nameIndex]);
  } catch {
    return [];
  }
}

function ensureColumn(db, table, column, definition) {
  if (!tableColumns(db, table).includes(column)) {
    db.run(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

function queryRows(db, sql) {
  const result = db.exec(sql);
  if (!result.length) return [];
  const { columns, values } = result[0];
  return values.map(row => {
    const obj = {};
    columns.forEach((col, i) => { obj[col] = row[i]; });
    return obj;
  });
}

function migrate(db) {
  // Users
  ensureColumn(db, 'users', 'bio', 'TEXT');
  ensureColumn(db, 'users', 'headline', 'TEXT');
  ensureColumn(db, 'users', 'verified', 'INTEGER DEFAULT 0');
  ensureColumn(db, 'users', 'last_login_at', 'DATETIME');

  // Courses
  ensureColumn(db, 'courses', 'category', 'TEXT');
  ensureColumn(db, 'courses', 'outcomes', 'TEXT');
  ensureColumn(db, 'courses', 'requirements', 'TEXT');
  ensureColumn(db, 'courses', 'featured', 'INTEGER DEFAULT 0');
  ensureColumn(db, 'courses', 'duration_weeks', 'INTEGER');
  ensureColumn(db, 'courses', 'language', "TEXT DEFAULT 'English'");
  ensureColumn(db, 'courses', 'certificate', 'INTEGER DEFAULT 1');
  ensureColumn(db, 'courses', 'updated_at', 'DATETIME');

  // Certificates
  ensureColumn(db, 'certificates', 'credential_id', 'TEXT');
  ensureColumn(db, 'certificates', 'status', "TEXT DEFAULT 'issued'");

  // Enrollments
  ensureColumn(db, 'enrollments', 'payment_status', "TEXT DEFAULT 'paid'");
  ensureColumn(db, 'enrollments', 'last_accessed_at', 'DATETIME');

  // Assessments
  ensureColumn(db, 'assessments', 'pass_score', 'INTEGER DEFAULT 70');
  ensureColumn(db, 'assessments', 'max_attempts', 'INTEGER DEFAULT 3');
  ensureColumn(db, 'assessments', 'instructions', 'TEXT');

  // Lessons
  ensureColumn(db, 'lessons', 'resource_url', 'TEXT');
  ensureColumn(db, 'lessons', 'transcript', 'TEXT');
  ensureColumn(db, 'lessons', 'is_preview', 'INTEGER DEFAULT 0');

  // Submissions
  ensureColumn(db, 'submissions', 'status', "TEXT DEFAULT 'submitted'");
  ensureColumn(db, 'submissions', 'attempt', 'INTEGER DEFAULT 1');

  // Support
  ensureColumn(db, 'support_tickets', 'response', 'TEXT');
  ensureColumn(db, 'support_tickets', 'assigned_to', 'INTEGER');

  // Bit-by-bit practice questions
  db.run(`CREATE TABLE IF NOT EXISTS practice_questions (
    id INTEGER PRIMARY KEY,
    lesson_id INTEGER NOT NULL,
    prompt TEXT NOT NULL,
    type TEXT CHECK (type IN ('multiple_choice', 'true_false', 'short_answer')),
    options TEXT,
    correct_answer TEXT NOT NULL,
    explanation TEXT,
    sort_order INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (lesson_id) REFERENCES lessons(id)
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS practice_attempts (
    id INTEGER PRIMARY KEY,
    question_id INTEGER NOT NULL,
    student_id INTEGER NOT NULL,
    answer TEXT,
    correct INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (question_id) REFERENCES practice_questions(id),
    FOREIGN KEY (student_id) REFERENCES users(id)
  )`);
  db.run('CREATE INDEX IF NOT EXISTS idx_practice_questions_lesson ON practice_questions(lesson_id)');
  db.run('CREATE INDEX IF NOT EXISTS idx_practice_attempts_student ON practice_attempts(student_id)');

  // Live classes
  ensureColumn(db, 'live_classes', 'status', "TEXT DEFAULT 'scheduled'");

  // Digital badges (existing databases get the tables on boot)
  db.run(`CREATE TABLE IF NOT EXISTS badges (
    id INTEGER PRIMARY KEY,
    slug TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    icon TEXT DEFAULT '🏅',
    color TEXT DEFAULT '#168a64',
    criteria TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS user_badges (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL,
    badge_id INTEGER NOT NULL,
    course_id INTEGER,
    credential_id TEXT UNIQUE,
    evidence TEXT,
    awarded_by INTEGER,
    status TEXT DEFAULT 'earned',
    awarded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (badge_id) REFERENCES badges(id),
    FOREIGN KEY (course_id) REFERENCES courses(id),
    FOREIGN KEY (awarded_by) REFERENCES users(id)
  )`);
  db.run('CREATE INDEX IF NOT EXISTS idx_user_badges_user ON user_badges(user_id)');
  db.run('CREATE INDEX IF NOT EXISTS idx_user_badges_course ON user_badges(course_id)');

  // Indexes
  db.run('CREATE UNIQUE INDEX IF NOT EXISTS idx_certificates_credential ON certificates(credential_id)');
  db.run('CREATE INDEX IF NOT EXISTS idx_users_role ON users(role)');
  db.run('CREATE INDEX IF NOT EXISTS idx_reviews_course ON reviews(course_id)');
  db.run('CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id)');

  // Backfill categories for existing courses
  db.run(`UPDATE courses SET category = CASE
    WHEN LOWER(title) LIKE '%data%' OR LOWER(title) LIKE '%machine%' OR LOWER(title) LIKE '%ai%' THEN 'Data & AI'
    WHEN LOWER(title) LIKE '%design%' OR LOWER(title) LIKE '%ux%' OR LOWER(title) LIKE '%graphic%' THEN 'Design'
    WHEN LOWER(title) LIKE '%business%' OR LOWER(title) LIKE '%management%' OR LOWER(title) LIKE '%market%' OR LOWER(title) LIKE '%finance%' THEN 'Business'
    WHEN LOWER(title) LIKE '%web%' OR LOWER(title) LIKE '%python%' OR LOWER(title) LIKE '%network%' OR LOWER(title) LIKE '%security%' OR LOWER(title) LIKE '%cloud%' OR LOWER(title) LIKE '%software%' THEN 'Technology'
    ELSE 'Professional' END
    WHERE category IS NULL OR TRIM(category) = ''`);

  // Backfill credential IDs for existing certificates
  const missing = queryRows(db, 'SELECT id, issued_at FROM certificates WHERE credential_id IS NULL');
  missing.forEach(row => {
    const year = new Date(row.issued_at || Date.now()).getFullYear();
    const suffix = String(row.id).padStart(6, '0');
    db.run('UPDATE certificates SET credential_id = ? WHERE id = ?', [`IFINSTA-${year}-${suffix}`, row.id]);
  });
}

module.exports = { migrate, ensureColumn, tableColumns, queryRows };
