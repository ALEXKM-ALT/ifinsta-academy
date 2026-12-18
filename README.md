# IFINSTA Academy

> **Learn. Build. Grow.**

A skills-first learning platform: structured courses and programs, evidence-based progress,
auto-graded assessments, live classes, tutor support, team reporting — and certificates that
anyone can verify publicly by credential ID.

## Quick start

```bash
npm install
npm run seed     # creates backend/ifinsta.db with demo accounts + courses
npm start        # http://localhost:4000
```

On Windows PowerShell, if `npm.ps1` is blocked, use `cmd /c "npm start"`.

### Demo accounts (seeded)

| Role         | Email               | Password      |
|--------------|---------------------|---------------|
| Super Admin  | admin@ifinsta.com   | password123   |
| Instructor   | john@ifinsta.com    | password123   |
| Tutor        | jane@ifinsta.com    | password123   |
| Student      | student@ifinsta.com | password123   |
| Organization | corp@ifinsta.com    | password123   |
| Parent       | parent@ifinsta.com  | password123   |

## Verify end-to-end

```bash
npm run test:e2e
```

This seeds a throwaway database, boots the real server on port 4317, and runs 92 checks:
every public page and dashboard, register/login, free enrolment, lesson completion to 100%,
certificate claim + public verification, digital badge awards + verification, paid enrolment → pay → unlock, quiz auto-grading,
reviews, notifications, instructor course/assessment/live-class creation, tutor/org/parent
dashboards, support contact + tickets, admin analytics, password reset, and authz guards.

## How the product works (learner journey)

1. **Discover** — Home, Programs (schools → departments → programs), and a filterable course
   catalogue (category, level, price, search, sort) with ratings and learner counts.
2. **Enrol** — free courses unlock instantly; paid courses create a pending payment that must
   be completed (demo checkout) before lessons open.
3. **Learn** — lesson workspace with modules, resources, previews, bit-by-bit study notes
   under every lesson (with highlighted exam-focus points), per-lesson practice questions
   with instant explanations, and evidence-based progress
   (progress = completed lessons / total lessons).
4. **Prove** — auto-graded module quizzes, a final exam, and a Final Exam Revision module
   of bit-by-bit notes (70% pass, up to 3 attempts, best score counts) with instant
   feedback and notifications at every step.
5. **Lab** — IFINSTA Lab guided data questions in Data Science with Python: dataset preview, editable SQL/Python/answer
   editor with auto-saving drafts, instant auto-marking (correct = passed), attempt history,
   and sequential unlock (pass one lab to open the next). Python labs run in a sandbox with
   the dataset as a CSV file.
6. **Earn** — claim a certificate with a unique credential ID (`IFINSTA-2026-XXXX`) and a
   public verification page anyone can open — no screenshots needed. Certificates also award
   digital badges (Course Graduate, First Certificate); publishing a course awards Course
   Creator, and publishing an AI/Data course awards AI Course Creator. Every badge has its
   own public verification page at `/badge/?id=IFINSTA-BADGE-…`.

## Roles & dashboards

- **Student** — overview, my courses, lesson workspace (bit-by-bit notes + practice questions per lesson), assessments (module quizzes + final exam), IFINSTA Lab in Data Science (guided data questions with datasets, editable SQL/Python, auto-saved drafts, instant marking), certificates with print/view, digital badges with public verification links, notifications.
- **Instructor** — stats, create courses, create assessments + questions, grade submissions, schedule live classes, student progress.
- **Tutor** — assigned learners sorted by risk, live sessions to join.
- **Organization** — team members, certificates, enrolments, spend.
- **Parent/Guardian** — linked learners' progress and certificates.
- **Super Admin** — users, courses, enrollments, payments, certificates (revoke), support tickets, contact messages, activity feed, analytics.

## Tech

- **Backend:** Express + `sql.js` (SQLite in-process), JWT auth, bcrypt, rate limiting, security headers.
- **Frontend:** static HTML/CSS/JS served by the same Express process — no build step.
- **DB:** `backend/ifinsta.db`; override with `DB_PATH`. Schema auto-migrates on boot
  (`backend/lib/migrate.js`) so existing databases upgrade in place. Backups are saved as
  `backend/ifinsta.db.backup-*` by hand before reseeding.

## Configuration (`.env`)

- `PORT` (default 4000)
- `JWT_SECRET`
- `CORS_ORIGIN` (comma-separated allowed origins)
- `DB_PATH` (optional; used by tests)

## Structure

- `backend/` — server, schema, seed, routes (auth, courses, enrollments, learning,
  assessments, certificates, badges, practice, payments, liveClasses, support, analytics, admin, academic,
  users, dashboard, notifications)
- `public website/` — Home, Courses (+ course detail), Programs, About, Pricing, Contact,
  Help Center, Instructors, Tutors, Verify, Badge verification, Registration, Login, Reset password
- `core/dashboards/` — Student, Instructor, Tutor, Organization, Parent-Guardian, Super Admin
- `scripts/e2e.js` — end-to-end test suite

## Notes

- Payments use a simulated checkout (`POST /api/payments/:id/pay`) so the full
  enrol → pay → unlock → certificate journey works without a real gateway; swap
  `completePayment` in `backend/routes/payments.js` for a real provider webhook.
- Password-reset emails are simulated: in non-production the API returns a `reset_url`
  that the login page follows directly.
- Certificates are IFINSTA Academy credentials of completion, publicly verifiable by ID.
