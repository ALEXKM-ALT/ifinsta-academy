const express = require('express');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const router = express.Router();
const { getAuth, requireAuth, requireRole } = require('../middleware/auth');
const { notify } = require('../lib/notify');

let sqlPromise = null;
function loadSqlJs() {
  if (!sqlPromise) sqlPromise = require('sql.js')();
  return sqlPromise;
}

const BLOCKED_SQL = /\b(insert|update|delete|drop|alter|create|attach|detach|pragma|vacuum|replace|truncate|grant|reindex)\b/i;

function parseCsv(text, maxRows = 25) {
  if (!text) return { headers: [], rows: [] };
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  const src = String(text);
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field); field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
      if (rows.length > maxRows + 1) break;
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length) { row.push(field); if (row.length > 1 || row[0] !== '') rows.push(row); }
  if (!rows.length) return { headers: [], rows: [] };
  return { headers: rows[0], rows: rows.slice(1, maxRows + 1) };
}

function normVal(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return String(Math.round(v * 1000000) / 1000000);
  return String(v).trim();
}

function runQueryOnDataset(SQL, datasetSql, query) {
  const db = new SQL.Database();
  try {
    if (datasetSql) db.run(datasetSql);
    const stmt = db.prepare(query);
    const rows = [];
    let columns = [];
    try {
      columns = stmt.getColumnNames ? stmt.getColumnNames() : [];
      while (stmt.step()) {
        rows.push(stmt.getAsObject());
        if (rows.length > 200) break;
      }
    } finally {
      stmt.free();
    }
    return { columns, rows };
  } finally {
    db.close();
  }
}

function validateSqlQuery(raw) {
  let sql = String(raw || '').trim();
  if (sql.endsWith(';')) sql = sql.slice(0, -1).trim();
  if (!sql) return { error: 'Write a query first — the editor is empty.' };
  if (sql.includes(';')) return { error: 'Only one query at a time, please (remove extra statements).' };
  if (!/^(select|with)\b/i.test(sql)) return { error: 'Labs run read-only queries: start your answer with SELECT.' };
  if (BLOCKED_SQL.test(sql)) return { error: 'That query tries to change data. Lab queries are read-only (SELECT only).' };
  return { sql };
}

