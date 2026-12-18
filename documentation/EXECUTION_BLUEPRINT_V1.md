# IFinsta Academy v1.0 Execution Blueprint (Target)

**Status:** Draft execution blueprint (planning artifact)  
**Date:** 2026-12-18  
**Note:** This is the *target* build blueprint. The current working MVP in this repo is Node/Express + `sql.js` + static HTML (core end-to-end slice already works) and should be evolved in safe slices. **No big-bang rewrite.** Migrate toward this stack when justified by traction and team capacity.

---

## 1. System Architecture (End-to-End Flow)

```text
[React + TypeScript + Tailwind PWA]
   │  (Public Marketplace • Learner Player • Instructor/Org Studio • Verify Page)
   ▼
[Nginx + HTTPS] ──► [Django + DRF Modular Monolith (10 Apps)]
                        ├── PostgreSQL (UUID PKs, safe money units, audit logs)
                        ├── Redis + Celery (PDF certs, badge baking, emails, Credly API)
                        ├── S3-Compatible Storage (videos, PDFs, evidence, certs, badges)
                        ├── Safaricom Daraja (M-Pesa STK Push + idempotent callbacks)
                        └── Credly / Open Badges 3.0 (manual upload + optional API push)
```

---

## 2. Lean Tech Stack & Infrastructure

- **Backend:** Python 3.12+, **Django 5.2 / 6.x**, **Django REST Framework** (API-first).
- **Database & Async:** PostgreSQL (primary DB with UUID PKs), Redis + Celery (emails, PDF certificate generation, badge baking, webhook retries).
- **Frontend:** Single **React + TypeScript + Tailwind CSS** app (responsive mobile-first / PWA) with role-based layouts.
- **Storage & Payments:** S3-compatible object storage (videos, PDFs, certificate files) + **Safaricom Daraja API (M-Pesa STK Push)** with idempotent callbacks and integer KES handling (`254XXXXXXXXX` phone format).
- **Deployment:** Docker + Nginx + HTTPS (required for Daraja callbacks).

---

## 3. Complete Project Folder Structure

```text
ifinsta-academy/
├── docker-compose.yml
├── .env.example
├── documentation/
│   └── MASTER_PRODUCT_SPEC.md
├── backend/
│   ├── manage.py
│   ├── requirements/
│   ├── config/
│   │   ├── settings/        # base.py, local.py, prod.py
│   │   ├── urls.py
│   │   ├── celery.py
│   │   └── wsgi.py
│   └── apps/
│       ├── core/            # UUIDBaseModel, RBAC permissions, AuditLog
│       ├── accounts/        # Custom User, JWT auth, profiles, MFA
│       ├── organizations/   # Multi-tenant Orgs, Memberships, Publisher verification
│       ├── courses/         # Categories, Courses, Versions, Modules, Lessons, Packages
│       ├── enrolments/      # Enrolments, Access Windows, Extensions, LessonProgress
│       ├── assessments/     # Quizzes, Assignments, Rubrics, External Proof-of-Work
│       ├── certificates/    # PDF Certs, BadgeTemplates, IssuedBadges, Open Badges, Credly
│       ├── payments/        # Orders, M-Pesa Daraja STK Push, Callbacks, Payouts
│       ├── analytics/       # Learner/Instructor/Org/Platform metrics & CSV/PDF exports
│       └── notifications/   # Email, SMS, in-app alerts
└── frontend/
    └── src/
        ├── app/             # Router, auth store, API client (Axios + JWT refresh)
        ├── layouts/         # PublicLayout, LearnerLayout, StudioLayout
        ├── pages/
        │   ├── marketplace/ # Catalog, Course Detail, Package Selector, Checkout
        │   ├── learner/     # Dashboard, Course Player, Assignments, Credentials Wallet
        │   ├── studio/      # Course Builder, Grading Centre, Org Dashboard, Revenue
        │   └── public/      # QR Verification (/verify/:serial), Claim/Credly Guide
        └── components/
```

---

## 4. Complete Database Schema (PostgreSQL / Django Models)

