# Validation — 11 December 2026

## Executed locally

- **81 backend tests passed**, including anonymous access, patient/pharmacist role denial, production JWT configuration, removed password-reset backdoor, malformed JWT subject, rate-limit bypass rejection and synthetic fallback extraction examples.
- React/TypeScript production build passed. Existing warnings remain for the optional GA placeholder and bundle size.
- Screenshots captured from the local app and an isolated synthetic SQLite database; the hosted deployment was not changed during capture.

Tests create a temporary database. The historical test suite needs both legacy and Indian fixtures, so these are explicitly seeded in test setup; production auto-seeding is off unless `DEMO_MODE=true`. No real Groq key, payment gateway or geocoding call is needed. Unit geocoding uses a mocked response.

Interaction CRUD has `/api/interactions` routes to avoid collision with SPA pages; the frontend Call History route is `/visit-history`. Legacy API aliases remain protected for existing clients. A persistence-backed test confirms representatives cannot access another user's interaction or spoof the owner when saving.

## Authorization policy

| Data/action | Allowed roles |
|---|---|
| CRM directories, leads, campaigns and tasks | ADMIN, SALES_REP, MEDICAL_DIRECTOR, COMPLIANCE_OFFICER |
| Interaction/AI workflow | Same staff roles; representatives can read/update/delete only their own saved interactions |
| Global CSV export/download | ADMIN, COMPLIANCE_OFFICER |
| Admin statistics and user management | ADMIN |
| Clinical workflows | Existing endpoint-specific patient/doctor/pharmacist ownership and role checks |

Missing authentication returns 401; a disallowed role returns 403. UI route guards are not the API authorization boundary.

## Extraction examples

See `backend/tests/test_extraction_examples.py`.

| Synthetic input | Expected fields |
|---|---|
| `Dr. Alice Rao. CardioGuard. 4 samples.` | doctor=Dr. Alice Rao; product=CardioGuard; samples=4 |
| `Doctor Ravi Shah. OncoShield. 2 samples.` | doctor=Dr. Ravi Shah; product=OncoShield; samples=2 |
| `Follow-up requested.` | unknown doctor/hospital/product remain empty; samples=0 |

These are regression examples for a heuristic fallback, not a representative accuracy benchmark. Fallback metadata identifies its source. Scores are illustrative and not calibrated predictions; no clinical or regulatory correctness is claimed.

## Before deployment

Configure a strong `JWT_SECRET_KEY` and persistent database. Rotate any previously used known fallback signing key. Disabling demo mode does not remove old known-password demo accounts: remove or rotate them independently. The login endpoint no longer resets passwords to demo defaults.

Production payments are unavailable (501) until a real gateway is implemented. Demo payment output is explicitly `SIMULATED`, never changes appointment/order status and does not issue a payable QR. This is an intentional compatibility change to remove false payment confirmation.

Temporary serverless SQLite and in-process export files are not durable shared storage. Do not infer production scalability or compliance certification from this suite. GitHub results must be verified on the PR.
