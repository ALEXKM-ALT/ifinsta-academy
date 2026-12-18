# IFINSTA Academy - Master Product Specification (Version 1.0)

**Status:** Stage 1 foundation locked (working baseline)  
**Date:** 2026-12-18  
**Product:** IFINSTA Academy  
**Tagline:** Learn. Build. Grow.  
**Positioning:** A skills-first digital learning platform where people learn practical skills, build real ability, and earn verifiable recognition.

---

## 1. Purpose

IFINSTA Academy exists to help people **gain real, usable skills** - not just watch content or collect certificates.

The platform connects learning to practice, assessment, and proof of ability. A learner should be able to discover a skill, learn it, practice it, build something with it, demonstrate competence, and earn credible recognition.

### Core problem we solve
- Many learners complete courses but cannot confidently apply what they learned.
- Certificates often prove attendance/completion, not ability.
- Learners, instructors, and institutions need one platform for learning, practice, assessment, and verifiable credentials.

### Product promise
**Learn something new. Practise what you learn. Build something meaningful. Demonstrate your ability. Earn recognition.**

### Mission
To make quality education and practical skill development accessible to everyone through flexible, practical and measurable learning experiences.

### Vision
To become a trusted global learning ecosystem where people and organizations connect to share knowledge, develop abilities and demonstrate professional competence.

### Core philosophy
Education should not only teach people what to know. It should empower them to demonstrate what they can do.

---

## 2. Stage 1 Locked Decisions (Lessons 1-9)

