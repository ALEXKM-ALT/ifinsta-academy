# IFinsta Academy - Role-by-Role Dashboard & Portal Architecture (v1.0)

**Status:** Planning artifact (target UX/portal map)  
**Date:** 2026-12-18  
**Implementation rule:** One frontend app with role-based layouts/guards (React target) or role-based static/dashboard pages (current MVP). No separate frontend per role until justified.

---

## 1. Platform Admin Dashboard (`/admin-console`)

**Users:** IFinsta Super Admins, Academic Reviewers, Finance Admins, Support Staff.

**Navigation:**
`Overview` • `Users & Roles` • `Publisher Approvals` • `Course Review Queue` • `Enrolments` • `Payments & Payouts` • `Certificates & Badges` • `Moderation & Disputes` • `Analytics & Exports` • `Audit Logs` • `Platform Settings`

- **Overview:** Live KPIs - active learners, verified publishers, monthly revenue (KES), pending course reviews, failed M-Pesa callbacks, issued certificates/badges.
- **Publisher & Org Approvals:** Review applications from independent tutors/schools/companies (credentials/IDs), approve/reject with reason.
- **Course Review Queue:** Inspect submitted courses before publish (modules, assessment rules, package pricing, copyright disclosures).
- **Payments & Payouts:** Monitor M-Pesa Daraja transactions (manual STK Query retry for stuck callbacks), refunds, commission %, approve instructor payouts.
- **Certificates & Badges Oversight:** Search any `IFI-*` certificate or `IFB-*` badge, revoke compromised credentials with mandatory audit reason, manage Credly API templates.
- **Audit Logs & Exports:** Immutable sensitive-action log (role changes, revocations, payouts) + scheduled CSV/Excel/PDF exports.

---

## 2. Tutor / Instructor Studio (`/studio`)

**Users:** Independent instructors and organization-assigned tutors.

**Navigation:**
`Dashboard` • `My Courses` • `Course Builder` • `Grading Centre` • `Learners` • `Live Classes` • `Discussions` • `Credentials & Badges` • `Earnings & Payouts` • `Analytics`

- **Dashboard:** Enrolled learners, submissions awaiting grading, completion rates, average rating, net earnings (KES).
- **Course Builder:** Modules/lessons (video, PDF, text, external links e.g. IBM SkillsBuild/WQU), course packages (2 Weeks/1 Month/3 Months, KES or free), version history.
- **Grading Centre:** Pending assignments, project links/files, external certificate proof-of-work uploads. Rubric scoring, feedback, mark `Passed` or `Resubmit`.
- **Credentials & Badges Setup:** PDF certificate template and `BadgeTemplate` (title, criteria, skills, artwork, optional `credly_template_id`) per course.
- **Earnings & Payouts:** Gross sales, IFinsta commission, available balance, M-Pesa payout requests.
- **Learner Analytics:** Module drop-off and learners with expiring access windows.

---

## 3. Learner Portal (`/learn`)

**Users:** Individual, sponsored, and institutional learners.

**Navigation:**
`Dashboard` • `Explore Courses` • `My Courses` • `Assignments & Labs` • `Discussions` • `My Credentials` • `Skills Passport` • `Payments & Billing` • `Notifications` • `Profile & Accessibility`

- **Dashboard:** Active courses with progress bars, access-expiry countdown (e.g. *12 days left* + *Extend Access*), upcoming deadlines, recent grades.
- **Course Player:** Video/reading view, lesson completion, downloadable permitted materials, Q&A link.
- **Assignments & Proof-of-Work:** Submit quizzes, PDFs/GitHub links, or upload external certificates (IBM SkillsBuild/WQU etc.) with status (`Pending` -> `Passed`).
- **My Credentials:** Claim Certificate (PDF + QR) and Claim Badge (Download Open Badge 3.0 `.png`/`.json` for Credly, or Send to Credly when linked).
- **Skills Passport:** Private-by-default portfolio (IFinsta certificates, badges, project evidence, verified external credentials) with shareable public links.
- **Payments & Billing:** M-Pesa receipts, active package dates, renewal history.

---

## 4. Organization Portal (`/org`) (Phase 2 / Institutional)

**Users:** Universities, colleges, companies, training centers.

**Navigation:**
`Overview` • `Departments & Cohorts` • `Staff & Tutors` • `Learners` • `Training Programmes` • `Competency Reports` • `Billing & Invoices` • `Integrations`

- **Isolated multi-tenant workspace:** strictly scoped to `org_id` (no cross-org learners/financials visibility).
- **Bulk enrolment & tracking:** enroll teams/cohorts into IFinsta or org-owned courses, monitor completion/competency across departments, export reports.

---

## 5. Public Verification & Employer View (`/verify/:serial`)

**Access:** No login required.

- Works for both `IFI-*` Certificates and `IFB-*` Digital Badges via QR scan or serial search.
- Displays: `VERIFIED` or `REVOKED`, learner name, course/skill title, issuing organization, completion date, assessment criteria, and link to learner-authorized Skills Passport view (only if shared).

---

## 6. Shared Frontend Routing Map (Single React App - Target)

```text
/                         -> Public Marketplace (browse, filter, course detail)
/verify/:serial           -> Public QR Verification Page
/login, /register         -> Auth (JWT + role redirect)
/learn/*                  -> LearnerLayout  (guard: authenticated)
/studio/*                 -> StudioLayout   (guard: instructor / org_admin)
/org/*                    -> OrgLayout      (guard: org_owner / org_admin)
/admin-console/*          -> AdminLayout    (guard: platform_admin / reviewer / finance)
```

## 7. Current MVP Mapping (Existing Repo)

Current repo uses static HTML pages + role dashboards (no React router yet):

| Target route | Current MVP location |
|---|---|
| `/` | `public website/Home/index.html` |
| `/courses` | `public website/Courses/index.html` |
| `/verify` | `public website/verify/index.html` |
| `/login` `/register` | `public website/Home/login.html`, `public website/Registration/index.html` |
| `/learn` | `core/dashboards/Student/index.html` |
| `/studio` | `core/dashboards/Instructor/index.html`, `core/dashboards/Tutor/index.html` (to be unified) |
| `/org` | `core/dashboards/Organization/index.html` |
| `/admin-console` | `core/dashboards/Super Admin/index.html` |

**Next UI step (safe):** unify styling/auth/API wiring across existing dashboards before any React migration.
