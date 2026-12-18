#!/usr/bin/env node
/*
 * IFINSTA Academy end-to-end test.
 * Seeds a throwaway database, boots the real server on a test port,
 * exercises the full learner journey over HTTP, then shuts down.
 * Usage: node scripts/e2e.js   (or: npm run test:e2e)
 */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = path.join(__dirname, '..');
const PORT = 4317;
const BASE = `http://localhost:${PORT}`;
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ifinsta-e2e-'));
const dbPath = path.join(tmpDir, 'test.db');

let passed = 0;
let failed = 0;
const failures = [];

function check(name, condition, detail = '') {
  if (condition) {
    passed++;
    console.log(`PASS ${name}${detail ? ' - ' + detail : ''}`);
  } else {
    failed++;
    failures.push(name + (detail ? ': ' + detail : ''));
    console.log(`FAIL ${name}${detail ? ' - ' + detail : ''}`);
  }
}

async function req(p, { method = 'GET', token, body } = {}) {
  const res = await fetch(BASE + p, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: 'Bearer ' + token } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    const err = new Error(`${method} ${p} -> ${res.status}: ${text.slice(0, 220)}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

function run(cmd, args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: root, env: { ...process.env, ...env }, stdio: 'inherit' });
    child.on('error', reject);
    child.on('exit', code => (code === 0 ? resolve() : reject(new Error(`${cmd} exited ${code}`))));
  });
}

async function waitForServer(child, timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (child.exitCode !== null) throw new Error('Server exited early with code ' + child.exitCode);
    try {
      const res = await fetch(BASE + '/api/health');
      if (res.ok) return;
    } catch { /* not up yet */ }
    await new Promise(r => setTimeout(r, 400));
  }
  throw new Error('Server did not start in time');
}

async function main() {
  console.log('Seeding throwaway database:', dbPath);
  await run(process.execPath, ['backend/seed.js'], { DB_PATH: dbPath });

  const server = spawn(process.execPath, ['backend/server.js'], {
    cwd: root,
    env: {
      ...process.env,
      PORT: String(PORT),
      DB_PATH: dbPath,
      CORS_ORIGIN: BASE,
      NODE_ENV: 'test'
    },
    stdio: 'inherit'
  });

  try {
    await waitForServer(server);

    // --- Health & every public surface -------------------------------------
    const health = await req('/api/health');
    check('health endpoint', health.status === 'ok', `v${health.version}`);

    const pages = [
      '/', '/Courses/', '/Programs/', '/About/', '/Pricing/', '/Contact/',
      '/Help Center/', '/Instructors/', '/Tutors/', '/verify/', '/badge/', '/login',
      '/register', '/reset-password?token=x',
      '/core/dashboards/Student/index.html',
      '/core/dashboards/Instructor/index.html',
      '/core/dashboards/Tutor/index.html',
      '/core/dashboards/Organization/index.html',
      '/core/dashboards/Parent-Guardian/index.html',
      '/core/dashboards/Super%20Admin/index.html',
      '/Courses/course.html?id=1'
    ];
    for (const page of pages) {
      const res = await fetch(BASE + page);
      check(`page ${page}`, res.status === 200, `status ${res.status}`);
    }

    // --- Catalogue ----------------------------------------------------------
    const courses = await req('/api/courses?limit=100');
    check('course catalogue', courses.total >= 8, `${courses.total} courses`);
    const web = courses.courses.find(c => c.title.includes('Web Development'));
    const python = courses.courses.find(c => c.title.includes('Python Programming'));
    const data = courses.courses.find(c => c.title.includes('Data Science with Python'));
    check('free + paid courses present', !!web && !!python && !!data);

    const detail = await req('/api/courses/' + web.id);
    check('course detail curriculum', (detail.modules || []).length > 0);
    check('course detail instructor', !!detail.instructor, detail.instructor ? `${detail.instructor.first_name} ${detail.instructor.last_name}` : '');
    check('course outcomes listed', Array.isArray(detail.outcomes) && detail.outcomes.length > 0);

    const stats = await req('/api/courses/stats');
    check('public stats', stats.courses >= 8 && stats.learners >= 1, `${stats.courses} courses, ${stats.learners} learners`);
    const recentReviews = await req('/api/courses/reviews/recent?limit=3');
    check('recent reviews feed', Array.isArray(recentReviews));

    const programs = await req('/api/academic/programs');
    check('programs endpoint', programs.length >= 3, `${programs.length} programs`);
    const schools = await req('/api/academic/schools');
    check('schools nested structure', schools.length >= 2 && schools[0].departments !== undefined);

    const instructors = await req('/api/users/instructors');
    check('instructor directory', instructors.length >= 2, `${instructors.length} people`);
    check('instructor directory includes role', instructors.every(i => i.role));

    // --- Auth: register a fresh learner ------------------------------------
    const email = `e2e${Date.now()}@ifinsta.test`;
    const reg = await req('/api/auth/register', {
      method: 'POST',
      body: { email, password: 'Password123!', first_name: 'E2E', last_name: 'Learner', role: 'student' }
    });
    check('register learner', !!reg.token && reg.user.role === 'student');
    const token = reg.token;

    // --- Free enrolment -> lessons -> 100% -> certificate -> verify --------
    const freeEnroll = await req('/api/enrollments', { method: 'POST', token, body: { course_id: web.id } });
    check('free enrolment instant', freeEnroll.id && !freeEnroll.payment_required);

    const freeLearn = await req('/api/learning/enrollment/' + freeEnroll.id, { token });
    check('free course lessons load', freeLearn.total_lessons > 0, `${freeLearn.total_lessons} lessons`);
    const firstLesson = freeLearn.modules[0].lessons[0];
    check('bit-by-bit lesson notes present', String(firstLesson.transcript || '').includes('BIT 1'), firstLesson.title);
    const practice = await req('/api/practice/lessons/' + firstLesson.id, { token });
    check('practice questions hide answers', practice.questions.length >= 2 && practice.questions.every(q => q.correct_answer === undefined), `${practice.questions.length} questions`);
    const firstPractice = practice.questions[0];
    const wrongAttempt = await req('/api/practice/questions/' + firstPractice.id + '/attempt', {
      method: 'POST', token, body: { answer: (firstPractice.options && firstPractice.options[0]) || 'x' }
    });
    check('practice attempt gives explanation', typeof wrongAttempt.correct === 'boolean' && !!wrongAttempt.correct_answer && !!wrongAttempt.explanation);
    const rightAttempt = await req('/api/practice/questions/' + firstPractice.id + '/attempt', {
      method: 'POST', token, body: { answer: wrongAttempt.correct_answer }
    });
    check('practice correct answer marked correct', rightAttempt.correct === true);
    const webAssessments = await req('/api/assessments/course/' + web.id, { token });
    const finalExam = webAssessments.find(a => a.type === 'exam');
    check('final exam exists with 10 questions', !!finalExam && Number(finalExam.question_count) === 10, finalExam ? finalExam.title : 'missing');
    const finalTake = await req('/api/assessments/' + finalExam.id + '/take', { token });
    check('final exam takeable, answers hidden', finalTake.questions.length === 10 && finalTake.questions.every(q => q.correct_answer === undefined));
    let summary = null;
    for (const mod of freeLearn.modules) {
      for (const lesson of mod.lessons) {
        summary = await req(`/api/learning/lessons/${lesson.id}/progress`, {
          method: 'POST', token, body: { enrollment_id: freeEnroll.id, completed: true }
        });
      }
    }
    check('progress reaches 100%', summary && summary.progress === 100, `progress ${summary && summary.progress}`);

    const cert = await req('/api/certificates/claim', { method: 'POST', token, body: { course_id: web.id } });
    check('certificate issued with credential ID', /^IFINSTA-\d{4}-/.test(cert.credential_id || ''), cert.credential_id);
    const verify = await req('/api/certificates/verify/' + encodeURIComponent(cert.credential_id));
    check('public credential verification', verify.valid === true && verify.course_title.includes('Web'));
    const myBadges = await req('/api/badges/me', { token });
    check('badges awarded with certificate', myBadges.length >= 2 && myBadges.some(b => b.badge_slug === 'course-graduate') && myBadges.some(b => b.badge_slug === 'first-certificate'), `${myBadges.length} badges`);
    check('certificate verification includes badges', Array.isArray(verify.badges) && verify.badges.some(b => b.badge_slug === 'course-graduate'));
    const graduateBadge = myBadges.find(b => b.badge_slug === 'course-graduate');
    const badgeVerify = await req('/api/badges/verify/' + encodeURIComponent(graduateBadge.badge_credential_id));
    check('public badge verification', badgeVerify.valid === true && badgeVerify.badge_name === 'Course Graduate', graduateBadge.badge_credential_id);

    // --- Paid enrolment: locked -> pay -> unlocked -------------------------
    const paidEnroll = await req('/api/enrollments', { method: 'POST', token, body: { course_id: python.id } });
    check('paid enrolment creates pending payment', paidEnroll.payment_required === true && !!paidEnroll.payment_id);

    let lockedStatus = null;
    try { await req('/api/learning/enrollment/' + paidEnroll.id, { token }); }
    catch (e) { lockedStatus = e.status; }
    check('paid course locked before payment (402)', lockedStatus === 402);

    const paid = await req(`/api/payments/${paidEnroll.payment_id}/pay`, { method: 'POST', token });
    check('demo payment completes', paid.status === 'completed');
    const paidLearn = await req('/api/learning/enrollment/' + paidEnroll.id, { token });
    check('paid course unlocked after payment', paidLearn.total_lessons > 0);

    // --- Assessments: take (answers hidden) -> submit -> result ------------
    const assessments = await req('/api/assessments/course/' + web.id, { token });
    check('course assessments listed', assessments.length >= 1);
    const take = await req(`/api/assessments/${assessments[0].id}/take`, { token });
    check('take hides correct answers', take.questions.every(q => q.correct_answer === undefined), `${take.questions.length} questions`);
    const answers = {};
    take.questions.forEach(q => { answers[q.id] = q.type === 'short_answer' ? 'Document Object Model' : (q.options || [])[0]; });
    const submit = await req(`/api/assessments/${assessments[0].id}/submit`, { method: 'POST', token, body: { answers } });
    check('quiz auto-graded', typeof submit.score === 'number', `score ${submit.score}% passed=${submit.passed}`);
    const result = await req(`/api/assessments/${assessments[0].id}/result`, { token });
    check('latest result retrievable', result.score === submit.score);

    // --- Reviews, notifications --------------------------------------------
    const review = await req(`/api/courses/${web.id}/reviews`, { method: 'POST', token, body: { rating: 5, comment: 'E2E review' } });
    check('learner review posted', !!review.id);
    const notifs = await req('/api/notifications', { token });
    check('notifications delivered', notifs.length >= 2, `${notifs.length} notifications`);
    const unread = await req('/api/notifications/unread-count', { token });
    check('unread count endpoint', typeof unread.count === 'number' && unread.count >= 1);

    // --- Student dashboard aggregates --------------------------------------
    const sdash = await req('/api/dashboard/student', { token });
    check('student dashboard stats', sdash.stats.enrolled >= 2 && sdash.stats.certificates >= 1, `${sdash.stats.enrolled} enrolled`);
    check('student dashboard assessments', sdash.assessments.length >= 1);

    // --- IFINSTA Lab: dataset, draft save, auto-check SQL + Python -----------
    const dataEnroll = await req('/api/enrollments', { method: 'POST', token, body: { course_id: data.id } });
    check('data science enrolment (paid)', dataEnroll.payment_required === true);
    await req(`/api/payments/${dataEnroll.payment_id}/pay`, { method: 'POST', token });

    const labs = await req('/api/labs/course/' + data.id, { token });
    check('lab exercises listed with dataset', labs.length >= 4 && labs[0].dataset_preview.headers.includes('order_id'), `${labs.length} labs`);
    const sqlLab = labs.find(l => l.type === 'sql');
    const pythonLab = labs.find(l => l.type === 'python');
    check('lab has SQL + Python exercises', !!sqlLab && !!pythonLab);

    const labDetail = await req('/api/labs/' + sqlLab.id, { token });
    check('lab detail hides expected answer', labDetail.expected_sql === undefined);

    await req('/api/labs/' + sqlLab.id + '/draft', { method: 'PUT', token, body: { answer: 'SELECT 1' } });
    const afterDraft = await req('/api/labs/' + sqlLab.id, { token });
    check('lab draft auto-saves', afterDraft.saved_answer === 'SELECT 1');

    const wrong = await req('/api/labs/' + sqlLab.id + '/submit', {
      method: 'POST', token,
      body: { answer: 'SELECT order_id FROM orders WHERE 0' }
    });
    check('lab wrong answer marked incorrect', wrong.passed === false && wrong.score < 100, `score ${wrong.score}`);

    const right = await req('/api/labs/' + sqlLab.id + '/submit', {
      method: 'POST', token,
      body: { answer: 'SELECT order_id, customer, quantity * unit_price AS total FROM orders WHERE quantity * unit_price > 1000 ORDER BY total DESC' }
    });
    check('lab correct SQL marked correct', right.passed === true && right.score === 100, right.feedback);

    const history = await req('/api/labs/' + sqlLab.id + '/my-submissions', { token });
    check('lab attempt history saved', history.length >= 2 && history.some(h => h.passed), `${history.length} attempts`);

    const pythonSolution = [
      'import csv',
      'from collections import defaultdict',
      'totals = defaultdict(float)',
      "with open('orders.csv') as f:",
      '    for row in csv.DictReader(f):',
      "        totals[row['region']] += int(row['quantity']) * float(row['unit_price'])",
      'for region, revenue in sorted(totals.items(), key=lambda kv: kv[1], reverse=True):',
      "    print(f'{region}: {revenue:.2f}')"
    ].join('\n');
    const pythonResult = await req('/api/labs/' + pythonLab.id + '/submit', {
      method: 'POST', token, body: { answer: pythonSolution }
    });
    check('lab Python code runs and passes', pythonResult.passed === true, (pythonResult.feedback || '').slice(0, 120));

    // --- Password reset round-trip -----------------------------------------
    const forgot = await req('/api/auth/forgot-password', { method: 'POST', body: { email } });
    check('forgot password issues token (non-prod)', !!forgot.reset_token);
    await req('/api/auth/reset-password', { method: 'POST', body: { token: forgot.reset_token, password: 'NewPassword456!' } });
    const relogin = await req('/api/auth/login', { method: 'POST', body: { email, password: 'NewPassword456!' } });
    check('login with reset password', !!relogin.token);

    // --- Instructor journey --------------------------------------------------
    const instructor = await req('/api/auth/login', { method: 'POST', body: { email: 'john@ifinsta.com', password: 'password123' } });
    const idash = await req('/api/dashboard/instructor', { token: instructor.token });
    check('instructor dashboard', idash.stats.courses >= 1 && idash.students.length >= 1, `${idash.stats.courses} courses`);
    const created = await req('/api/courses', {
      method: 'POST', token: instructor.token,
      body: { title: 'E2E Course ' + Date.now(), description: 'Created by e2e', level: 'beginner', category: 'Technology', price: 0 }
    });
    check('instructor creates course', !!created.id);
    const instructorBadges = await req('/api/badges/me', { token: instructor.token });
    check('course creator badge awarded', instructorBadges.some(b => b.badge_slug === 'course-creator' && String(b.course_id) === String(created.id)), `${instructorBadges.length} badges`);
    const live = await req('/api/live-classes', {
      method: 'POST', token: instructor.token,
      body: { course_id: created.id, title: 'E2E office hours', scheduled_at: new Date(Date.now() + 86400000).toISOString(), duration_minutes: 45, meeting_url: 'https://meet.example.com/e2e' }
    });
    check('instructor schedules live class', !!live.id);
    const quiz = await req('/api/assessments', {
      method: 'POST', token: instructor.token,
      body: { course_id: created.id, title: 'E2E Quiz', pass_score: 70, max_attempts: 3 }
    });
    check('instructor creates assessment', !!quiz.id);
    const question = await req(`/api/assessments/${quiz.id}/questions`, {
      method: 'POST', token: instructor.token,
      body: { question_text: 'E2E?', type: 'true_false', options: ['True', 'False'], correct_answer: 'True', points: 100 }
    });
    check('instructor adds question', !!question.id);
    const iAnalytics = await req('/api/analytics/instructor', { token: instructor.token });
    check('instructor analytics', typeof iAnalytics.stats.students === 'number');

    // --- Tutor / Organization / Parent dashboards ---------------------------
    const tutor = await req('/api/auth/login', { method: 'POST', body: { email: 'jane@ifinsta.com', password: 'password123' } });
    const tdash = await req('/api/dashboard/tutor', { token: tutor.token });
    check('tutor dashboard', tdash.students.length >= 1, `${tdash.students.length} learners`);

    const org = await req('/api/auth/login', { method: 'POST', body: { email: 'corp@ifinsta.com', password: 'password123' } });
    const odash = await req('/api/dashboard/organization', { token: org.token });
    check('organization dashboard', odash.stats.members >= 1 && odash.organization.name.includes('Acme'), `${odash.stats.members} members`);

    const parent = await req('/api/auth/login', { method: 'POST', body: { email: 'parent@ifinsta.com', password: 'password123' } });
    const pdash = await req('/api/dashboard/parent', { token: parent.token });
    check('parent dashboard', pdash.children.length >= 1, `${pdash.children.length} learners`);

    // --- Support: public contact + tracked ticket ---------------------------
    const contact = await req('/api/support/contact', { method: 'POST', body: { name: 'E2E', email: 'e2e@example.com', subject: 'Hi', message: 'E2E contact message' } });
    check('public contact form', !!contact.id);
    const ticket = await req('/api/support', { method: 'POST', token, body: { subject: 'E2E ticket', description: 'help please', priority: 'low' } });
    check('support ticket created', !!ticket.id);

    // --- Live classes visibility --------------------------------------------
    const liveList = await req('/api/live-classes?course_id=' + web.id);
    check('live classes listed', Array.isArray(liveList));
    const upcoming = await req('/api/live-classes/upcoming', { token });
    check('upcoming classes for learner', Array.isArray(upcoming));

    // --- Admin ---------------------------------------------------------------
    const admin = await req('/api/auth/login', { method: 'POST', body: { email: 'admin@ifinsta.com', password: 'password123' } });
    const adash = await req('/api/admin/dashboard', { token: admin.token });
    check('admin dashboard stats', adash.users >= 10 && adash.courses >= 9, `${adash.users} users`);
    const activity = await req('/api/admin/activity', { token: admin.token });
    check('admin activity feed', activity.length >= 5, `${activity.length} events`);
    const allCerts = await req('/api/certificates', { token: admin.token });
    check('admin certificates list', allCerts.length >= 2, `${allCerts.length} certificates`);
    const overview = await req('/api/analytics/overview', { token: admin.token });
    check('admin analytics overview', overview.total_users >= 10 && typeof overview.completion_rate === 'number');
    const trends = await req('/api/analytics/trends', { token: admin.token });
    check('admin analytics trends', Array.isArray(trends.enrollments) && Array.isArray(trends.revenue));

    // --- Authz edge: student cannot hit admin -------------------------------
    let forbidden = null;
    try { await req('/api/admin/dashboard', { token }); } catch (e) { forbidden = e.status; }
    check('student blocked from admin (403)', forbidden === 403);
  } finally {
    server.kill('SIGTERM');
    await new Promise(r => setTimeout(r, 600));
    if (server.exitCode === null) server.kill('SIGKILL');
  }

  console.log(`\nRESULT passed=${passed} failed=${failed}`);
  if (failed) {
    console.log('FAILURES:\n' + failures.join('\n'));
    process.exitCode = 1;
  }
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* best effort */ }
}

main().catch(err => {
  console.error('E2E crashed:', err.message);
  process.exit(1);
});
