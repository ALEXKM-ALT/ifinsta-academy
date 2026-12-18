# Target Django/DRF + React Starter Reference (Not Wired)

**Status:** Reference only — NOT applied to the running MVP.  
**Why:** The current working MVP is Node/Express + `sql.js` + static HTML (end-to-end slice already works). Per project guardrails, do not big-bang rewrite. Use this as a scaffold reference when migrating to the target stack.

---

## 1. Backend model starter (target)

### `apps/core/models.py`
```python
import uuid
from django.db import models

class UUIDBaseModel(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True
```

### `apps/accounts/models.py`
```python
from django.contrib.auth.models import AbstractUser
from django.db import models
from apps.core.models import UUIDBaseModel

class User(AbstractUser, UUIDBaseModel):
    email = models.EmailField(unique=True)
    phone = models.CharField(max_length=15, blank=True, help_text="Format: 2547XXXXXXXX")
    is_verified = models.BooleanField(default=False)
    mfa_enabled = models.BooleanField(default=False)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["username"]
```

### `apps/organizations/models.py`
```python
from django.conf import settings
from django.db import models
from apps.core.models import UUIDBaseModel

class Organization(UUIDBaseModel):
    ORG_TYPES = [
        ("independent", "Independent Instructor"),
        ("school", "School / College"),
        ("university", "University"),
        ("company", "Company"),
    ]
    STATUS_CHOICES = [
        ("pending", "Pending Verification"),
        ("verified", "Verified"),
        ("suspended", "Suspended"),
    ]
    name = models.CharField(max_length=200)
    slug = models.SlugField(unique=True)
    org_type = models.CharField(max_length=20, choices=ORG_TYPES, default="independent")
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="pending")

class Membership(UUIDBaseModel):
    ROLES = [
        ("owner", "Owner"), ("admin", "Administrator"), ("instructor", "Instructor / Tutor"),
        ("reviewer", "Academic Reviewer"), ("finance", "Finance Officer"), ("learner", "Learner"),
    ]
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="memberships")
    organization = models.ForeignKey(Organization, on_delete=models.CASCADE, related_name="memberships")
    role = models.CharField(max_length=20, choices=ROLES)

    class Meta:
        unique_together = ("user", "organization", "role")
```

### `apps/courses/models.py` (key fields)
- `Course`: org FK, title, slug, category, level, status(draft/review/published), version.
- `CoursePackage`: course FK, label, duration_days, price_kes (int), is_free.
- `Module`/`Lesson`: ordered; lesson content_type video/pdf/text/external_link, is_preview.

### `apps/enrolments/models.py` (key fields)
- `Enrolment`: user, course, package, starts_at, expires_at, status(active/expired/completed); `is_access_valid` checks now <= expires_at.
- `LessonProgress`: enrolment+lesson unique_together, completed_at.

### `apps/assessments/models.py` (key fields)
- `Assignment`: course, type(quiz/file/link/external_certificate), pass_mark, external_provider/url.
- `Submission`: assignment, enrolment, proof_url/file, score, status(pending/passed/failed), feedback.

### `apps/certificates/models.py` (key fields)
- `Certificate`: serial_number `IFI-YYYY-XXXXXX` unique, enrolment OneToOne, pdf_file, issued_at, revoked_at/reason.
- `BadgeTemplate`: course OneToOne, title/description/image/criteria/skills_json, credly_template_id nullable.
- `IssuedBadge`: serial_number `IFB-YYYY-XXXXXX`, enrolment OneToOne, template, recipient_email, open_badge_json (OB3 JSON-LD), badge_png_file, credly_badge_id/status, issued_at/revoked_at.

### `apps/payments/models.py` (key fields)
- `Transaction`: user, package, order_ref unique, mpesa_checkout_id unique nullable, mpesa_receipt, amount_kes int, status(pending/paid/failed), raw_callback_json.

---

## 2. Idempotent M-Pesa callback (target pattern)

```python
@api_view(["POST"])
@permission_classes([AllowAny])
def mpesa_callback(request):
    stk = request.data.get("Body", {}).get("stkCallback", {})
    checkout_id = stk.get("CheckoutRequestID")
    result_code = stk.get("ResultCode")

    with transaction.atomic():
        tx = Transaction.objects.select_for_update().filter(mpesa_checkout_id=checkout_id).first()
        if not tx:
            return Response({"ResultCode": 0, "ResultDesc": "Ignored: unknown checkout ID"})
        if tx.status == "paid":  # idempotency guard
            return Response({"ResultCode": 0, "ResultDesc": "Already processed"})
        tx.raw_callback_json = request.data
        if result_code == 0:
            items = stk.get("CallbackMetadata", {}).get("Item", [])
            receipt = next((i["Value"] for i in items if i["Name"] == "MpesaReceiptNumber"), "")
            tx.status = "paid"; tx.mpesa_receipt = str(receipt); tx.save()
            Enrolment.objects.create(
                user=tx.user, course=tx.package.course, package=tx.package,
                starts_at=timezone.now(),
                expires_at=timezone.now() + timedelta(days=tx.package.duration_days),
                status="active",
            )
        else:
            tx.status = "failed"; tx.save()
    return Response({"ResultCode": 0, "ResultDesc": "Accepted"})
```

**Production hardening to add:** verify callback source/signature per Daraja config, confirm amount/merchant/account refs match pending tx, handle reversals/timeouts, reconcile via STK Query, emit audit log.

---

## 3. Open Badge 3.0 + public verify (target pattern)

- Claim badge only when enrolment requirements passed.
- `get_or_create` by enrolment (idempotent). Build OB3 JSON-LD payload with issuer/profile, achievement, criteria, recipient email, verification URL.
- Public `GET /api/v1/verify/{serial}/` resolves `IFI-*` certificates and `IFB-*` badges; returns VERIFIED/REVOKED + limited public fields only.
- Revocation sets revoked_at/reason and updates public status (and revokes via Credly API when badge was pushed).

---

## 4. Frontend routing (target, single React app)

```text
/                         Public marketplace
/verify/:serial           Public QR verification (no login)
/login, /register         Auth + role redirect
/learn/*                  Learner (authenticated)
/studio/*                 Instructor/org_admin
/org/*                    Org owner/admin (org_id scoped)
/admin-console/*          platform_admin/reviewer/finance
```

Use role guard + server-side enforcement (frontend hiding is not security).

---

## 5. Local target docker-compose (skeleton)

```yaml
services:
  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: ifinsta_academy
      POSTGRES_USER: ifinsta
      POSTGRES_PASSWORD: changeme
    ports: ["5432:5432"]
    volumes: [pgdata:/var/lib/postgresql/data]
  redis:
    image: redis:7-alpine
    ports: ["6379:6379"]
volumes:
  pgdata:
```

(Add web/api/celery/nginx services when scaffolding the real target stack.)

---

## 6. How to apply safely (when ready)
1. Confirm Lesson 20 decisions (locks MVP scope).
2. Add Django backend in a new `backend_django/` or migration branch/folder; do not replace working Node MVP until parity.
3. Port end-to-end slice first: auth -> catalog/packages -> checkout (sandbox) -> enrolment/access -> learning/submission -> certificate/badge -> verify.
4. Keep M-Pesa idempotent + verified; keep money as integer KES.
5. Add tests before switching traffic.