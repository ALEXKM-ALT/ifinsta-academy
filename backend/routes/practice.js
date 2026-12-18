const express = require('express');
const router = express.Router();
const { requireAuth, requireRole } = require('../middleware/auth');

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
  return String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function getLessonWithCourse(db, lessonId) {
  return db.get(
    `SELECT l.*, m.course_id, m.title as module_title, c.title as course_title, c.created_by as course_owner_id
     FROM lessons l
     JOIN modules m ON m.id = l.module_id
     JOIN courses c ON c.id = m.course_id
     WHERE l.id = ?`,
    [lessonId]
  );
}

function canAccessLesson(db, auth, lesson) {
  if (!auth || !lesson) return false;
  if (auth.role === 'super_admin') return true;
  if (String(lesson.course_owner_id) === String(auth.id)) return true;
  const enrollment = db.get(
    `SELECT id, payment_status FROM enrollments WHERE user_id = ? AND course_id = ?`,
    [auth.id, lesson.course_id]
  );
  return !!enrollment && enrollment.payment_status !== 'pending';
}

function practiceSummary(db, auth, lessonId, questions) {
  if (!questions.length) return { correct_count: 0, attempted_count: 0, total: 0 };
  const attempts = db.all(
    `SELECT q.id as question_id, pa.correct, pa.created_at
     FROM practice_attempts pa
     JOIN practice_questions q ON q.id = pa.question_id
     WHERE q.lesson_id = ? AND pa.student_id = ?
     ORDER BY pa.id ASC`,
    [lessonId, auth.id]
  );
  const latestByQuestion = {};
  attempts.forEach(a => { latestByQuestion[a.question_id] = a; });
  const attempted = questions.filter(q => latestByQuestion[q.id]);
  const correct = attempted.filter(q => Number(latestByQuestion[q.id].correct) === 1);
  return {
    correct_count: correct.length,
    attempted_count: attempted.length,
    total: questions.length,
    latest: Object.fromEntries(attempted.map(q => [q.id, Number(latestByQuestion[q.id].correct) === 1]))
  };
}

// Practice questions for one lesson (correct answers hidden until attempted)
router.get('/lessons/:lessonId', requireAuth, (req, res) => {
  const db = req.db;
  const lesson = getLessonWithCourse(db, req.params.lessonId);
  if (!lesson) return res.status(404).json({ error: 'Lesson not found' });
  if (!canAccessLesson(db, req.auth, lesson)) {
    return res.status(403).json({ error: 'Enroll in this course to practice this lesson.' });
  }

  const rawQuestions = db.all(
    'SELECT id, lesson_id, prompt, type, options, sort_order FROM practice_questions WHERE lesson_id = ? ORDER BY sort_order, id',
    [lessonIdParam(req)]
  );
  const summary = practiceSummary(db, req.auth, lesson.id, rawQuestions);
  const questions = rawQuestions.map(q => ({
    ...q,
    options: parseOptions(q.options),
    last_correct: summary.latest[q.id] !== undefined ? summary.latest[q.id] : null
  }));

  res.json({
    lesson_id: lesson.id,
    lesson_title: lesson.title,
    course_id: lesson.course_id,
    course_title: lesson.course_title,
    questions,
    correct_count: summary.correct_count,
    attempted_count: summary.attempted_count,
    total: summary.total
  });
});

function lessonIdParam(req) {
  return req.params.lessonId;
}

// Answer one practice question (instant feedback with explanation)
router.post('/questions/:questionId/attempt', requireAuth, (req, res) => {
  const db = req.db;
  const question = db.get('SELECT * FROM practice_questions WHERE id = ?', [req.params.questionId]);
  if (!question) return res.status(404).json({ error: 'Practice question not found' });

  const lesson = getLessonWithCourse(db, question.lesson_id);
  if (!lesson || !canAccessLesson(db, req.auth, lesson)) {
    return res.status(403).json({ error: 'Enroll in this course to practice this lesson.' });
  }

  const answer = String((req.body || {}).answer ?? '');
  const correct = answer.trim() !== '' && normalize(answer) === normalize(question.correct_answer);

  db.run(
    'INSERT INTO practice_attempts (question_id, student_id, answer, correct) VALUES (?, ?, ?, ?)',
    [question.id, req.auth.id, answer, correct ? 1 : 0]
  );

  const siblingIds = db.all('SELECT id FROM practice_questions WHERE lesson_id = ?', [lesson.id]);
  const summary = practiceSummary(db, req.auth, lesson.id, siblingIds);

  res.json({
    correct,
    explanation: question.explanation || null,
    correct_answer: question.correct_answer,
    correct_count: summary.correct_count,
    attempted_count: summary.attempted_count,
    total: summary.total
  });
});

// Create a practice question (instructor/tutor/admin, own courses)
router.post('/questions', requireRole('super_admin', 'instructor', 'tutor'), (req, res) => {
  const db = req.db;
  const b = req.body || {};
  if (!b.lesson_id || !b.prompt || !b.correct_answer) {
    return res.status(400).json({ error: 'lesson_id, prompt and correct_answer are required.' });
  }
  const lesson = getLessonWithCourse(db, b.lesson_id);
  if (!lesson) return res.status(404).json({ error: 'Lesson not found' });
  if (req.auth.role !== 'super_admin' && String(lesson.course_owner_id) !== String(req.auth.id)) {
    return res.status(403).json({ error: 'You can only add practice questions to your own courses.' });
  }
  const type = ['multiple_choice', 'true_false', 'short_answer'].includes(b.type) ? b.type : 'multiple_choice';
  const result = db.run(
    `INSERT INTO practice_questions (lesson_id, prompt, type, options, correct_answer, explanation, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      b.lesson_id,
      String(b.prompt).trim(),
      type,
      Array.isArray(b.options) ? JSON.stringify(b.options) : (b.options || null),
      String(b.correct_answer),
      b.explanation || null,
      Number(b.sort_order || 0)
    ]
  );
  res.status(201).json({ id: result.lastInsertRowid });
});

// Delete a practice question (owner/admin)
router.delete('/questions/:id', requireRole('super_admin', 'instructor', 'tutor'), (req, res) => {
  const db = req.db;
  const question = db.get('SELECT * FROM practice_questions WHERE id = ?', [req.params.id]);
  if (!question) return res.status(404).json({ error: 'Practice question not found' });
  const lesson = getLessonWithCourse(db, question.lesson_id);
  if (req.auth.role !== 'super_admin' && (!lesson || String(lesson.course_owner_id) !== String(req.auth.id))) {
    return res.status(403).json({ error: 'Not authorized' });
  }
  db.run('DELETE FROM practice_attempts WHERE question_id = ?', [req.params.id]);
  db.run('DELETE FROM practice_questions WHERE id = ?', [req.params.id]);
  res.json({ message: 'Practice question deleted' });
});

module.exports = router;