| Area | Decision (locked) |
|---|---|
| **Lesson 1 - Purpose** | Mission/vision approved. Geographical ambition: global (start with worldwide-ready design). Priority: equal importance to academic knowledge and practical skills. |
| **Lesson 2 - Users/roles** | Teaching: both independent and institution-approved instructors. Publishing: both individuals and organizations/institutions. Publisher verification required before publishing. One account can have multiple roles (context/organization scoped). |
| **Lesson 3 - Courses** | Duration: define both learning duration and access duration separately. Structure: `Course -> Modules -> Lessons -> Activities -> Assessments` (standard, subject-specific customization allowed). Pricing: publishers set prices within IFinsta policies. Access: both free and paid courses. |
| **Lesson 4 - Learner journey** | Registration: email + password initially (other sign-in methods later). Profile: mandatory before accessing/enrolling in courses (learners may browse/discover first). Progress: combined learning + assessment progress (with separate measurements available). Access expiry: extension/renewal and possible grace period; progress retained. Completion: requirements defined by course creator, subject to IFinsta policies (not lesson-watching only). |
| **Lesson 5 - Skills framework** | Five common competency levels across disciplines (L1 Awareness, L2 Foundation, L3 Practitioner, L4 Advanced, L5 Professional), with discipline-specific descriptors. Skills catalogue centrally managed by IFinsta; publishers can propose additions (IFinsta approval required). Skill mapping mandatory for courses. All disciplines supported. |
| **Lesson 6 - Practical learning** | All five activity types: interactive exercises, guided tasks, independent projects, simulations/case studies, capstones. Workspaces: integrated IFinsta workspaces, with external tools where needed. Assessment: both automated and human. Resubmissions allowed under course rules. Evidence: multiple formats (files, code, images, videos, reports, demonstrations). |
| **Lesson 7 - Assessment** | Rubrics: course creators define within IFinsta standards/templates. Passing: creators set requirements within IFinsta minimum policies. Moderation: required for high-stakes/professional competency assessments. Appeals: yes, formal process. Credential expiry: skill-dependent (some expire, others remain valid). |
| **Lesson 8 - Certificates/Passport** | Certificate format: both downloadable PDF and online certificate. QR verification: yes, every certificate. Skills Passport visibility: private by default; learner chooses what to share. External certificates: reviewed before approval (clearly labeled status). Endorsements: both verified instructors/assessors and approved institutions/employers (different endorsement types). Employer verification: public via verification link/QR (no account required); only verification-needed info exposed. |
| **Lesson 9 - Organizations** | Organization verification required before publishing. Course ownership: both models (organization-owned or instructor-owned, depending on agreement). Learning environments: both standard org dashboard and custom-branded environments (option). Course visibility: public, unlisted/restricted, and private organization courses. Organization billing: both subscription and usage-based; free basic + paid advanced plans possible. |
| **Lesson 10 - Marketplace/discovery** | Search: courses and skills. Recommendations: both personalized and popular/trending. Reviews: only eligible enrolled learners can review courses. Learning paths: both IFinsta and approved publishers can create them. Ranking: balanced (relevance, quality, popularity); popularity must not outrank poor quality. Course comparison: yes (price, duration, skills, providers, recognition). |
| **Lesson 11 - Payments/revenue** | Payment methods: all supported over time (mobile money, cards, bank transfers, digital wallets); prioritize M-Pesa + cards for initial Kenya launch. Revenue: both commissions and subscriptions plus additional services. Publisher commissions: configurable by approved publisher agreement. Subscriptions: monthly and annual. Usage billing: both active learners and resources consumed. Publisher payouts: scheduled cycles (e.g. weekly/monthly) subject to eligibility/financial checks. Currency: multiple currencies by country; preserve original transaction amounts, exchange-rate and audit records. Paid access activates only on trusted verified payment confirmation (idempotent). |
| **Lesson 12 - Communication/collaboration** | Private messaging: only learners, instructors and relevant organization members (permission-based). Course discussions: both open and instructor-led. Live communication: live chat and video/audio classrooms (phased). Group collaboration: both course-based and project-based groups. Notifications: in-app, email, push, SMS and WhatsApp integrations (with user preferences; essential security/transaction notices still delivered). Privacy: only participants, with controlled/audited moderation access. Safety: reporting, blocking, automated detection and human review. |
| **Lesson 13 - Security/privacy** | Login: email verification and optional MFA (MFA mandatory for privileged/sensitive actions by policy). MFA methods: authenticator apps, email codes, SMS codes, and passkeys where supported. Recovery: email, phone, and additional ownership checks for suspicious/high-risk recovery. Personal data: view, correct, export, request deletion (subject to lawful retention), consent and privacy preference management. Encryption: in transit and at rest, managed keys, stricter protection for sensitive records. Backups: frequent DB backups, encrypted off-site backups, tested disaster recovery (defined RPO/RTO). Monitoring: automated monitoring, alerts, human security reviews, incident response. Compliance: meet Kenyan requirements first while designing for international compliance/expansion. |
| **Lesson 14 - Analytics/reporting** | Learner analytics: detailed analytics and personalized learning insights. Instructor analytics: course performance, learner difficulties, and learners needing support. Organization reporting: training, skills, competency, finance, and departmental analytics. Platform analytics: business performance, quality, security, and system reliability. Exports: PDF, Excel, and CSV, including scheduled reports. Frequency: near-real-time indicators plus daily/weekly summaries. Access: role-based access and aggregated/anonymized organizational insights. AI analytics: explainable, privacy-conscious AI-assisted insights and recommendations with human oversight (no unfair/consequential automated academic or employment decisions). |
| **Lesson 15 - Accessibility/internationalization** | Accessibility: WCAG 2.2 Level AA target with ongoing independent accessibility audits. Languages: global multilingual platform, initially English and Kiswahili. Course translation: AI-assisted translation, human review, and publisher approval before publication. Mobile: responsive website plus dedicated Android and iOS applications. Offline: downloadable materials plus offline progress synchronization for supported activities (safe conflict handling). Regional adaptation: localized currencies, payments, invoices, policies, taxes, and regulatory configurations. Accessible content: mandatory accessibility requirements, publisher tools and support. Devices/performance: smartphones, tablets, laptops, desktops; optimized for low-end devices and slow connections. |
| **Lesson 16 - Integrations/API ecosystem** | API openness: both public developer APIs and restricted partner APIs. Developer access: full developer portal plus SDKs, testing tools, analytics and developer support. Integration priorities: all integration categories, developed in carefully planned phases. Education standards: plan for SCORM, LTI and xAPI support (claim compatibility only after implementation/testing). Webhooks: secure signatures, retries, logs and duplicate-event protection. Application approval: IFinsta reviews applications before production access. Developer monetization: free tier plus paid usage-based plans and enterprise agreements. Partner access: configurable access to enrolments, progress, assessments and credentials, with consent and permissions. |
| **Lesson 17 - Governance/quality/trust** | Governance: hybrid structure (central leadership + specialized governance boards for academics/technology/finance/safety + operational teams). Course quality review: automated checks plus human review based on course risk and category. Publisher verification: risk-based verification, with enhanced checks for regulated/high-risk subjects. Course monitoring: continuous monitoring, user reports and periodic reviews. Academic integrity: comprehensive framework with risk-based identity checks, monitoring, appeals and human oversight. Trust and safety: automated detection, reporting, human review and documented enforcement. Complaints/appeals: formal case management plus independent review for eligible serious cases. Quality standards: internal standards, external expert reviews and recognized standards where applicable. |
| **Lesson 18 - Support/operations/reliability** | Support channels: help center, email, tickets, live chat and phone support. Availability: 24/7 critical-issue support, with broader support hours for other requests. Automation: AI-assisted self-service and human agents for complex/sensitive issues. Ticketing: advanced ticketing, SLA tracking, analytics and organization-specific support. Availability target: 99.9% initial. RPO: 1 hour. RTO: 4 hours (validated by actual recovery exercises). Incident management: automated monitoring, alerts, response procedures and post-incident reviews. Maintenance: continuous monitoring, scheduled maintenance, tested releases and proactive capacity planning. |
| **Lesson 19 - Legal/IP/risk/responsible AI** | Legal compliance: meet Kenyan requirements first while designing a global compliance framework for expansion. Policies: localized policies with legal review, versioning, and user acceptance records. IP: clear ownership rules (IFinsta owns platform software; publishers retain content unless otherwise agreed), publisher licences, learner rights, and copyright enforcement procedures. Copyright: advanced management including reporting, evidence review, takedowns, appeals, and repeat-infringer controls. Accreditation/regulated courses: clear credential disclosures and verification of relevant accreditation/professional authorization for regulated subjects. Financial/tax: regional compliance, financial audits, reconciliation, fraud controls, and regulatory monitoring. Risk: enterprise risk framework with risk registers, assigned ownership, audits, reporting, and recovery exercises. Responsible AI: comprehensive governance including testing, bias monitoring, privacy, transparency, human review, and appeals; no unreviewed consequential automated decisions. |
| **Lesson 20 - Roadmap/launch/growth** | **Role architecture: APPROVED (Option A)** - full role ecosystem, activated progressively (see Section 3.3). Remaining 10 roadmap/launch/growth decisions: PENDING user confirmation (recommendations provided: 1=A,2=B,3=A,4=B,5=C,6=C,7=C,8=C,9=C,10=C). |