| App | Model | Key Fields & Rules |
| --- | --- | --- |
| **`core`** | `AuditLog` | `id (UUID)`, `actor_id`, `action`, `target_type`, `target_id`, `metadata_json`, `created_at` |
| **`accounts`** | `User` | `id (UUID)`, `email (unique)`, `phone (254...)`, `full_name`, `is_verified`, `mfa_enabled` |
| **`organizations`** | `Organization` | `id`, `name`, `slug`, `type (independent/school/university/company)`, `status (pending/verified)` |
|  | `Membership` | `user_id`, `org_id`, `role (owner/admin/instructor/reviewer/finance/learner)` |
| **`courses`** | `Course` | `id`, `org_id`, `title`, `slug`, `category`, `level`, `status (draft/review/published)`, `version` |
|  | `CoursePackage` | `id`, `course_id`, `label (e.g., 1 Month)`, `duration_days`, `price_kes (int)`, `is_free` |
|  | `Module` / `Lesson` | `course_id`, `module_id`, `order`, `content_type (video/pdf/text/external_link)`, `is_preview` |
| **`enrolments`** | `Enrolment` | `id`, `user_id`, `course_id`, `package_id`, `starts_at`, `expires_at`, `status (active/expired/completed)` |
|  | `LessonProgress` | `enrolment_id`, `lesson_id`, `completed_at` (unique together) |
| **`assessments`** | `Assignment` | `id`, `course_id`, `type (quiz/file/link/external_certificate)`, `pass_mark`, `external_provider` |
|  | `Submission` | `id`, `assignment_id`, `enrolment_id`, `file_or_url`, `score`, `status (pending/passed/failed)`, `feedback` |
| **`certificates`** | `Certificate` | `id`, `serial_number (IFI-2026-XXXXXX)`, `enrolment_id`, `pdf_file`, `issued_at`, `revoked_at` |
|  | `BadgeTemplate` | `id`, `course_id`, `title`, `description`, `image_file`, `criteria_text`, `skills_json`, `credly_template_id` |
|  | `IssuedBadge` | `id`, `serial_number (IFB-2026-XXXXXX)`, `enrolment_id`, `template_id`, `recipient_email`, `open_badge_json`, `badge_png_file`, `credly_badge_id`, `credly_status` |
| **`payments`** | `Transaction` | `id`, `user_id`, `order_ref`, `mpesa_checkout_id (unique)`, `mpesa_receipt`, `amount_kes`, `status (pending/paid/failed)`, `raw_callback_json` |
|  | `Payout` | `id`, `org_id`, `amount_kes`, `commission_kes`, `status (pending/paid)`, `reference` |

---

## 5. End-to-End Working Flow (API + Background Tasks)

### 5.1 Discover & Select Package
- `GET /api/v1/courses/` -> public catalog with search/filter by category, level, duration, price.
- `GET /api/v1/courses/{slug}/packages/` -> learner picks a learning window (e.g., *1 Month - KES 1,000* or *Free*).

### 5.2 Checkout & Activation (M-Pesa Daraja)
- `POST /api/v1/payments/mpesa/stk-push/` -> creates a `pending` `Transaction` and triggers the M-Pesa prompt.
- `POST /api/v1/payments/mpesa/callback/` -> **idempotent handler** (checks if already `paid`), verifies receipt, marks transaction `paid`, and creates/extends `Enrolment` (`expires_at = now + duration_days`).
- Frontend polls `GET /api/v1/payments/orders/{id}/status/` until unlocked.

### 5.3 Learn & Submit Proof-of-Work
- `GET /api/v1/enrolments/{id}/curriculum/` -> verifies `enrolment.status == active` and `now <= expires_at`.
- `POST /api/v1/lessons/{id}/complete/` -> updates progress.
- `POST /api/v1/assignments/{id}/submit/` -> supports quizzes, PDF/GitHub project submissions, or **external certificate uploads** (e.g., IBM SkillsBuild / WQU proof-of-work).
- `POST /api/v1/submissions/{id}/grade/` -> instructor/reviewer scores and approves (`passed`).

### 5.4 Earn Certificate & Digital Badge (Credly-Ready)
- **Access != Completion:** as soon as required lessons + assessments are `passed`, the learner unlocks both claims (even before `expires_at`).
- `POST /api/v1/enrolments/{id}/claim-certificate/` -> Celery generates the downloadable PDF certificate with a unique `IFI-2026-XXXXXX` serial and QR code.
- `POST /api/v1/enrolments/{id}/claim-badge/` -> Celery generates:
  - **Open Badges 3.0 `.json` + baked `.png`** (available via `GET /api/v1/badges/{serial}/download/`) for **free manual upload to Credly**.
  - **Direct Credly API push** (if `credly_template_id` is configured on the course), tracking `credly_status` until accepted via email.

