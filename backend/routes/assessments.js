const express = require('express');
const router = express.Router();
const { getAuth, requireAuth, requireRole } = require('../middleware/auth');
const { notify } = require('../lib/notify');

function parseOptions(raw) {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return String(raw).split('|').map(s => s.trim()).filter(Boolean);
  }
}

function normalize(value) {
  return String(value ?? '').trim().toLowerCase();
}

// Get all assessments for a course
router.get('/course/:courseId', (req, res) => {
  const db = req.db;
  const auth = getAuth(req);
  const assessments = db.all(
    `SELECT a.*,
       (SELECT COUNT(*) FROM questions q WHERE q.assessment_id = a.id) as question_count,
       (SELECT COUNT(*) FROM submissions s WHERE s.assessment_id = a.id) as submission_count
     FROM assessments a WHERE a.course_id = ? ORDER BY CASE WHEN a.type = 'exam' THEN 1 ELSE 0 END, a.id ASC`,
    [req.params.courseId]
  );

  if (auth) {
    assessments.forEach(a => {
      const mine = db.get(
        `SELECT MAX(score) as best_score, COUNT(*) as attempts
         FROM submissions WHERE assessment_id = ? AND student_id = ?`,
        [a.id, auth.id]
      );
      a.best_score = mine ? mine.best_score : null;
      a.attempts = mine ? mine.attempts : 0;
    });
  }

  res.json(assessments);
});

// Get assessment for taking (answers hidden)
router.get('/:id/take', requireAuth, (req, res) => {
  const db = req.db;
  const assessment = db.get('SELECT * FROM assessments WHERE id = ?', [req.params.id]);
  if (!assessment) return res.status(404).json({ error: 'Assessment not found' });

  const enrollment = db.get(
    'SELECT * FROM enrollments WHERE user_id = ? AND course_id = ?',
    [req.auth.id, assessment.course_id]
  );
  if (!enrollment && req.auth.role !== 'super_admin') {
    return res.status(403).json({ error: 'Enroll in the course before taking this assessment.' });
  }

  const attempts = db.get(
    'SELECT COUNT(*) as count FROM submissions WHERE assessment_id = ? AND student_id = ?',
    [req.params.id, req.auth.id]
  ).count;
  const maxAttempts = Number(assessment.max_attempts || 3);
  if (attempts >= maxAttempts && req.auth.role !== 'super_admin') {
    return res.status(429).json({ error: `You have used all ${maxAttempts} attempts for this assessment.` });
  }

  const questions = db.all(
    'SELECT id, assessment_id, question_text, type, options, points FROM questions WHERE assessment_id = ? ORDER BY id',
    [req.params.id]
  ).map(q => ({ ...q, options: parseOptions(q.options) }));

  res.json({ ...assessment, questions, attempts, max_attempts: maxAttempts });
});

// Get assessment by ID with questions and answers (instructor/admin)
router.get('/:id', requireRole('super_admin', 'instructor', 'tutor'), (req, res) => {
  const db = req.db;
  const assessment = db.get('SELECT * FROM assessments WHERE id = ?', [req.params.id]);
  if (!assessment) return res.status(404).json({ error: 'Not found' });
  assessment.questions = db.all(
    'SELECT * FROM questions WHERE assessment_id = ? ORDER BY id',
    [req.params.id]
  ).map(q => ({ ...q, options: parseOptions(q.options) }));
  res.json(assessment);
});