---

## 3. Users, Roles & Permissions

### 3.1 Primary users
| Role | Goal | Key actions |
|---|---|---|
| **Learner** | Gain skills and credentials | Browse, enroll, learn, practice, submit work, earn certificates/credentials, manage Skills Passport |
| **Instructor** | Teach and assess learners | Create/manage courses, lessons, activities, grade, give feedback, endorse competencies |
| **Tutor/Teaching Assistant** | Support learners | Guide learners, monitor progress, assist sessions |
| **Organization (Institution/Company/Nonprofit)** | Train/manage programs | Manage members, publish courses, run cohorts, track progress/reports |
| **Assessor/Reviewer** | Verify competence/quality | Review evidence, apply rubrics, moderate, approve/reject competency decisions |
| **Employer/Verifier** | Verify talent | Verify public credentials/certificates; view only learner-shared portfolio info |
| **Admin (Super Admin)** | Operate platform | Manage users/orgs/publishers/courses/payments/policies/audits/settings |

### 3.2 RBAC rules
- One account can hold multiple roles; permissions are context-aware (platform/org/course).
- Organization-level tenant isolation: no cross-organization private data access.
- Learners access only own records and enrolled/authorized courses.
- Instructors/assessors manage only assigned/owned courses unless admin-authorized.
- Sensitive actions (publishing, certificate issuance/revocation, refunds, role changes) are permission-controlled and audited.
- Frontend hiding is not security; backend enforces authorization.