### 5.5 Public Verification
- `GET /api/v1/verify/{serial_number}/` -> public endpoint resolving both `IFI-*` certificates and `IFB-*` badges, returning recipient name, course/skill title, issuer, criteria, issue date, and `VERIFIED` / `REVOKED` status.

---

## 6. Core REST API Endpoints (`/api/v1/`)

- **Auth:** `POST /auth/register/`, `POST /auth/login/`, `GET /auth/me/`
- **Marketplace:** `GET /courses/`, `GET /courses/{slug}/`, `GET /courses/{slug}/packages/`
- **Payments (M-Pesa):** `POST /payments/mpesa/stk-push/`, `POST /payments/mpesa/callback/` (idempotent), `GET /payments/orders/{id}/status/`
- **Learning:** `GET /enrolments/`, `GET /enrolments/{id}/curriculum/`, `POST /lessons/{id}/complete/`
- **Assessments & Proof-of-Work:** `POST /assignments/{id}/submit/`, `POST /submissions/{id}/grade/`
- **Certificates & Badges:** `POST /enrolments/{id}/claim-certificate/`, `POST /enrolments/{id}/claim-badge/`, `GET /badges/{serial_number}/download/`, `GET /verify/{serial_number}/` (public)

---

## 7. Credly Support (Two Paths)

| Approach | How It Works | Cost / Requirement | Best Phase |
| --- | --- | --- | --- |
| **Option A: Open Badges 3.0 Export (v1 default)** | IFinsta generates a downloadable, standards-compliant badge (`.png`/`.json`) containing signed issuer/criteria/recipient metadata. Learner uploads it to Credly via *"+ Add badge from another provider"*. | Free to build; no Credly paid subscription required. | **Phase 1 (MVP)** |
| **Option B: Direct Credly API Integration** | When a learner claims their badge, Django queues a Celery task to call Credly's API; Credly emails the learner an **"Accept Badge"** link. | Requires paid Credly organization subscription + API token. | **Phase 2 / Growth** |

**Important email rule:** the recipient email attached to the IFinsta badge must match a verified email on the learner's Credly account (surface this in UI).

---

## 8. Security, Compliance & Deployment Guardrails

- **Data isolation:** every query inside `studio/` and `organizations/` scopes strictly by `org_id` membership.
- **Immutability:** once issued, `Certificate` and `IssuedBadge` records cannot be silently edited—only revoked with an `AuditLog` entry.
- **Financial safety:** all amounts stored in integer KES (or safe `Decimal` for multi-currency), idempotent webhook handling, and encrypted S3/off-site backups.
- **Legal baseline:** Kenyan Data Protection Act compliance first, clear copyright/takedown workflows, and explicit disclosure distinguishing IFinsta credentials from third-party/accredited qualifications.
- **Access != completion:** expiry blocks access; completion/certificate eligibility is based on passed requirements.
- **Course integrity:** separate published course version from live edits; enrolled learners keep stable progress/grading context.
- **External credentials:** reviewed/linked evidence, not issued by IFinsta.

---

## 9. Build Order (Sprint 1 -> Launch)

1. **Sprint 1:** Docker + PostgreSQL + `core` + `accounts` + `organizations` + Django Admin.
2. **Sprint 2:** `courses` + `CoursePackage` + React Marketplace & Course Builder.
3. **Sprint 3:** `payments` (Daraja Sandbox -> STK Push + idempotent callback) + `enrolments` expiry logic.
4. **Sprint 4:** Course Player + `assessments` (quizzes + external proof-of-work uploads) + Grading Centre.
5. **Sprint 5:** `certificates` (Celery PDF + QR code + Open Badges 3.0 `.png`/`.json` + Credly upload guide/API hook) + `/verify/:serial`.
6. **Sprint 6:** Production HTTPS deploy, Daraja live keys, pilot with 2-3 real courses, then expand into org analytics and Skills Passport.
