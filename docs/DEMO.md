# Two-minute review

Hosted entry: https://pharmaceutical-crm-omega.vercel.app (may be an older revision).

Use a new local database with `DEMO_MODE=true`. Sign in as `rep1@medintelcrm.com` / `RepPassword123!`.

1. Open the representative dashboard and HCP directory.
2. Open Log Visit (AI), enter: `Dr. Alice Rao. CardioGuard. 4 samples.`
3. Generate the draft, inspect the doctor/product/sample fields and edit missing information.
4. Save the interaction and open Call History to confirm it appears.

Without `GROQ_API_KEY` the pipeline uses a deterministic fallback. The draft is not a validated clinical record. Scores and recommendations require human review. Use only synthetic notes.

Other local demo accounts: `patient.john@example.com` / `PatientPassword123!`, `medical.director@medintelcrm.com` / `MedDirector123!`, `pharmacist.mike@example.com` / `PharmacistPassword123!`, `admin@medintelcrm.com` / `AdminPassword123!`.

Demo credentials are deliberately public; never mix them with real records. Disabling demo mode prevents new auto-seeding but does not remove accounts already present: remove/rotate old demo accounts before real deployment. Login never resets stored passwords.

Payments are simulations only. No real payment confirmation or order transition occurs.