### 3.3 Role architecture (APPROVED - Option A)
**Decision:** Implement the complete role ecosystem, activating roles progressively as the platform grows. One account may hold multiple roles; permissions are scoped and revocable.

**12 role categories (spec must include):**
1. **Platform Administration** - Founder/Platform Owner, Super Administrator, Platform Administrator, System Administrator, Security Administrator, Compliance Administrator.
2. **Academic Management** - Academic Director, Academic Manager, Curriculum Manager, Course Reviewer, Quality Assurance Officer, Assessment Moderator, Accreditation Officer.
3. **Teaching & Course Publishing** - Independent Tutor/Instructor, Institution Tutor, Guest Instructor, Teaching Assistant, Course Author, Course Editor, Lab Instructor, Project Supervisor, Assessor/Examiner.
4. **Learners & Students** - Guest Visitor, Registered Learner, Enrolled Learner, Sponsored Learner, Student in Academic Programme, Peer Mentor, Alumni.
5. **Organizations & Institutions** - Organization Owner, Organization Administrator, Academic Coordinator, Training Manager, Department Manager, Organization Instructor, Organization Assessor, Finance Officer, Organization Support Officer.
6. **Assessment & Professional Verification** - Independent Assessor, External Examiner, Credential Reviewer, Employer Verifier, Skills Endorser, Professional Partner.
7. **Marketplace & Financial Management** - Marketplace Manager, Publisher Manager, Payments Administrator, Finance Manager, Refund Officer, Revenue Manager, Fraud Analyst.
8. **Customer Support** - Support Administrator, Support Agent, Technical Support Agent, Academic Support Agent, Billing Support Agent, Escalation Manager.
9. **Trust, Safety & Moderation** - Community Moderator, Content Moderator, Academic Integrity Officer, Copyright Officer, Safeguarding Officer, Appeals Reviewer.
10. **Technology & Developer Ecosystem** - Platform Developer, API Developer, DevOps Engineer, Database Administrator, Integration Manager, Developer Partner, Technical Auditor.
11. **Marketing & Growth** - Marketing Manager, Content Manager, Affiliate Partner, Ambassador, Partnership Manager, Regional Manager.
12. **Research & Analytics** - Data Analyst, Learning Analyst, Researcher, AI Administrator, Reporting Officer.

**Technical requirements (RBAC):**
- One account with multiple roles; role assignments are temporary/revocable.
- RBAC with fine-grained permissions (view/create/edit/delete/approve/publish/assess/verify/export/manage).
- Scopes: global platform, organization, department, course, classroom/cohort, individual learner.
- Organization and department-level access restrictions; no cross-org private data access.
- Course/classroom-specific permissions for instructors/assistants/assessors.
- Approval workflows for sensitive operations (publishing, credential issuance/revocation, refunds, role changes, payouts).
- Audit logs for administrative/sensitive actions (immutable records).
- Separation of platform-wide and organization-level administration.
- **Roles and permissions stored separately** (role definitions, permissions, assignments, memberships, access policies) so job titles/responsibilities can evolve without redesigning auth.