const BLOCKED_PY = /(^\s*(import|from)\s+(os|sys|subprocess|socket|urllib|http|shutil|importlib|pathlib)\b|__import__|\beval\s*\(|\bexec\s*\(|open\s*\([^)]*['"][wax+])/m;

function runPythonLab(code, exercise) {
  return new Promise(resolve => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ifinsta-lab-'));
    const base = String(exercise.dataset_name || 'data.csv').split(/\s+/)[0];
    const dataFile = base.endsWith('.csv') ? base : 'data.csv';
    try {
      fs.writeFileSync(path.join(tmp, 'main.py'), String(code || ''), 'utf8');
      if (exercise.dataset_csv) fs.writeFileSync(path.join(tmp, dataFile), exercise.dataset_csv, 'utf8');
    } catch (err) {
      fs.rmSync(tmp, { recursive: true, force: true });
      return resolve({ error: 'Could not prepare lab workspace: ' + err.message });
    }
    const pythonBin = process.env.PYTHON_BIN || (process.platform === 'win32' ? 'python' : 'python3');
    execFile(
      pythonBin,
      ['-I', 'main.py'],
      {
        cwd: tmp,
        timeout: 8000,
        maxBuffer: 256 * 1024,
        env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1', PYTHONIOENCODING: 'utf-8' }
      },
      (err, stdout, stderr) => {
        fs.rmSync(tmp, { recursive: true, force: true });
        if (err && err.killed) return resolve({ error: 'Your code ran too long and was stopped (8s limit). Keep it efficient.' });
        if (err && !stdout) return resolve({ error: 'Your code hit an error:\n' + String(stderr || err.message).slice(0, 600) });
        resolve({ stdout: String(stdout || '') });
      }
    );
  });
}

async function evaluate(exercise, answer) {
  if (exercise.type === 'python') {
    const code = String(answer ?? '');
    if (!code.trim()) return { passed: false, score: 0, feedback: 'Write some Python first — the editor is empty.', invalid: true };
    if (BLOCKED_PY.test(code)) {
      return { passed: false, score: 0, feedback: 'That code uses a blocked module/operation. Labs allow data analysis (csv, collections, statistics, pandas if installed) but not system/network access.', invalid: true };
    }
    const run = await runPythonLab(code, exercise);
    if (run.error) return { passed: false, score: 0, feedback: run.error, invalid: true, output: '' };
    const normLines = s => String(s || '').split(/\r?\n/).map(l => l.trim()).filter(l => l !== '');
    const gotLines = normLines(run.stdout);
    const expLines = normLines(exercise.expected_answer);
    const passed = gotLines.length === expLines.length && gotLines.every((l, i) => l === expLines[i]);
    return {
      passed,
      score: passed ? 100 : 0,
      feedback: passed
        ? 'Correct — your code produced exactly the expected output.'
        : `Not quite. Expected ${expLines.length} line(s) of output:\n${expLines.join('\n')}\n\nYour code printed:\n${gotLines.join('\n') || '(nothing)'}`,
      output: run.stdout
    };
  }

  if (exercise.type === 'answer') {
    const givenRaw = String(answer ?? '').trim();
    const expectedRaw = String(exercise.expected_answer ?? '').trim();
    const givenNum = Number(givenRaw);
    const expectedNum = Number(expectedRaw);
    let passed;
    if (givenRaw !== '' && !Number.isNaN(givenNum) && !Number.isNaN(expectedNum)) {
      passed = Math.abs(givenNum - expectedNum) <= Number(exercise.answer_tolerance || 0);
    } else {
      const norm = s => s.trim().toLowerCase().replace(/\s+/g, ' ');
      passed = norm(givenRaw) === norm(expectedRaw);
    }
    return {
      passed,
      score: passed ? 100 : 0,
      feedback: passed
        ? 'Correct — your answer matches the expected result.'
        : 'Not quite. Check the dataset above, re-read the task, and try again.'
    };
  }

  const SQL = await loadSqlJs();
  const check = validateSqlQuery(answer);
  if (check.error) return { passed: false, score: 0, feedback: check.error, invalid: true };

  let got;
  let expected;
  try {
    got = runQueryOnDataset(SQL, exercise.dataset_sql, check.sql);
  } catch (err) {
    return { passed: false, score: 0, feedback: 'Your query could not run: ' + err.message, invalid: true };
  }
  try {
    expected = runQueryOnDataset(SQL, exercise.dataset_sql, exercise.expected_sql);
  } catch (err) {
    return { passed: false, score: 0, feedback: 'Lab setup error: ' + err.message, invalid: true };
  }

  const normRows = rows => rows.map(r => Object.values(r).map(normVal).join(' | '));
  const gotNorm = normRows(got.rows);
  const expNorm = normRows(expected.rows);
  const exact = gotNorm.length === expNorm.length && gotNorm.every((r, i) => r === expNorm[i]);

  if (exact) {
    return {
      passed: true,
      score: 100,
      feedback: `Correct — your query returned exactly the expected ${expNorm.length} row${expNorm.length === 1 ? '' : 's'}.`,
      resultRows: got.rows.slice(0, 10),
      resultColumns: got.columns
    };
  }

  const matched = gotNorm.filter(r => expNorm.includes(r)).length;
  const score = expNorm.length ? Math.round((matched / expNorm.length) * 100) : 0;
  let hint = `Expected ${expNorm.length} row${expNorm.length === 1 ? '' : 's'}, your query returned ${gotNorm.length}.`;
  if (gotNorm.length === expNorm.length && matched < expNorm.length) {
    hint += ' Same number of rows, but values or order differ — check your SELECT columns, filters and ORDER BY.';
  } else if (matched > 0) {
    hint += ` ${matched} of the expected rows matched. Review your WHERE clause and joins.`;
  } else {
    hint += ' No expected rows matched yet — re-check the dataset columns and table names.';
  }

  return {
    passed: false,
    score: Math.min(score, 99),
    feedback: hint,
    resultRows: got.rows.slice(0, 10),
    resultColumns: got.columns
  };
}

function canViewExercise(db, auth, exercise) {
  if (!auth) return false;
  if (auth.role === 'super_admin') return true;
  const course = db.get('SELECT created_by FROM courses WHERE id = ?', [exercise.course_id]);
  if (course && String(course.created_by) === String(auth.id)) return true;
  const enrolled = db.get(
    'SELECT id FROM enrollments WHERE user_id = ? AND course_id = ?',
    [auth.id, exercise.course_id]
  );
  return !!enrolled;
}

function publicExercise(db, exercise, auth) {
  const { expected_sql, expected_answer, dataset_sql, ...pub } = exercise;
  pub.dataset_preview = parseCsv(exercise.dataset_csv, 25);
  if (auth) {
    const best = db.get(
      'SELECT MAX(score) as best_score, MAX(passed) as passed, COUNT(*) as attempts FROM lab_submissions WHERE lab_id = ? AND student_id = ? AND draft = 0',
      [exercise.id, auth.id]
    );
    const draft = db.get(
      'SELECT answer FROM lab_submissions WHERE lab_id = ? AND student_id = ? AND draft = 1 ORDER BY updated_at DESC LIMIT 1',
      [exercise.id, auth.id]
    );
    pub.best_score = best ? best.best_score : null;
    pub.passed = best ? !!best.passed : false;
    pub.attempts = best ? best.attempts : 0;
    pub.saved_answer = draft ? draft.answer : null;
  }
  return pub;
}

// List labs for a course
router.get('/course/:courseId', (req, res) => {
  const db = req.db;
  const auth = getAuth(req);
  const exercises = db.all(
    'SELECT * FROM lab_exercises WHERE course_id = ? ORDER BY created_at, id',
    [req.params.courseId]
  );
  res.json(exercises.map(e => publicExercise(db, e, auth)));
});

// Create a lab exercise (instructor/tutor/admin, own courses)
router.post('/', requireRole('super_admin', 'instructor', 'tutor'), (req, res) => {
  const db = req.db;
  const b = req.body || {};
  if (!b.course_id || !b.title) return res.status(400).json({ error: 'course_id and title are required.' });
  const course = db.get('SELECT * FROM courses WHERE id = ?', [b.course_id]);
  if (!course) return res.status(404).json({ error: 'Course not found' });
  if (req.auth.role !== 'super_admin' && String(course.created_by) !== String(req.auth.id)) {
    return res.status(403).json({ error: 'You can only add labs to your own courses.' });
  }
  const type = ['answer', 'python'].includes(b.type) ? b.type : 'sql';
  if (type === 'sql' && (!b.dataset_sql || !b.expected_sql)) {
    return res.status(400).json({ error: 'SQL labs need dataset_sql and expected_sql.' });
  }
  if ((type === 'answer' || type === 'python') && (b.expected_answer === undefined || b.expected_answer === null || String(b.expected_answer).trim() === '')) {
    return res.status(400).json({ error: type === 'python' ? 'Python labs need expected_answer (the expected printed output).' : 'Answer labs need an expected_answer.' });
  }
  const result = db.run(
    `INSERT INTO lab_exercises
      (course_id, title, description, instructions, type, starter_code, dataset_name, dataset_csv,
       dataset_sql, expected_sql, expected_answer, answer_tolerance, max_attempts, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      b.course_id, String(b.title).trim(), b.description || null, b.instructions || null, type,
      b.starter_code || null, b.dataset_name || null, b.dataset_csv || null, b.dataset_sql || null,
      b.expected_sql || null, b.expected_answer ?? null, Number(b.answer_tolerance || 0),
      Number(b.max_attempts || 0), req.auth.id
    ]
  );
  res.status(201).json({ id: result.lastInsertRowid });
});

// Delete a lab exercise (owner/admin)
router.delete('/:id', requireRole('super_admin', 'instructor', 'tutor'), (req, res) => {
  const db = req.db;
  const exercise = db.get('SELECT * FROM lab_exercises WHERE id = ?', [req.params.id]);
  if (!exercise) return res.status(404).json({ error: 'Lab not found' });
  const course = db.get('SELECT created_by FROM courses WHERE id = ?', [exercise.course_id]);
  if (req.auth.role !== 'super_admin' && (!course || String(course.created_by) !== String(req.auth.id))) {
    return res.status(403).json({ error: 'Not authorized' });
  }
  db.run('DELETE FROM lab_submissions WHERE lab_id = ?', [req.params.id]);
  db.run('DELETE FROM lab_exercises WHERE id = ?', [req.params.id]);
  res.json({ message: 'Lab deleted' });
});

// Get one lab (enrolled learners / owner / admin)
router.get('/:id', requireAuth, (req, res) => {
  const db = req.db;
  const exercise = db.get('SELECT * FROM lab_exercises WHERE id = ?', [req.params.id]);
  if (!exercise) return res.status(404).json({ error: 'Lab not found' });
  if (!canViewExercise(db, req.auth, exercise)) {
    return res.status(403).json({ error: 'Enroll in the course to access this lab.' });
  }
  res.json(publicExercise(db, exercise, req.auth));
});

// Save draft answer (auto-save while editing)
router.put('/:id/draft', requireAuth, (req, res) => {
  const db = req.db;
  const exercise = db.get('SELECT * FROM lab_exercises WHERE id = ?', [req.params.id]);
  if (!exercise) return res.status(404).json({ error: 'Lab not found' });
  if (!canViewExercise(db, req.auth, exercise)) {
    return res.status(403).json({ error: 'Enroll in the course to access this lab.' });
  }
  const answer = String((req.body || {}).answer ?? '');
  const existing = db.get(
    'SELECT id FROM lab_submissions WHERE lab_id = ? AND student_id = ? AND draft = 1 ORDER BY updated_at DESC LIMIT 1',
    [req.params.id, req.auth.id]
  );
  if (existing) {
    db.run('UPDATE lab_submissions SET answer = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [answer, existing.id]);
  } else {
    db.run(
      'INSERT INTO lab_submissions (lab_id, student_id, answer, draft, score, attempt) VALUES (?, ?, ?, 1, 0, 0)',
      [req.params.id, req.auth.id, answer]
    );
  }
  res.json({ message: 'Draft saved', saved_at: new Date().toISOString() });
});

// Submit / check a lab answer (auto-marked)
router.post('/:id/submit', requireAuth, async (req, res) => {
  const db = req.db;
  const exercise = db.get('SELECT * FROM lab_exercises WHERE id = ?', [req.params.id]);
  if (!exercise) return res.status(404).json({ error: 'Lab not found' });
  if (!canViewExercise(db, req.auth, exercise)) {
    return res.status(403).json({ error: 'Enroll in the course to access this lab.' });
  }
  const answer = String((req.body || {}).answer ?? '');

  const prior = db.get(
    'SELECT COUNT(*) as attempts, MAX(passed) as passed, MAX(score) as best FROM lab_submissions WHERE lab_id = ? AND student_id = ? AND draft = 0',
    [req.params.id, req.auth.id]
  );
  const attemptsUsed = prior ? prior.attempts : 0;
  if (prior && prior.passed) {
    return res.json({
      passed: true,
      alreadyPassed: true,
      score: prior.best ?? 100,
      feedback: 'You have already passed this lab. Your saved answer is kept below.',
      attempts_left: null
    });
  }
  const maxAttempts = Number(exercise.max_attempts || 0);
  if (maxAttempts > 0 && attemptsUsed >= maxAttempts) {
    return res.status(429).json({ error: `You have used all ${maxAttempts} attempts for this lab. Contact your instructor for a reset.` });
  }

  const outcome = await evaluate(exercise, answer);
  const attempt = attemptsUsed + 1;

  db.run(
    `INSERT INTO lab_submissions (lab_id, student_id, answer, draft, passed, score, feedback, attempt)
     VALUES (?, ?, ?, 0, ?, ?, ?, ?)`,
    [req.params.id, req.auth.id, answer, outcome.passed ? 1 : 0, outcome.score, outcome.feedback, attempt]
  );
  // Refresh the draft to the latest submitted answer so re-opening shows it.
  const draft = db.get(
    'SELECT id FROM lab_submissions WHERE lab_id = ? AND student_id = ? AND draft = 1 ORDER BY updated_at DESC LIMIT 1',
    [req.params.id, req.auth.id]
  );
  if (draft) {
    db.run('UPDATE lab_submissions SET answer = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [answer, draft.id]);
  }

  if (outcome.passed) {
    const course = db.get('SELECT title FROM courses WHERE id = ?', [exercise.course_id]);
    notify(
      db,
      req.auth.id,
      'Lab passed: ' + exercise.title,
      `Your lab answer was marked correct. ${course ? 'Keep going in ' + course.title + '.' : ''}`,
      '/core/dashboards/Student/index.html?tab=labs'
    );
  }

  res.json({
    passed: outcome.passed,
    score: outcome.score,
    feedback: outcome.feedback,
    attempt,
    attempts_left: maxAttempts > 0 ? Math.max(0, maxAttempts - attempt) : null,
    result_columns: outcome.resultColumns || null,
    result_rows: outcome.resultRows || null,
    output: outcome.output || null
  });
});

// My submissions / history
router.get('/:id/my-submissions', requireAuth, (req, res) => {
  const db = req.db;
  const rows = db.all(
    'SELECT id, answer, passed, score, feedback, attempt, created_at FROM lab_submissions WHERE lab_id = ? AND student_id = ? AND draft = 0 ORDER BY created_at DESC',
    [req.params.id, req.auth.id]
  );
  res.json(rows);
});

// All submissions (instructor/admin)
router.get('/:id/submissions', requireRole('super_admin', 'instructor', 'tutor'), (req, res) => {
  const db = req.db;
  const rows = db.all(
    `SELECT ls.*, u.first_name, u.last_name, u.email
     FROM lab_submissions ls JOIN users u ON ls.student_id = u.id
     WHERE ls.lab_id = ? AND ls.draft = 0
     ORDER BY ls.created_at DESC`,
    [req.params.id]
  );
  res.json(rows);
});

module.exports = router;