// Create assessment (instructor/admin)
router.post('/', requireRole('super_admin', 'instructor', 'tutor'), (req, res) => {
  const { course_id, title, description, type, total_points, time_limit_minutes, pass_score, max_attempts, instructions } = req.body || {};
  if (!course_id || !title) return res.status(400).json({ error: 'course_id and title are required' });
  const db = req.db;
  const course = db.get('SELECT * FROM courses WHERE id = ?', [course_id]);
  if (!course) return res.status(404).json({ error: 'Course not found' });
  if (req.auth.role !== 'super_admin' && String(course.created_by) !== String(req.auth.id)) {
    return res.status(403).json({ error: 'You can only add assessments to your own courses.' });
  }
  const result = db.run(
    `INSERT INTO assessments
      (course_id, title, description, type, total_points, time_limit_minutes, pass_score, max_attempts, instructions)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      course_id, title, description || '', type || 'quiz', total_points || 100,
      time_limit_minutes || null, pass_score || 70, max_attempts || 3, instructions || null
    ]
  );
  res.status(201).json({ id: result.lastInsertRowid });
});

// Add a question to an assessment
router.post('/:id/questions', requireRole('super_admin', 'instructor', 'tutor'), (req, res) => {
  const db = req.db;
  const assessment = db.get('SELECT * FROM assessments WHERE id = ?', [req.params.id]);
  if (!assessment) return res.status(404).json({ error: 'Assessment not found' });
  const { question_text, type, options, correct_answer, points } = req.body || {};
  if (!question_text) return res.status(400).json({ error: 'question_text is required' });
  const result = db.run(
    'INSERT INTO questions (assessment_id, question_text, type, options, correct_answer, points) VALUES (?, ?, ?, ?, ?, ?)',
    [
      req.params.id,
      question_text,
      type || 'multiple_choice',
      Array.isArray(options) ? JSON.stringify(options) : (options || null),
      correct_answer || null,
      points || 1
    ]
  );
  res.status(201).json({ id: result.lastInsertRowid });
});

// Submit assessment (auto-graded)
router.post('/:id/submit', requireAuth, (req, res) => {
  const db = req.db;
  const assessment = db.get('SELECT * FROM assessments WHERE id = ?', [req.params.id]);
  if (!assessment) return res.status(404).json({ error: 'Assessment not found' });

  const enrollment = db.get(
    'SELECT * FROM enrollments WHERE user_id = ? AND course_id = ?',
    [req.auth.id, assessment.course_id]
  );
  if (!enrollment && req.auth.role !== 'super_admin') {
    return res.status(403).json({ error: 'Enroll in the course before submitting this assessment.' });
  }

  const attempts = db.get(
    'SELECT COUNT(*) as count FROM submissions WHERE assessment_id = ? AND student_id = ?',
    [req.params.id, req.auth.id]
  ).count;
  const maxAttempts = Number(assessment.max_attempts || 3);
  if (attempts >= maxAttempts && req.auth.role !== 'super_admin') {
    return res.status(429).json({ error: `You have used all ${maxAttempts} attempts for this assessment.` });
  }

  const questions = db.all('SELECT * FROM questions WHERE assessment_id = ?', [req.params.id]);
  const rawAnswers = req.body.answers;
  const answerMap = {};
  if (Array.isArray(rawAnswers)) {
    rawAnswers.forEach(a => { answerMap[a.question_id ?? a.id] = a.answer ?? a.value; });
  } else if (rawAnswers && typeof rawAnswers === 'object') {
    Object.assign(answerMap, rawAnswers);
  }

  let earned = 0;
  let possible = 0;
  const gradedAnswers = questions.map(q => {
    const points = Number(q.points || 1);
    possible += points;
    const given = answerMap[q.id] ?? answerMap[String(q.id)];
    const isCorrect = normalize(given) !== '' && normalize(given) === normalize(q.correct_answer);
    if (isCorrect) earned += points;
    return { question_id: q.id, answer: given ?? null, correct: isCorrect };
  });

  const score = possible > 0 ? Math.round((earned / possible) * 10000) / 100 : 0;
  const passed = score >= Number(assessment.pass_score || 70);

  const result = db.run(
    `INSERT INTO submissions (assessment_id, student_id, answers, score, status, attempt, graded_at)
     VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
    [
      req.params.id,
      req.auth.id,
      JSON.stringify(gradedAnswers),
      score,
      passed ? 'passed' : 'graded',
      attempts + 1
    ]
  );

  notify(
    db,
    req.auth.id,
    passed ? `Assessment passed: ${assessment.title}` : `Assessment result: ${assessment.title}`,
    `You scored ${score}%. ${passed ? 'Great work - keep going.' : `A pass requires ${assessment.pass_score || 70}%. Review the material and try again.`}`,
    '/core/dashboards/Student/index.html?tab=assessments'
  );

  res.json({
    submissionId: result.lastInsertRowid,
    score,
    passed,
    earned,
    possible,
    attempt: attempts + 1,
    attempts_left: Math.max(0, maxAttempts - (attempts + 1)),
    pass_score: Number(assessment.pass_score || 70)
  });
});

// Get my latest result
router.get('/:id/result', requireAuth, (req, res) => {
  const db = req.db;
  const submission = db.get(
    `SELECT * FROM submissions WHERE assessment_id = ? AND student_id = ?
     ORDER BY submitted_at DESC LIMIT 1`,
    [req.params.id, req.auth.id]
  );
  if (!submission) return res.status(404).json({ error: 'No submission found' });
  try { submission.answers = JSON.parse(submission.answers || '[]'); } catch { /* keep raw */ }
  const assessment = db.get('SELECT * FROM assessments WHERE id = ?', [req.params.id]);
  submission.pass_score = assessment ? assessment.pass_score : 70;
  submission.passed = Number(submission.score) >= Number(submission.pass_score || 70);
  res.json(submission);
});

// Get submissions for assessment (instructor/admin)
router.get('/:id/submissions', requireRole('super_admin', 'instructor', 'tutor'), (req, res) => {
  const db = req.db;
  const submissions = db.all(
    `SELECT s.*, u.first_name, u.last_name, u.email
     FROM submissions s JOIN users u ON s.student_id = u.id
     WHERE s.assessment_id = ? ORDER BY s.submitted_at DESC`,
    [req.params.id]
  );
  res.json(submissions);
});

// Manually grade a submission (instructor/admin)
router.put('/submissions/:id/grade', requireRole('super_admin', 'instructor', 'tutor'), (req, res) => {
  const db = req.db;
  const { score, feedback } = req.body || {};
  const submission = db.get('SELECT * FROM submissions WHERE id = ?', [req.params.id]);
  if (!submission) return res.status(404).json({ error: 'Submission not found' });
  const nextScore = score === undefined ? submission.score : Math.max(0, Math.min(100, Number(score)));
  db.run(
    'UPDATE submissions SET score = ?, graded_at = CURRENT_TIMESTAMP, graded_by = ?, status = ? WHERE id = ?',
    [nextScore, req.auth.id, Number(nextScore) >= 70 ? 'passed' : 'graded', req.params.id]
  );
  notify(db, submission.student_id, 'Assessment graded', `Your submission was graded: ${nextScore}%.`, '/core/dashboards/Student/index.html?tab=assessments');
  res.json({ message: 'Submission graded', score: nextScore, feedback: feedback || null });
});

module.exports = router;
