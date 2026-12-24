"""
Hospital Marketing Analytics, Communication & Unified Lead Pipeline module.

Structure:
- migrations.py      Idempotent, non-destructive schema migration (adds tables/columns only)
- synthetic_data.py  Fictional names / message templates used by mock adapters and the seed
- adapters.py        Provider adapter interface + simulated (mock) Meta Ads, GA4 and WhatsApp adapters
- services.py        Business logic (lead ingestion & de-duplication, conversations, pipeline,
                     dashboard calculations, synchronisation orchestration)
- ai_reply.py        Knowledge-base grounded reply drafting (Groq when configured, templates otherwise)
- seed.py            Reproducible, repeat-safe demo dataset for HOSP-001
- router.py          FastAPI routes under /api/hospitals/...

All integrations in this phase are SIMULATED. No external accounts are contacted,
no ads are published and no WhatsApp messages are actually sent.
"""

DEFAULT_HOSPITAL_CODE = "HOSP-001"
