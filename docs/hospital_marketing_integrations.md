# Hospital Marketing Analytics & Lead Pipeline — Future Live Integration Guide

All integrations in the current phase run in **Demo / Sandbox** mode via modular mock adapters in `backend/hospital_marketing/adapters.py`. Business logic in `backend/hospital_marketing/services.py` interacts strictly with the abstract adapter interfaces (`MetaAdsAdapter`, `GA4Adapter`, `WhatsAppAdapter`), so live adapters can replace mock adapters in `get_adapter(...)` without rewriting ingestion, deduplication, or analytics calculations.

> **Important:** No live credentials, tokens, or external accounts are configured or stored in this repository.

---

## 1. Meta Marketing API & Meta Lead Ads Webhooks

- **Target APIs:** Meta Graph API (Marketing Insights `GET /{ad_account_id}/insights`, Leadgen `GET /{leadgen_id}`, Webhooks `leadgen` subscription on Page).
- **Required Credentials (Environment / Secret Store — do NOT commit):**
  - `META_APP_ID`
  - `META_APP_SECRET` (for `X-Hub-Signature-256` webhook HMAC verification)
  - `META_SYSTEM_USER_ACCESS_TOKEN`
  - `META_WEBHOOK_VERIFY_TOKEN`
  - Per-hospital `account_id` (`act_...`) and Page ID in `HospitalIntegration.config_json` / secret vault reference.
- **Required Permissions / Scopes:**
  - `ads_read` (read campaign metadata and daily insights)
  - `leads_retrieval` (retrieve lead form fields from `leadgen` webhook events)
  - `pages_manage_metadata` / `pages_read_engagement` (page webhook subscription)
- **Idempotency:** Map Meta `leadgen_id` directly to `LeadSourceEvent.external_event_id` (`meta_leadgen:<leadgen_id>`).

---

## 2. Google Analytics Data API (GA4)

- **Target API:** Google Analytics Data API v1beta (`properties.runReport`) using a Google Cloud Service Account or OAuth2 client.
- **Required Credentials (Secret Store — do NOT commit):**
  - `GA4_SERVICE_ACCOUNT_JSON_PATH` (or Workload Identity / Secret Manager reference)
  - Per-hospital `property_id` (`properties/<numeric_id>`) and measurement ID (`G-...`).
- **Required Permissions:**
  - Google Analytics **Viewer** role on the target GA4 property for the service account email.
- **Privacy & PII Boundary:**
  - Only aggregated, anonymous daily metrics (sessions, engaged sessions, page views, channel groupings, device categories, coarse city-level geography, and key event counts) may be fetched from GA4.
  - Never send names, phone numbers, email addresses, or medical details to GA4. Website enquiry forms must continue posting directly to the CRM ingestion path.

---

## 3. WhatsApp Business Platform Cloud API & Webhooks

- **Target APIs:** Meta WhatsApp Cloud API (`POST /{phone_number_id}/messages`) and `messages` / `statuses` webhooks.
- **Required Credentials (Secret Store — do NOT commit):**
  - `WHATSAPP_CLOUD_API_TOKEN` (System User permanent token)
  - `WHATSAPP_APP_SECRET` (for webhook `X-Hub-Signature-256` verification)
  - `WHATSAPP_WEBHOOK_VERIFY_TOKEN`
  - Per-hospital `waba_id` and `phone_number_id`.
- **Required Permissions / Scopes:**
  - `whatsapp_business_messaging`
  - `whatsapp_business_management`
- **Operational Guardrails:**
  - Map incoming `wamid` to `ConversationMessage.external_message_id` for duplicate-safe webhook handling.
  - Keep human-in-the-loop approval enabled for AI-assisted drafts (`approved=True` server check) and enforce template messages outside the 24-hour customer service window.