**Suggested implementation domains:** `accounts` (users/profiles/auth/recovery), `roles`/permissions/role_assignments, organization_memberships, access_policies, audit_logs.

---

## 4. Course & Marketplace Model

### 4.1 Course definition
A course is a structured learning programme designed to build knowledge, practical ability, and demonstrable competence.
Each course includes: title, description, category/discipline, level, publisher/instructor, learning outcomes, skills mapped, prerequisites, format, learning duration, access packages, price, curriculum, practical work, assessments, and recognition rules.

### 4.2 Structure
`Course -> Modules -> Lessons -> Activities -> Assessments` (standard; can be customized by subject).

### 4.3 Formats & access
- Formats: self-paced, instructor-guided, cohort/scheduled, project-based, hybrid (supported by design).
- Access: free and paid. Publishers may offer packages (e.g. 2 weeks to 12 months, custom/lifetime where allowed).
- Learning duration and access duration are separate.
- Course visibility: public, unlisted/restricted, private organization.

### 4.4 Publishing workflow
Publisher verified -> Course draft -> Submitted for review -> Approved/changes requested/rejected -> Published/archived/suspended.  
Publisher verification does not bypass course review.

---

## 5. Learning Experience

### 5.1 Learner journey
**Discover -> Create account -> Complete profile -> Choose course/package -> Enroll/pay -> Learn -> Practice -> Build -> Submit/assess -> Earn recognition -> Showcase in Skills Passport.**

### 5.2 Progress & completion
- Track lessons, activities, assignments, assessments, projects, and verified skills.
- Progress is evidence-based over time (MVP currently includes manual/evidence lesson progress; target is full rules engine).
- Completion is determined by course requirements set by creator within IFinsta policies.
- Course access expiry != course completion; extensions preserve progress.

---

## 6. Skills, Assessment & Recognition

### 6.1 Distinctions (must never be conflated)
- **Course completion certificate:** met course completion requirements.
- **Competency credential:** demonstrated a defined skill at a defined level through assessed evidence.
- **External credential/qualification:** issued by another provider/institution; IFinsta records/verifies but does not claim issuance.

### 6.2 Skills framework
- 5 levels: L1 Awareness, L2 Foundation, L3 Practitioner, L4 Advanced, L5 Professional.
- Course outcomes must map to skills/subskills and target levels.
- Verified skill records require approved evidence and assessor decision.

### 6.3 Assessment
- Methods: knowledge quizzes, practical exercises, projects/capstones, assignments, instructor observation, simulations, external evidence.
- Automated + human assessment. Rubrics/criteria published per course.
- Moderation for high-stakes/professional assessments; formal appeals supported.
- Every attempt/decision/evidence version retained with audit trail.

### 6.4 Certificates, digital badges & verification
- Every IFinsta certificate: unique ID/number, learner verified name, course/program, issuer, issue date, achievement type, QR/link, status (valid/revoked/superseded/expired where applicable).
- **Digital badges (Credly-compatible):** eligible courses may award a PDF certificate, a digital badge, or both. v1 default = Open Badges 3.0 export (signed JSON-LD + baked PNG/SVG) that learners can self-upload to Credly ("Add badge from another provider") with no Credly subscription required. Phase 2 = optional direct Credly API issuance for orgs with Credly subscription/API credentials (Celery-queued; learner accepts via Credly email). Recipient badge email must match a verified Credly email.
- Public verification page shows only verification-needed info and supports both certificates and badges (verified/revoked status, issuer, criteria, issue date).
- Corrections/revocations are audited; no silent edits. Credly-issued badges are revoked via API when applicable.

### 6.5 Skills Passport
- Private by default; learner controls sharing/revocation.
- Contains verified skills/levels, projects, evidence references, IFinsta certificates, reviewed external credentials, endorsements, learning history.
- External credentials keep original issuer and review status.

---

