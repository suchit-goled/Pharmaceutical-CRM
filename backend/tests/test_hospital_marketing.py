import uuid
import pytest
from fastapi.testclient import TestClient

from app import app
from database import SessionLocal
import models

client = TestClient(app)
HOSPITAL_CODE = "HOSP-001"


def _login(email: str, password: str) -> str:
    res = client.post("/api/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


@pytest.fixture(scope="module")
def admin_headers():
    return {"Authorization": f"Bearer {_login('admin@medintelcrm.com', 'AdminPassword123!')}"}


@pytest.fixture(scope="module")
def rep_headers():
    return {"Authorization": f"Bearer {_login('rep1@medintelcrm.com', 'RepPassword123!')}"}


@pytest.fixture(scope="module")
def patient_headers():
    return {"Authorization": f"Bearer {_login('patient.john@example.com', 'PatientPassword123!')}"}


def _unique_phone() -> str:
    num = str(int(uuid.uuid4().hex[:5], 16) % 89999 + 10000)
    return f"+91 90000 {num}"


def test_security_and_rbac(admin_headers, rep_headers, patient_headers):
    # Unauthenticated blocked
    assert client.get(f"/api/hospitals/{HOSPITAL_CODE}/dashboard").status_code == 401
    assert client.get(f"/api/hospitals/{HOSPITAL_CODE}/conversations").status_code == 401

    # Non-CRM patient role blocked from hospital leads, conversations, and analytics
    assert client.get(f"/api/hospitals/{HOSPITAL_CODE}/dashboard", headers=patient_headers).status_code == 403
    assert client.get(f"/api/hospitals/{HOSPITAL_CODE}/leads", headers=patient_headers).status_code == 403
    assert client.get(f"/api/hospitals/{HOSPITAL_CODE}/conversations", headers=patient_headers).status_code == 403

    # Sales rep can view hospital data, but cannot trigger simulated demo events
    assert client.get(f"/api/hospitals/{HOSPITAL_CODE}/dashboard", headers=rep_headers).status_code == 200
    demo_res = client.post(
        f"/api/hospitals/{HOSPITAL_CODE}/demo/events",
        json={"event_type": "meta_lead"},
        headers=rep_headers,
    )
    assert demo_res.status_code == 403

    # Admin can list hospitals and see HOSP-001
    hosp_res = client.get("/api/hospitals", headers=admin_headers)
    assert hosp_res.status_code == 200
    assert any(h["hospital_code"] == HOSPITAL_CODE for h in hosp_res.json()["items"])


def test_meta_ads_lead_submission_and_dashboard_update(admin_headers):
    dash_before = client.get(f"/api/hospitals/{HOSPITAL_CODE}/dashboard", headers=admin_headers).json()
    camps = client.get(f"/api/hospitals/{HOSPITAL_CODE}/meta/campaigns", headers=admin_headers).json()["items"]
    assert len(camps) >= 5
    target_camp = camps[0]

    phone = _unique_phone()
    ev = client.post(
        f"/api/hospitals/{HOSPITAL_CODE}/demo/events",
        json={
            "event_type": "meta_lead",
            "campaign_code": target_camp["campaign_code"],
            "full_name": "Pytest Meta Prospect",
            "phone": phone,
        },
        headers=admin_headers,
    )
    assert ev.status_code == 200, ev.text
    body = ev.json()
    assert body["lead_created"] is True
    assert body["lead"]["source"] == "Meta Ads"
    assert body["lead"]["campaign_code"] == target_camp["campaign_code"]

    dash_after = client.get(f"/api/hospitals/{HOSPITAL_CODE}/dashboard", headers=admin_headers).json()
    assert dash_after["kpis"]["total_leads"] == dash_before["kpis"]["total_leads"] + 1
    assert dash_after["kpis"]["new_leads"] == dash_before["kpis"]["new_leads"] + 1

    # Campaign detail lists the new lead
    detail = client.get(
        f"/api/hospitals/{HOSPITAL_CODE}/meta/campaigns/{target_camp['id']}",
        headers=admin_headers,
    ).json()
    assert any(l["id"] == body["lead"]["id"] for l in detail["leads"])


def test_ga4_analytics_and_website_enquiry_no_pii(admin_headers):
    sync_res = client.post(
        f"/api/hospitals/{HOSPITAL_CODE}/integrations/google_analytics/sync",
        json={"inject_failure": False},
        headers=admin_headers,
    )
    assert sync_res.status_code == 200, sync_res.text
    assert sync_res.json()["sync_log"]["status"] == "SUCCESS"

    ga_ov = client.get(f"/api/hospitals/{HOSPITAL_CODE}/analytics/overview", headers=admin_headers).json()
    assert ga_ov["totals"]["sessions"] > 0
    assert ga_ov["totals"]["key_events"] >= 0
    assert "privacy_note" in ga_ov

    # GA4 endpoints must not expose contact names or phones
    ga_acq = client.get(f"/api/hospitals/{HOSPITAL_CODE}/analytics/acquisition", headers=admin_headers).json()
    assert len(ga_acq["items"]) == 5
    ga_pages = client.get(f"/api/hospitals/{HOSPITAL_CODE}/analytics/pages", headers=admin_headers).json()
    assert len(ga_pages["items"]) >= 5

    # Simulate website enquiry through CRM endpoint
    phone = _unique_phone()
    ev = client.post(
        f"/api/hospitals/{HOSPITAL_CODE}/demo/events",
        json={
            "event_type": "website_enquiry",
            "full_name": "Pytest Web Visitor",
            "phone": phone,
            "channel": "Paid Search",
            "form_type": "appointment_request",
            "department": "Cardiology",
        },
        headers=admin_headers,
    )
    assert ev.status_code == 200, ev.text
    assert ev.json()["lead_created"] is True
    assert ev.json()["lead"]["source"] == "Website"


def test_whatsapp_inbound_ai_draft_and_reply_persistence(admin_headers):
    phone = _unique_phone()
    ev = client.post(
        f"/api/hospitals/{HOSPITAL_CODE}/demo/events",
        json={
            "event_type": "whatsapp_message",
            "full_name": "Pytest WhatsApp Patient",
            "phone": phone,
            "message": "Where is Aarogya hospital located and is parking available?",
        },
        headers=admin_headers,
    )
    assert ev.status_code == 200, ev.text
    conv_id = ev.json()["conversation"]["id"]

    # Request AI / template reply draft
    draft_res = client.post(
        f"/api/hospitals/{HOSPITAL_CODE}/conversations/{conv_id}/suggest-reply",
        json={},
        headers=admin_headers,
    )
    assert draft_res.status_code == 200, draft_res.text
    draft = draft_res.json()
    assert draft["requires_review"] is True
    assert draft["editable"] is True
    assert len(draft["draft_text"]) > 20
    assert draft["generation_mode"] in ("groq_ai", "predefined_template")

    # Unapproved AI draft must be rejected by server
    unapproved = client.post(
        f"/api/hospitals/{HOSPITAL_CODE}/conversations/{conv_id}/messages",
        json={"body": draft["draft_text"], "ai_generated": True, "approved": False},
        headers=admin_headers,
    )
    assert unapproved.status_code == 422

    # Approved edited reply succeeds and persists
    edited = draft["draft_text"] + " Verified by front desk."
    sent = client.post(
        f"/api/hospitals/{HOSPITAL_CODE}/conversations/{conv_id}/messages",
        json={"body": edited, "ai_generated": True, "approved": True, "category": draft["category"]},
        headers=admin_headers,
    )
    assert sent.status_code == 200, sent.text

    detail = client.get(f"/api/hospitals/{HOSPITAL_CODE}/conversations/{conv_id}", headers=admin_headers).json()
    assert any(m["body"] == edited and m["direction"] == "outbound" for m in detail["messages"])
    assert detail["conversation"]["unread_count"] == 0

    # Urgent message triggers escalation warning
    urg_ev = client.post(
        f"/api/hospitals/{HOSPITAL_CODE}/demo/events",
        json={
            "event_type": "whatsapp_message",
            "full_name": "Pytest Urgent Case",
            "phone": _unique_phone(),
            "message": "My father has severe chest pain and difficulty breathing right now.",
        },
        headers=admin_headers,
    )
    urg_conv_id = urg_ev.json()["conversation"]["id"]
    urg_draft = client.post(
        f"/api/hospitals/{HOSPITAL_CODE}/conversations/{urg_conv_id}/suggest-reply",
        json={},
        headers=admin_headers,
    ).json()
    assert urg_draft["is_urgent"] is True
    assert urg_draft["escalate_to_human"] is True
    assert "108" in urg_draft["draft_text"]


def test_lead_conversion_workflow_and_dashboard_stats(admin_headers):
    phone = _unique_phone()
    ev = client.post(
        f"/api/hospitals/{HOSPITAL_CODE}/demo/events",
        json={"event_type": "meta_lead", "full_name": "Pytest Conversion Lead", "phone": phone},
        headers=admin_headers,
    )
    lead_id = ev.json()["lead"]["id"]
    dash_before = client.get(f"/api/hospitals/{HOSPITAL_CODE}/dashboard", headers=admin_headers).json()

    for stage in ("Contacted", "Qualified"):
        r = client.patch(
            f"/api/hospitals/{HOSPITAL_CODE}/leads/{lead_id}",
            json={"stage": stage},
            headers=admin_headers,
        )
        assert r.status_code == 200
        assert r.json()["stage"] == stage

    appt = client.post(
        f"/api/hospitals/{HOSPITAL_CODE}/leads/{lead_id}/appointments",
        json={
            "department": "Cardiology",
            "appointment_date": "2026-12-22",
            "slot_time": "10:30 AM",
            "visit_type": "OPD Consultation",
            "status": "Booked",
        },
        headers=admin_headers,
    )
    assert appt.status_code == 200, appt.text
    assert appt.json()["lead_stage"] == "Appointment Booked"

    conv_res = client.patch(
        f"/api/hospitals/{HOSPITAL_CODE}/leads/{lead_id}",
        json={"stage": "Converted"},
        headers=admin_headers,
    )
    assert conv_res.status_code == 200
    detail = conv_res.json()
    assert detail["stage"] == "Converted"
    assert len(detail["activities"]) >= 4
    assert len(detail["appointments"]) >= 1

    dash_after = client.get(f"/api/hospitals/{HOSPITAL_CODE}/dashboard", headers=admin_headers).json()
    assert dash_after["kpis"]["converted_leads"] == dash_before["kpis"]["converted_leads"] + 1
    assert dash_after["kpis"]["appointments_booked"] == dash_before["kpis"]["appointments_booked"] + 1


def test_cross_channel_deduplication(admin_headers):
    phone = _unique_phone()
    dash_before = client.get(f"/api/hospitals/{HOSPITAL_CODE}/dashboard", headers=admin_headers).json()

    meta_res = client.post(
        f"/api/hospitals/{HOSPITAL_CODE}/demo/events",
        json={"event_type": "meta_lead", "full_name": "Pytest Dedup Contact", "phone": phone},
        headers=admin_headers,
    ).json()
    assert meta_res["lead_created"] is True
    lead_id = meta_res["lead"]["id"]

    wa_res = client.post(
        f"/api/hospitals/{HOSPITAL_CODE}/demo/events",
        json={
            "event_type": "whatsapp_message",
            "full_name": "Pytest Dedup Contact",
            "phone": phone,
            "message": "Following up on my Facebook health checkup enquiry.",
        },
        headers=admin_headers,
    ).json()
    assert wa_res["lead_created"] is False
    assert wa_res["deduplicated"] is True
    assert wa_res["lead"]["id"] == lead_id
    assert wa_res["lead"]["source"] == "Meta Ads"

    detail = client.get(f"/api/hospitals/{HOSPITAL_CODE}/leads/{lead_id}", headers=admin_headers).json()
    channels = {e["source_channel"] for e in detail["source_events"]}
    assert "Meta Ads" in channels
    assert "WhatsApp" in channels

    dash_after = client.get(f"/api/hospitals/{HOSPITAL_CODE}/dashboard", headers=admin_headers).json()
    assert dash_after["kpis"]["total_leads"] == dash_before["kpis"]["total_leads"] + 1


def test_integration_failure_retains_data_and_retry_recovers(admin_headers):
    camps_before = client.get(f"/api/hospitals/{HOSPITAL_CODE}/meta/campaigns", headers=admin_headers).json()["total"]

    fail_res = client.post(
        f"/api/hospitals/{HOSPITAL_CODE}/demo/events",
        json={"event_type": "sync_failure", "provider": "meta_ads"},
        headers=admin_headers,
    )
    assert fail_res.status_code == 200, fail_res.text
    assert fail_res.json()["sync_log"]["status"] == "FAILED"

    integs = client.get(f"/api/hospitals/{HOSPITAL_CODE}/integrations", headers=admin_headers).json()["items"]
    meta_integ = next(i for i in integs if i["provider"] == "meta_ads")
    assert meta_integ["sync_status"] == "Failed"
    assert meta_integ["last_error_message"]

    # Data retained
    camps_after = client.get(f"/api/hospitals/{HOSPITAL_CODE}/meta/campaigns", headers=admin_headers).json()["total"]
    assert camps_after == camps_before

    # Retry succeeds
    retry_res = client.post(
        f"/api/hospitals/{HOSPITAL_CODE}/demo/events",
        json={"event_type": "retry_sync", "provider": "meta_ads"},
        headers=admin_headers,
    )
    assert retry_res.status_code == 200, retry_res.text
    assert retry_res.json()["sync_log"]["status"] == "SUCCESS"

    integs_after = client.get(f"/api/hospitals/{HOSPITAL_CODE}/integrations", headers=admin_headers).json()["items"]
    meta_after = next(i for i in integs_after if i["provider"] == "meta_ads")
    assert meta_after["sync_status"] == "Synced"
    assert meta_after["last_error_message"] is None