## 7. Platform Areas
1. Public website / Marketplace
2. Auth & Accounts
3. Learner Workspace
4. Instructor Workspace
5. Organization Workspace
6. Admin Workspace
7. Learning Engine
8. Practical/Labs Engine
9. Assessment Engine
10. Certification & Credentials
11. Skills Passport/Portfolio
12. Payments & Billing
13. Notifications/Support/Analytics

---

## 8. Current Implementation Status (MVP baseline)
Implemented in `C:\Users\karim\Desktop\ifinsta-academy` (Node/Express + sql.js + static frontend):
- Auth (JWT), role-based routing, seeded demo accounts.
- Polished public pages (Home/Courses/Course detail/Programs/About/Contact/Pricing/Help/Verify).
- Course catalogue/detail, enrollment, student dashboard, lesson-progress API (evidence-based start), certificate claim/view, public verification.
- RBAC hardening started for admin/users/payments/assessments/support/analytics.
- Stage 1 spec document created.

Known gaps (next stages): full profile/enrollment rules, payment verification gating, course builder/review workflow, full assessment/practical submission engine, skills catalogue DB, Skills Passport, org multi-tenancy, PDF+QR certificates, notifications, tests/CI, production DB migration plan.

---

## 9. Architecture Direction
- **MVP now:** modular Express API + static frontend + sql.js (local) for fast iteration.
- **Target:** React + TypeScript frontend; Django/DRF (or hardened Node) API; PostgreSQL; Redis/Celery; S3 storage; Docker/Nginx; M-Pesa/cards.
- **Rule:** no risky big-bang rewrite. Evolve working end-to-end slices.


---

## 11. Execution Guardrails (MVP discipline)
- **Keep:** modular monolith first; no premature microservices. Multi-tenant org isolation by design. Access duration != completion/certificate eligibility. Idempotent payment confirmation; money stored as safe decimal/minor units (never floats). Distinguish IFinsta certificates vs external credentials (uploaded/reviewed, not issued by IFinsta).
- **Tighten scope (v1 core domains):** accounts/auth/roles, organizations/publishers, courses/catalog, enrolments/access windows, assessments/submissions (incl. external proof uploads), certificates/verification, payments, notifications, core/audit/permissions. Defer separate apps for skills/competency/evidence/passport/labs/developer/offline/localization until pulled by real usage.
- **Portals/UI:** one frontend with role-based layouts (public/marketplace, learner, instructor/org studio, admin) before splitting apps. Use Django Admin / existing admin surfaces early for moderation/verification where practical.
- **Course integrity:** separate published course version/snapshot from live edits; enrolled learners keep stable progress/grading context.
- **Defer until traction (first ~100 paid learners / real demand):** public developer portal + SCORM/LTI/xAPI, isolated code-execution sandboxes (v1 uses links/files/screenshots/notebooks), native mobile apps + full offline sync (ship responsive web/PWA first), AI tutor/automated bias monitoring.
- **90-day launch order:** (1) auth/roles/catalog, (2) checkout/access control (M-Pesa STK + verified idempotent callbacks) + free enrolment + expiry enforcement, (3) learning/assessment/progress + quiz + file/link submissions incl. external certificate uploads, (4) PDF certificate + unique ID + public QR verification, (5) pilot 2-3 real courses, fix payment/UX friction, then expand to org dashboards/Skills Passport.
- **Rule:** no risky big-bang rewrite; evolve working end-to-end slices on the existing MVP, then migrate toward target stack when justified.

---

## 10. Stage Plan (next)
- **Stage 2 (in progress):** DB/backend foundation, RBAC, API contracts, evidence-based progress, tests.
- **Stage 3:** Accounts/permissions/org memberships.
- **Stage 4:** Skills catalogue/levels.
- **Stage 5:** Course management/publishing workflow.
- **Stage 6:** Learning system.
- **Stage 7:** Practical learning.
- **Stage 8:** Assessment/certification.
- **Stage 9:** Skills Passport.
- **Stage 10:** Payments/launch.


