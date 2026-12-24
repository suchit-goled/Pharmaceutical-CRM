"""
Business logic for hospital marketing analytics, communication and the unified lead pipeline.

Independent of data source: all platform data arrives through adapters (see adapters.py).
"""
import logging
import re
import uuid
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from typing import Dict, List, Optional, Tuple

from fastapi import HTTPException
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

import models
from .adapters import (
    GA4_CHANNELS, PROVIDER_GA4, PROVIDER_META, PROVIDER_WHATSAPP, PROVIDERS,
    IntegrationError, get_adapter,
)

logger = logging.getLogger("hospital_marketing.services")

STAGES = ["New", "Contacted", "Qualified", "Appointment Booked", "Converted", "Lost"]
FUNNEL_STAGES = ["New", "Contacted", "Qualified", "Appointment Booked", "Converted"]
QUALIFIED_STAGES = {"Qualified", "Appointment Booked", "Converted"}
SOURCES = ["Meta Ads", "Website", "WhatsApp"]
HOSPITAL_ROLES = ["ADMIN", "MEDICAL_DIRECTOR", "SALES_REP"]
DEMO_ROLES = ["ADMIN", "MEDICAL_DIRECTOR"]
APPOINTMENT_STATUSES = ["Requested", "Booked", "Confirmed", "Completed", "Cancelled"]

SOURCE_SCORES = {"Meta Ads": 55, "Website": 65, "WhatsApp": 60}


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def today() -> date:
    return utcnow().date()


def iso(dt) -> Optional[str]:
    if dt is None:
        return None
    if isinstance(dt, datetime):
        return dt.replace(microsecond=0).isoformat() + "Z"
    return dt.isoformat()


def pct(num, den) -> float:
    return round(num / den * 100, 2) if den else 0.0


def ratio(num, den) -> float:
    return round(num / den, 2) if den else 0.0


def normalize_phone(raw: str) -> str:
    digits = re.sub(r"\D", "", raw or "")
    if len(digits) == 10:
        digits = "91" + digits
    if len(digits) < 11 or len(digits) > 15:
        raise HTTPException(status_code=422, detail="A valid phone number (10 digits, optional country code) is required.")
    return "+" + digits


def format_phone(normalized: str) -> str:
    d = normalized.lstrip("+")
    if d.startswith("91") and len(d) == 12:
        return f"+91 {d[2:7]} {d[7:]}"
    return normalized


def normalize_email(raw: Optional[str]) -> Optional[str]:
    if not raw:
        return None
    raw = raw.strip().lower()
    if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", raw):
        return None
    return raw


def classify_web_channel(utm_source: Optional[str], utm_medium: Optional[str]) -> str:
    src = (utm_source or "").lower()
    med = (utm_medium or "").lower()
    if med in ("cpc", "ppc", "paid_search"):
        return "Paid Search"
    if med in ("paid_social", "paid-social", "social_paid") or (src in ("facebook", "instagram", "meta") and med != "organic"):
        return "Paid Social"
    if med == "organic":
        return "Organic Search"
    if med == "referral":
        return "Referral"
    return "Direct"


def get_hospital(db: Session, hospital_code: str) -> models.Hospital:
    hospital = db.query(models.Hospital).filter(models.Hospital.hospital_code == hospital_code).first()
    if not hospital:
        raise HTTPException(status_code=404, detail="Hospital not found")
    return hospital


def ensure_hospital_access(user: models.User, hospital: models.Hospital) -> None:
    """Server-side access rule. Hospital-scoped data is limited to CRM staff roles.
    Every query below additionally filters by hospital_id to prevent cross-hospital access."""
    if user.role not in HOSPITAL_ROLES:
        raise HTTPException(status_code=403, detail="Access denied: hospital lead and conversation data is restricted to CRM staff.")


def staff_query(db: Session):
    return db.query(models.User).filter(models.User.role.in_(HOSPITAL_ROLES), models.User.is_active == True)  # noqa: E712


def validate_staff(db: Session, user_id: Optional[int]) -> Optional[models.User]:
    if user_id is None:
        return None
    user = staff_query(db).filter(models.User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=422, detail="Assignee must be an active CRM staff member.")
    return user


def get_lead(db: Session, hospital_code: str, lead_id: int) -> models.Lead:
    lead = db.query(models.Lead).filter(models.Lead.id == lead_id, models.Lead.hospital_id == hospital_code).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")
    return lead


def get_conversation(db: Session, hospital_code: str, conversation_id: int) -> models.Conversation:
    conv = db.query(models.Conversation).filter(
        models.Conversation.id == conversation_id, models.Conversation.hospital_id == hospital_code
    ).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return conv


def actor_name(user: Optional[models.User]) -> str:
    return user.full_name if user else "System"


def record_activity(db: Session, lead: models.Lead, activity_type: str, title: str, description: str = None,
                    user: Optional[models.User] = None, metadata: dict = None, at: datetime = None,
                    actor: str = None) -> models.LeadActivity:
    act = models.LeadActivity(
        hospital_id=lead.hospital_id,
        lead_id=lead.id,
        actor_user_id=user.id if user else None,
        actor_name=actor or actor_name(user),
        activity_type=activity_type,
        title=title,
        description=description,
        metadata_json=metadata or {},
        created_at=at or utcnow(),
    )
    db.add(act)
    return act


def pick_assignee(db: Session, hospital_code: str) -> Optional[int]:
    staff_ids = [u.id for u in staff_query(db).filter(models.User.role == "SALES_REP").all()] or \
                [u.id for u in staff_query(db).all()]
    if not staff_ids:
        return None
    counts = dict(
        db.query(models.Lead.assigned_rep_id, func.count(models.Lead.id))
        .filter(models.Lead.hospital_id == hospital_code, models.Lead.stage.notin_(["Converted", "Lost"]))
        .group_by(models.Lead.assigned_rep_id).all()
    )
    return min(staff_ids, key=lambda uid: (counts.get(uid, 0), uid))


# ---------------------------------------------------------------------------
# Lead ingestion with de-duplication
# ---------------------------------------------------------------------------
def ingest_lead_event(
    db: Session,
    hospital_code: str,
    *,
    channel: str,
    event_type: str,
    external_event_id: str,
    full_name: str,
    phone: str,
    email: Optional[str] = None,
    campaign: Optional[models.MarketingCampaign] = None,
    department: Optional[str] = None,
    utm: Optional[dict] = None,
    summary: Optional[str] = None,
    metadata: Optional[dict] = None,
    occurred_at: Optional[datetime] = None,
    assigned_rep_id: Optional[int] = None,
    auto_assign: bool = True,
) -> Tuple[models.Lead, models.LeadSourceEvent, bool, bool]:
    """Create or match a CRM lead for an inbound event.

    Returns (lead, event, lead_created, duplicate_event).
    - Duplicate external_event_id => no changes (idempotent webhook processing).
    - Same synthetic person (normalized phone, then email) => same contact and same lead;
      the original acquisition source is kept and the new touch is stored as a LeadSourceEvent.
    """
    existing_evt = db.query(models.LeadSourceEvent).filter(
        models.LeadSourceEvent.external_event_id == external_event_id
    ).first()
    if existing_evt:
        return existing_evt.lead, existing_evt, False, True

    at = occurred_at or utcnow()
    utm = utm or {}
    norm_phone = normalize_phone(phone)
    norm_email = normalize_email(email)
    full_name = (full_name or "").strip()[:200] or "Unknown Contact"

    contact = db.query(models.Contact).filter(
        models.Contact.hospital_id == hospital_code, models.Contact.normalized_phone == norm_phone
    ).first()
    if not contact and norm_email:
        contact = db.query(models.Contact).filter(
            models.Contact.hospital_id == hospital_code, models.Contact.normalized_email == norm_email
        ).first()
    if not contact:
        contact = models.Contact(
            hospital_id=hospital_code,
            full_name=full_name,
            normalized_phone=norm_phone,
            phone_display=format_phone(norm_phone),
            normalized_email=norm_email,
            whatsapp_id=norm_phone.lstrip("+") if channel == "WhatsApp" else None,
            created_at=at,
            updated_at=at,
        )
        db.add(contact)
        db.flush()
    else:
        if channel == "WhatsApp" and not contact.whatsapp_id:
            contact.whatsapp_id = norm_phone.lstrip("+")
        if norm_email and not contact.normalized_email:
            contact.normalized_email = norm_email

    lead = db.query(models.Lead).filter(
        models.Lead.hospital_id == hospital_code, models.Lead.contact_id == contact.id
    ).order_by(models.Lead.id.asc()).first()
    created = lead is None

    if created:
        if assigned_rep_id is None and auto_assign:
            assigned_rep_id = pick_assignee(db, hospital_code)
        lead = models.Lead(
            contact_name=contact.full_name,
            organization_name=None,
            email=contact.normalized_email,
            phone=contact.phone_display,
            specialty=department or (campaign.department if campaign else None),
            assigned_rep_id=assigned_rep_id,
            stage="New",
            lead_score=SOURCE_SCORES.get(channel, 50),
            source=channel,
            hospital_id=hospital_code,
            contact_id=contact.id,
            campaign_id=campaign.id if campaign else None,
            utm_source=utm.get("utm_source"),
            utm_medium=utm.get("utm_medium"),
            utm_campaign=utm.get("utm_campaign") or (campaign.utm_campaign if campaign else None),
            last_interaction_at=at,
            created_at=at,
            updated_at=at,
        )
        db.add(lead)
        db.flush()
        lead.lead_code = f"LEAD-{lead.id:05d}"
        record_activity(
            db, lead, "lead_created", f"Lead created from {channel}",
            summary, at=at, actor=f"{channel} (simulated)",
            metadata={"channel": channel, "campaign": campaign.name if campaign else None},
        )
        if assigned_rep_id:
            assignee = db.query(models.User).filter(models.User.id == assigned_rep_id).first()
            record_activity(db, lead, "assignment", f"Assigned to {assignee.full_name if assignee else 'staff'}",
                            at=at, actor="Auto-assignment")
    else:
        if not lead.last_interaction_at or at > lead.last_interaction_at:
            lead.last_interaction_at = at
        lead.updated_at = max(lead.updated_at or at, at)
        record_activity(
            db, lead, "source_interaction", f"Additional interaction via {channel}",
            (summary or "") + (" (matched existing contact — no duplicate lead created)"),
            at=at, actor=f"{channel} (simulated)",
            metadata={"channel": channel, "original_source": lead.source},
        )

    event = models.LeadSourceEvent(
        hospital_id=hospital_code,
        lead_id=lead.id,
        contact_id=contact.id,
        campaign_id=campaign.id if campaign else None,
        external_event_id=external_event_id,
        source_channel=channel,
        event_type=event_type,
        is_original_source=created,
        utm_source=utm.get("utm_source"),
        utm_medium=utm.get("utm_medium"),
        utm_campaign=utm.get("utm_campaign") or (campaign.utm_campaign if campaign else None),
        enquiry_summary=summary,
        metadata_json=metadata or {},
        recorded_at=at,
    )
    db.add(event)
    db.flush()
    return lead, event, created, False


def _upsert_campaign_metric(db: Session, campaign: models.MarketingCampaign, metric_date: date) -> models.CampaignDailyMetric:
    row = db.query(models.CampaignDailyMetric).filter(
        models.CampaignDailyMetric.campaign_id == campaign.id,
        models.CampaignDailyMetric.metric_date == metric_date,
    ).first()
    if not row:
        row = models.CampaignDailyMetric(
            hospital_id=campaign.hospital_id, campaign_id=campaign.id, metric_date=metric_date,
            spend_inr=0.0, impressions=0, reach=0, clicks=0, leads_count=0,
        )
        db.add(row)
        db.flush()
    return row


def _meta_form_events_on(db: Session, campaign_id: int, metric_date: date) -> int:
    start = datetime.combine(metric_date, datetime.min.time())
    return db.query(func.count(models.LeadSourceEvent.id)).filter(
        models.LeadSourceEvent.campaign_id == campaign_id,
        models.LeadSourceEvent.source_channel == "Meta Ads",
        models.LeadSourceEvent.recorded_at >= start,
        models.LeadSourceEvent.recorded_at < start + timedelta(days=1),
    ).scalar() or 0


def _website_form_events_on(db: Session, hospital_code: str, metric_date: date) -> Dict[str, Dict[str, int]]:
    start = datetime.combine(metric_date, datetime.min.time())
    events = db.query(models.LeadSourceEvent).filter(
        models.LeadSourceEvent.hospital_id == hospital_code,
        models.LeadSourceEvent.source_channel == "Website",
        models.LeadSourceEvent.recorded_at >= start,
        models.LeadSourceEvent.recorded_at < start + timedelta(days=1),
    ).all()
    out = {"appointment_request": 0, "contact_enquiry": 0, "by_channel": defaultdict(int)}
    for e in events:
        if e.event_type == "appointment_request":
            out["appointment_request"] += 1
        else:
            out["contact_enquiry"] += 1
        out["by_channel"][classify_web_channel(e.utm_source, e.utm_medium)] += 1
    return out


def _upsert_website_day(db: Session, hospital_code: str, metric_date: date) -> models.WebsiteDailyAnalytics:
    row = db.query(models.WebsiteDailyAnalytics).filter(
        models.WebsiteDailyAnalytics.hospital_id == hospital_code,
        models.WebsiteDailyAnalytics.metric_date == metric_date,
    ).first()
    if not row:
        row = models.WebsiteDailyAnalytics(
            hospital_id=hospital_code, metric_date=metric_date, active_users=0, new_users=0, sessions=0,
            engaged_sessions=0, avg_engagement_time_sec=0.0, page_views=0, appointment_form_submissions=0,
            contact_form_submissions=0, whatsapp_button_clicks=0, landing_pages_json=[], device_categories_json={},
            geo_distribution_json={}, key_events_json={},
        )
        db.add(row)
        db.flush()
    return row


def _upsert_acquisition(db: Session, hospital_code: str, metric_date: date, channel: str) -> models.WebsiteAcquisitionMetric:
    row = db.query(models.WebsiteAcquisitionMetric).filter(
        models.WebsiteAcquisitionMetric.hospital_id == hospital_code,
        models.WebsiteAcquisitionMetric.metric_date == metric_date,
        models.WebsiteAcquisitionMetric.channel == channel,
    ).first()
    if not row:
        row = models.WebsiteAcquisitionMetric(
            hospital_id=hospital_code, metric_date=metric_date, channel=channel, source_medium=None,
            active_users=0, new_users=0, sessions=0, engaged_sessions=0, key_events=0, form_submissions=0,
        )
        db.add(row)
        db.flush()
    return row


def _refresh_website_event_counts(db: Session, hospital_code: str, metric_date: date) -> None:
    """Website form counts are always derived from the CRM ingestion records so analytics totals
    match lead records exactly."""
    counts = _website_form_events_on(db, hospital_code, metric_date)
    day = _upsert_website_day(db, hospital_code, metric_date)
    day.appointment_form_submissions = counts["appointment_request"]
    day.contact_form_submissions = counts["contact_enquiry"]
    day.key_events_json = {
        "appointment_form_submit": day.appointment_form_submissions,
        "contact_form_submit": day.contact_form_submissions,
        "whatsapp_click": day.whatsapp_button_clicks or 0,
    }
    for ch in GA4_CHANNELS:
        acq = _upsert_acquisition(db, hospital_code, metric_date, ch)
        acq.form_submissions = counts["by_channel"].get(ch, 0)
        acq.key_events = acq.form_submissions + int(round((day.whatsapp_button_clicks or 0) * (acq.sessions / day.sessions))) if day.sessions else acq.form_submissions


# ---------------------------------------------------------------------------
# Simulated inbound events
# ---------------------------------------------------------------------------
def _integration(db: Session, hospital_code: str, provider: str) -> models.HospitalIntegration:
    integ = db.query(models.HospitalIntegration).filter(
        models.HospitalIntegration.hospital_id == hospital_code,
        models.HospitalIntegration.provider == provider,
    ).first()
    if not integ:
        raise HTTPException(status_code=404, detail=f"Integration '{provider}' is not configured for this hospital.")
    return integ


def _adapter(db: Session, hospital_code: str, provider: str):
    integ = _integration(db, hospital_code, provider)
    return get_adapter(provider, hospital_code, integ.integration_mode, integ.config_json)


def campaign_payload(c: models.MarketingCampaign) -> dict:
    return {
        "campaign_code": c.campaign_code, "daily_budget_inr": c.daily_budget_inr,
        "department": c.department, "lead_form_name": c.lead_form_name,
    }


def process_meta_lead(db: Session, hospital_code: str, payload: dict, occurred_at: datetime = None,
                      assigned_rep_id: Optional[int] = None) -> dict:
    campaign = db.query(models.MarketingCampaign).filter(
        models.MarketingCampaign.hospital_id == hospital_code,
        models.MarketingCampaign.campaign_code == payload["campaign_id"],
    ).first()
    if not campaign:
        raise HTTPException(status_code=422, detail="Lead form references an unknown campaign.")
    fd = payload["field_data"]
    at = occurred_at or utcnow()
    lead, event, created, dup = ingest_lead_event(
        db, hospital_code,
        channel="Meta Ads", event_type="lead_form_submission",
        external_event_id=f"meta_leadgen:{payload['leadgen_id']}",
        full_name=fd["full_name"], phone=fd["phone_number"], email=fd.get("email"),
        campaign=campaign, department=fd.get("department"),
        utm={"utm_source": "facebook", "utm_medium": "paid_social", "utm_campaign": campaign.utm_campaign},
        summary=f"{payload.get('form_name')}: {fd.get('department')} enquiry, prefers {fd.get('preferred_time', 'any time')}",
        metadata={"form_name": payload.get("form_name"), "preferred_time": fd.get("preferred_time")},
        occurred_at=at, assigned_rep_id=assigned_rep_id,
    )
    if not dup:
        row = _upsert_campaign_metric(db, campaign, at.date())
        row.leads_count = _meta_form_events_on(db, campaign.id, at.date())
    return {"lead": lead, "event": event, "lead_created": created, "duplicate_event": dup, "campaign": campaign}


def process_website_enquiry(db: Session, hospital_code: str, payload: dict, occurred_at: datetime = None,
                            assigned_rep_id: Optional[int] = None, refresh_counts: bool = True) -> dict:
    at = occurred_at or utcnow()
    form_type = payload.get("form_type") if payload.get("form_type") in ("appointment_request", "contact_enquiry") else "contact_enquiry"
    channel = classify_web_channel(payload.get("utm_source"), payload.get("utm_medium"))
    lead, event, created, dup = ingest_lead_event(
        db, hospital_code,
        channel="Website", event_type=form_type,
        external_event_id=f"web_form:{payload['submission_id']}",
        full_name=payload["full_name"], phone=payload["phone"], email=payload.get("email"),
        department=payload.get("department"),
        utm={k: payload.get(k) for k in ("utm_source", "utm_medium", "utm_campaign")},
        summary=f"Website {form_type.replace('_', ' ')} ({payload.get('department')}): {payload.get('message', '')[:200]}",
        metadata={"landing_page": payload.get("landing_page"), "ga4_channel": channel},
        occurred_at=at, assigned_rep_id=assigned_rep_id,
    )
    if not dup and refresh_counts:
        _refresh_website_event_counts(db, hospital_code, at.date())
    return {"lead": lead, "event": event, "lead_created": created, "duplicate_event": dup, "channel": channel}


def receive_whatsapp_message(db: Session, hospital_code: str, payload: dict, occurred_at: datetime = None,
                             assigned_rep_id: Optional[int] = None, category: Optional[str] = None) -> dict:
    from .ai_reply import classify_enquiry

    existing = db.query(models.ConversationMessage).filter(
        models.ConversationMessage.external_message_id == payload["wa_message_id"]
    ).first()
    if existing:
        conv = existing.conversation
        return {"conversation": conv, "message": existing, "lead": conv.lead, "conversation_created": False,
                "lead_created": False, "duplicate_event": True}

    at = occurred_at or utcnow()
    text = (payload.get("text") or "").strip()[:2000]
    if not text:
        raise HTTPException(status_code=422, detail="Message text is required.")
    norm_phone = normalize_phone(payload["from"])
    category = category or classify_enquiry(text)

    contact = db.query(models.Contact).filter(
        models.Contact.hospital_id == hospital_code, models.Contact.normalized_phone == norm_phone
    ).first()
    conv = None
    if contact:
        conv = db.query(models.Conversation).filter(
            models.Conversation.hospital_id == hospital_code,
            models.Conversation.contact_id == contact.id,
            models.Conversation.channel == "whatsapp",
        ).order_by(models.Conversation.last_message_at.desc()).first()

    conversation_created = False
    lead_created = False
    lead = conv.lead if conv else None
    if conv is None or lead is None:
        lead, _evt, lead_created, _dup = ingest_lead_event(
            db, hospital_code,
            channel="WhatsApp", event_type="whatsapp_conversation_started",
            external_event_id=f"wa_first_message:{payload['wa_message_id']}",
            full_name=payload.get("profile_name") or "WhatsApp Contact", phone=payload["from"],
            summary=f"WhatsApp enquiry ({category.replace('_', ' ')}): {text[:200]}",
            metadata={"category": category}, occurred_at=at, assigned_rep_id=assigned_rep_id,
        )
        contact = db.query(models.Contact).filter(models.Contact.id == lead.contact_id).first()
    if conv is None:
        conv = models.Conversation(
            conversation_code=f"CONV-{uuid.uuid4().hex[:8].upper()}",
            hospital_id=hospital_code,
            contact_id=contact.id,
            lead_id=lead.id,
            channel="whatsapp",
            external_thread_id=f"wa_thread:{hospital_code}:{norm_phone}",
            status="open",
            assigned_to_id=lead.assigned_rep_id,
            unread_count=0,
            first_inbound_at=at,
            last_message_at=at,
            created_at=at,
            updated_at=at,
        )
        db.add(conv)
        db.flush()
        conversation_created = True
    elif conv.lead_id is None:
        conv.lead_id = lead.id

    if conv.status == "closed":
        conv.status = "open"
        record_activity(db, lead, "conversation", "WhatsApp conversation reopened by new inbound message", at=at,
                        actor="WhatsApp (simulated)")

    # Contact replied => previous outbound messages have been read (simulated read receipt).
    db.query(models.ConversationMessage).filter(
        models.ConversationMessage.conversation_id == conv.id,
        models.ConversationMessage.direction == "outbound",
        models.ConversationMessage.delivery_status.in_(["sent", "delivered"]),
    ).update({models.ConversationMessage.delivery_status: "read"}, synchronize_session=False)

    msg = models.ConversationMessage(
        hospital_id=hospital_code,
        conversation_id=conv.id,
        external_message_id=payload["wa_message_id"],
        direction="inbound",
        sender_type="contact",
        sender_name=contact.full_name,
        body=text,
        delivery_status="received",
        inquiry_category=category,
        sent_at=at,
    )
    db.add(msg)
    conv.unread_count = (conv.unread_count or 0) + 1
    conv.last_message_preview = text[:500]
    conv.last_message_at = at
    conv.updated_at = at
    if not conv.first_inbound_at:
        conv.first_inbound_at = at
    lead.last_interaction_at = at
    if not conversation_created and not lead_created:
        record_activity(db, lead, "whatsapp_inbound", "WhatsApp message received", text[:300], at=at,
                        actor="WhatsApp (simulated)", metadata={"category": category})
    db.flush()
    return {"conversation": conv, "message": msg, "lead": lead, "conversation_created": conversation_created,
            "lead_created": lead_created, "duplicate_event": False}


# ---------------------------------------------------------------------------
# Conversation actions
# ---------------------------------------------------------------------------
def send_reply(db: Session, hospital_code: str, conv: models.Conversation, user: models.User, body: str,
               ai_generated: bool = False, approved: bool = False, category: Optional[str] = None,
               at: datetime = None) -> models.ConversationMessage:
    body = (body or "").strip()
    if not body:
        raise HTTPException(status_code=422, detail="Reply text cannot be empty.")
    if len(body) > 2000:
        raise HTTPException(status_code=422, detail="Reply text exceeds 2000 characters.")
    if ai_generated and not approved:
        raise HTTPException(status_code=422, detail="AI-assisted drafts must be reviewed and approved by an employee before sending.")
    if conv.status == "closed":
        raise HTTPException(status_code=409, detail="This conversation is closed. Reopen it before replying.")

    at = at or utcnow()
    adapter = _adapter(db, hospital_code, PROVIDER_WHATSAPP)
    result = adapter.send_message(conv.contact.normalized_phone if conv.contact else "", body)
    msg = models.ConversationMessage(
        hospital_id=hospital_code,
        conversation_id=conv.id,
        external_message_id=result["external_message_id"],
        direction="outbound",
        sender_type="employee",
        sender_user_id=user.id if user else None,
        sender_name=user.full_name if user else "Aarogya Patient Desk",
        body=body,
        delivery_status=result["status"],
        ai_generated_draft=bool(ai_generated),
        inquiry_category=category,
        sent_at=at,
    )
    db.add(msg)
    conv.unread_count = 0
    conv.last_message_preview = body[:500]
    conv.last_message_at = at
    conv.updated_at = at
    if conv.first_response_at is None and conv.first_inbound_at:
        conv.first_response_at = at
        conv.first_response_seconds = max(0, int((at - conv.first_inbound_at).total_seconds()))
    if conv.assigned_to_id is None and user:
        conv.assigned_to_id = user.id

    lead = conv.lead
    if lead:
        lead.last_interaction_at = at
        record_activity(db, lead, "whatsapp_outbound",
                        "WhatsApp reply sent (simulated)" + (" — AI-assisted draft approved by employee" if ai_generated else ""),
                        body[:300], user=user, at=at)
        if lead.stage == "New":
            change_stage(db, lead, "Contacted", user, at=at, reason="Auto-updated after first reply")
    db.flush()
    return msg


def change_stage(db: Session, lead: models.Lead, new_stage: str, user: Optional[models.User], at: datetime = None,
                 reason: Optional[str] = None) -> bool:
    if new_stage not in STAGES:
        raise HTTPException(status_code=422, detail=f"Invalid stage. Allowed: {', '.join(STAGES)}")
    if lead.stage == new_stage:
        return False
    at = at or utcnow()
    old = lead.stage
    lead.stage = new_stage
    lead.updated_at = at
    if new_stage == "Converted":
        lead.lead_score = max(lead.lead_score or 0, 90)
    elif new_stage == "Qualified":
        lead.lead_score = max(lead.lead_score or 0, 75)
    record_activity(db, lead, "stage_change", f"Stage changed: {old} → {new_stage}", reason, user=user, at=at,
                    metadata={"from": old, "to": new_stage})
    return True


def assign_lead(db: Session, lead: models.Lead, assignee_id: Optional[int], user: models.User) -> None:
    assignee = validate_staff(db, assignee_id)
    if lead.assigned_rep_id == assignee_id:
        return
    lead.assigned_rep_id = assignee_id
    lead.updated_at = utcnow()
    record_activity(db, lead, "assignment",
                    f"Assigned to {assignee.full_name}" if assignee else "Unassigned", user=user)


def add_note(db: Session, lead: models.Lead, note: str, user: models.User) -> models.LeadActivity:
    note = (note or "").strip()
    if not note:
        raise HTTPException(status_code=422, detail="Note cannot be empty.")
    if len(note) > 2000:
        raise HTTPException(status_code=422, detail="Note exceeds 2000 characters.")
    stamp = utcnow().strftime("%Y-%m-%d %H:%M UTC")
    lead.notes = ((lead.notes + "\n") if lead.notes else "") + f"[{stamp}] {user.full_name}: {note}"
    return record_activity(db, lead, "note", "Internal note added", note, user=user)


def _refresh_follow_up_date(db: Session, lead: models.Lead) -> None:
    nxt = db.query(func.min(models.FollowUp.due_date)).filter(
        models.FollowUp.lead_id == lead.id, models.FollowUp.status == "Pending"
    ).scalar()
    lead.follow_up_date = nxt


def create_follow_up(db: Session, lead: models.Lead, user: models.User, title: str, due_date: date,
                     due_time: str = "11:00 AM", notes: str = None, priority: str = "Medium",
                     assigned_to_id: Optional[int] = None, at: datetime = None) -> models.FollowUp:
    if not title or not title.strip():
        raise HTTPException(status_code=422, detail="Follow-up title is required.")
    if priority not in ("High", "Medium", "Low"):
        raise HTTPException(status_code=422, detail="Priority must be High, Medium or Low.")
    if assigned_to_id is not None:
        validate_staff(db, assigned_to_id)
    fu = models.FollowUp(
        hospital_id=lead.hospital_id, lead_id=lead.id,
        assigned_to_id=assigned_to_id or lead.assigned_rep_id or (user.id if user else None),
        created_by_id=user.id if user else None,
        title=title.strip()[:250], notes=notes, due_date=due_date, due_time=due_time or "11:00 AM",
        priority=priority, status="Pending", created_at=at or utcnow(),
    )
    db.add(fu)
    db.flush()
    _refresh_follow_up_date(db, lead)
    record_activity(db, lead, "follow_up", f"Follow-up scheduled for {due_date.isoformat()} {fu.due_time}",
                    title, user=user, at=at, metadata={"follow_up_id": fu.id})
    return fu


def update_follow_up(db: Session, fu: models.FollowUp, status: str, user: models.User) -> models.FollowUp:
    if status not in ("Pending", "Completed", "Cancelled"):
        raise HTTPException(status_code=422, detail="Invalid follow-up status.")
    fu.status = status
    fu.completed_at = utcnow() if status == "Completed" else None
    _refresh_follow_up_date(db, fu.lead)
    record_activity(db, fu.lead, "follow_up", f"Follow-up marked {status.lower()}", fu.title, user=user)
    return fu


def create_appointment(db: Session, lead: models.Lead, user: Optional[models.User], department: str,
                       appointment_date: date, slot_time: str, visit_type: str = "OPD Consultation",
                       status: str = "Booked", notes: str = None, at: datetime = None) -> models.LeadAppointment:
    if status not in APPOINTMENT_STATUSES:
        raise HTTPException(status_code=422, detail=f"Invalid appointment status. Allowed: {', '.join(APPOINTMENT_STATUSES)}")
    if not department or not slot_time:
        raise HTTPException(status_code=422, detail="Department and slot time are required.")
    at = at or utcnow()
    appt = models.LeadAppointment(
        appointment_ref=f"APT-{appointment_date.strftime('%y%m%d')}-{uuid.uuid4().hex[:5].upper()}",
        hospital_id=lead.hospital_id, lead_id=lead.id, contact_id=lead.contact_id,
        department=department[:120], appointment_date=appointment_date, slot_time=slot_time[:40],
        visit_type=visit_type or "OPD Consultation", status=status, notes=notes,
        created_by_id=user.id if user else None, created_at=at, updated_at=at,
    )
    db.add(appt)
    db.flush()
    lead.appointment_reference = appt.appointment_ref
    lead.last_interaction_at = at
    verb = "Appointment request recorded" if status == "Requested" else "Appointment booked"
    record_activity(db, lead, "appointment", f"{verb}: {department} on {appointment_date.isoformat()} {slot_time}",
                    notes, user=user, at=at, metadata={"appointment_ref": appt.appointment_ref, "status": status})
    if status in ("Booked", "Confirmed") and lead.stage in ("New", "Contacted", "Qualified"):
        change_stage(db, lead, "Appointment Booked", user, at=at, reason=f"Appointment {appt.appointment_ref}")
    return appt


# ---------------------------------------------------------------------------
# Synchronisation orchestration
# ---------------------------------------------------------------------------
def _sync_meta(db: Session, hospital_code: str, adapter) -> Tuple[int, str]:
    end = today()
    start = end - timedelta(days=29)
    processed = 0
    campaigns = db.query(models.MarketingCampaign).filter(models.MarketingCampaign.hospital_id == hospital_code).all()
    for c in campaigns:
        c_start = max(c.start_date, start)
        c_end = min(c.end_date or end, end)
        if c.status == "Paused":
            c_end = min(c_end, (c.updated_at.date() if c.updated_at else end))
        existing = {r.metric_date: r for r in db.query(models.CampaignDailyMetric).filter(
            models.CampaignDailyMetric.campaign_id == c.id,
            models.CampaignDailyMetric.metric_date >= c_start,
        ).all()}
        d = c_start
        while d <= c_end:
            row = existing.get(d)
            needs_fetch = row is None or d == end or (row.spend_inr or 0) == 0
            if needs_fetch:
                insights = adapter.fetch_daily_insights(campaign_payload(c), d)
                if d == end:  # today's numbers are partial (pro-rated by UTC hour)
                    frac = max(0.05, min(1.0, utcnow().hour / 24 + 0.05))
                    insights = {k: (round(v * frac, 2) if isinstance(v, float) else int(v * frac)) if k in ("spend", "impressions", "reach", "clicks") else v
                                for k, v in insights.items()}
                row = row or _upsert_campaign_metric(db, c, d)
                row.spend_inr = insights["spend"]
                row.impressions = insights["impressions"]
                row.reach = insights["reach"]
                row.clicks = insights["clicks"]
                row.leads_count = _meta_form_events_on(db, c.id, d)
                processed += 1
            d += timedelta(days=1)
    return processed, f"Imported {processed} daily insight rows for {len(campaigns)} campaigns (simulated Meta Marketing API)."


def _sync_ga4(db: Session, hospital_code: str, adapter) -> Tuple[int, str]:
    end = today()
    processed = 0
    for offset in range(29, -1, -1):
        d = end - timedelta(days=offset)
        day = db.query(models.WebsiteDailyAnalytics).filter(
            models.WebsiteDailyAnalytics.hospital_id == hospital_code,
            models.WebsiteDailyAnalytics.metric_date == d,
        ).first()
        if day is not None and day.sessions and d != end:
            continue
        report = adapter.fetch_daily_report(d)
        if d == end:
            frac = max(0.05, min(1.0, utcnow().hour / 24 + 0.05))
            report = _scale_report(report, frac)
        apply_ga4_report(db, hospital_code, d, report)
        processed += 1
    return processed, f"Imported {processed} daily GA4 reports (simulated GA4 Data API, aggregated & anonymous)."


def _scale_report(report: dict, frac: float) -> dict:
    r = dict(report)
    for k in ("sessions", "engaged_sessions", "active_users", "new_users", "page_views", "whatsapp_button_clicks"):
        r[k] = int(r[k] * frac)
    r["channels"] = [{**c, **{k: int(c[k] * frac) for k in ("sessions", "engaged_sessions", "active_users", "new_users")}}
                     for c in report["channels"]]
    r["landing_pages"] = [{**p, "sessions": int(p["sessions"] * frac), "engaged_sessions": int(p["engaged_sessions"] * frac)}
                          for p in report["landing_pages"]]
    r["devices"] = {k: int(v * frac) for k, v in report["devices"].items()}
    r["geo"] = {k: int(v * frac) for k, v in report["geo"].items()}
    return r


def apply_ga4_report(db: Session, hospital_code: str, d: date, report: dict) -> None:
    day = _upsert_website_day(db, hospital_code, d)
    day.sessions = report["sessions"]
    day.engaged_sessions = report["engaged_sessions"]
    day.active_users = report["active_users"]
    day.new_users = report["new_users"]
    day.avg_engagement_time_sec = report["avg_engagement_time_sec"]
    day.page_views = report["page_views"]
    day.whatsapp_button_clicks = report["whatsapp_button_clicks"]
    day.landing_pages_json = report["landing_pages"]
    day.device_categories_json = report["devices"]
    day.geo_distribution_json = report["geo"]
    for ch in report["channels"]:
        acq = _upsert_acquisition(db, hospital_code, d, ch["channel"])
        acq.source_medium = ch["source_medium"]
        acq.sessions = ch["sessions"]
        acq.engaged_sessions = ch["engaged_sessions"]
        acq.active_users = ch["active_users"]
        acq.new_users = ch["new_users"]
    db.flush()
    _refresh_website_event_counts(db, hospital_code, d)


def _sync_whatsapp(db: Session, hospital_code: str, adapter) -> Tuple[int, str]:
    pending = db.query(models.ConversationMessage).filter(
        models.ConversationMessage.hospital_id == hospital_code,
        models.ConversationMessage.direction == "outbound",
        models.ConversationMessage.delivery_status == "sent",
    ).all()
    statuses = adapter.fetch_message_statuses([m.external_message_id for m in pending])
    for m in pending:
        m.delivery_status = statuses.get(m.external_message_id, m.delivery_status)
    conv_count = db.query(func.count(models.Conversation.id)).filter(models.Conversation.hospital_id == hospital_code).scalar()
    return len(pending), f"Processed {len(pending)} delivery receipts across {conv_count} conversations (simulated WhatsApp Cloud API)."


_SYNC_HANDLERS = {PROVIDER_META: _sync_meta, PROVIDER_GA4: _sync_ga4, PROVIDER_WHATSAPP: _sync_whatsapp}


def run_sync(db: Session, hospital_code: str, provider: str, user: Optional[models.User] = None,
             inject_failure: bool = False, trigger: str = "manual_sync") -> models.IntegrationSyncLog:
    if provider not in PROVIDERS:
        raise HTTPException(status_code=404, detail="Unknown integration provider.")
    integ = _integration(db, hospital_code, provider)
    started = utcnow()
    status, summary, error, processed = "SUCCESS", "", None, 0
    try:
        adapter = get_adapter(provider, hospital_code, integ.integration_mode, integ.config_json)
        with db.begin_nested():
            adapter.check_connection(inject_failure=inject_failure)
            processed, summary = _SYNC_HANDLERS[provider](db, hospital_code, adapter)
    except IntegrationError as exc:
        status, error = "FAILED", str(exc)
        summary = "Synchronisation failed. Previously synchronised data has been retained."

    now = utcnow()
    if status == "SUCCESS":
        integ.sync_status = "Synced"
        integ.last_sync_at = now
        integ.last_error_message = None
    else:
        integ.sync_status = "Failed"
        integ.last_error_message = error
    integ.updated_at = now
    log = models.IntegrationSyncLog(
        hospital_id=hospital_code, integration_id=integ.id, provider=provider,
        sync_code=f"SYNC-{uuid.uuid4().hex[:10].upper()}", trigger_type=trigger, status=status,
        records_processed=processed, summary=summary, error_detail=error, started_at=started, completed_at=now,
    )
    db.add(log)
    db.flush()
    return log


# ---------------------------------------------------------------------------
# Serialisers
# ---------------------------------------------------------------------------
def integration_out(db: Session, integ: models.HospitalIntegration) -> dict:
    hc = integ.hospital_id
    extra = {}
    if integ.provider == PROVIDER_META:
        extra["campaign_count"] = db.query(func.count(models.MarketingCampaign.id)).filter(
            models.MarketingCampaign.hospital_id == hc).scalar()
    elif integ.provider == PROVIDER_WHATSAPP:
        extra["conversation_count"] = db.query(func.count(models.Conversation.id)).filter(
            models.Conversation.hospital_id == hc).scalar()
    elif integ.provider == PROVIDER_GA4:
        extra["days_of_data"] = db.query(func.count(models.WebsiteDailyAnalytics.id)).filter(
            models.WebsiteDailyAnalytics.hospital_id == hc, models.WebsiteDailyAnalytics.sessions > 0).scalar()
    last_logs = db.query(models.IntegrationSyncLog).filter(
        models.IntegrationSyncLog.integration_id == integ.id
    ).order_by(models.IntegrationSyncLog.completed_at.desc(), models.IntegrationSyncLog.id.desc()).limit(5).all()
    return {
        "id": integ.id,
        "provider": integ.provider,
        "display_name": integ.display_name,
        "account_name": integ.account_name,
        "account_id": integ.account_id,
        "website_identifier": integ.website_identifier,
        "phone_identifier": integ.phone_identifier,
        "integration_mode": integ.integration_mode,
        "is_simulated": True,
        "sync_status": integ.sync_status,
        "last_sync_at": iso(integ.last_sync_at),
        "last_error_message": integ.last_error_message,
        "recent_syncs": [sync_log_out(l) for l in last_logs],
        **extra,
    }


def sync_log_out(l: models.IntegrationSyncLog) -> dict:
    return {
        "id": l.id, "sync_code": l.sync_code, "provider": l.provider, "trigger_type": l.trigger_type,
        "status": l.status, "records_processed": l.records_processed, "summary": l.summary,
        "error_detail": l.error_detail, "started_at": iso(l.started_at), "completed_at": iso(l.completed_at),
    }


def hospital_out(h: models.Hospital) -> dict:
    return {
        "id": h.hospital_code, "hospital_code": h.hospital_code, "name": h.name, "location": h.location,
        "address": h.address, "city": h.city, "state": h.state, "pin_code": h.pin_code, "phone": h.phone,
        "whatsapp_number": h.whatsapp_number, "email": h.email, "website_url": h.website_url,
        "integration_mode": h.integration_mode,
        "departments": (h.knowledge_base or {}).get("departments", []),
    }


def _user_map(db: Session) -> Dict[int, str]:
    return {u.id: u.full_name for u in db.query(models.User.id, models.User.full_name).all()}


def lead_out(lead: models.Lead, users: Dict[int, str], campaigns: Dict[int, models.MarketingCampaign] = None,
             conv_ids: Dict[int, int] = None) -> dict:
    camp = (campaigns or {}).get(lead.campaign_id) if lead.campaign_id else None
    return {
        "id": lead.id,
        "lead_code": lead.lead_code,
        "hospital_id": lead.hospital_id,
        "contact_id": lead.contact_id,
        "contact_name": lead.contact_name,
        "phone": lead.phone,
        "email": lead.email,
        "department": lead.specialty,
        "source": lead.source,
        "campaign_id": lead.campaign_id,
        "campaign_name": camp.name if camp else None,
        "campaign_code": camp.campaign_code if camp else None,
        "utm_source": lead.utm_source,
        "utm_medium": lead.utm_medium,
        "utm_campaign": lead.utm_campaign,
        "stage": lead.stage,
        "lead_score": lead.lead_score,
        "assigned_to_id": lead.assigned_rep_id,
        "assigned_to_name": users.get(lead.assigned_rep_id) if lead.assigned_rep_id else None,
        "created_at": iso(lead.created_at),
        "updated_at": iso(lead.updated_at),
        "last_interaction_at": iso(lead.last_interaction_at),
        "follow_up_date": iso(lead.follow_up_date),
        "appointment_reference": lead.appointment_reference,
        "conversation_id": (conv_ids or {}).get(lead.id),
        "notes": lead.notes,
    }


def message_out(m: models.ConversationMessage) -> dict:
    return {
        "id": m.id, "external_message_id": m.external_message_id, "direction": m.direction,
        "sender_type": m.sender_type, "sender_name": m.sender_name, "body": m.body,
        "delivery_status": m.delivery_status, "ai_generated_draft": m.ai_generated_draft,
        "inquiry_category": m.inquiry_category, "sent_at": iso(m.sent_at),
    }


def conversation_summary_out(c: models.Conversation, users: Dict[int, str]) -> dict:
    lead = c.lead
    return {
        "id": c.id, "conversation_code": c.conversation_code, "status": c.status, "channel": c.channel,
        "contact_name": c.contact.full_name if c.contact else None,
        "contact_phone": c.contact.phone_display if c.contact else None,
        "lead_id": c.lead_id, "lead_code": lead.lead_code if lead else None,
        "lead_stage": lead.stage if lead else None, "lead_source": lead.source if lead else None,
        "assigned_to_id": c.assigned_to_id,
        "assigned_to_name": users.get(c.assigned_to_id) if c.assigned_to_id else None,
        "unread_count": c.unread_count or 0, "last_message_preview": c.last_message_preview,
        "last_message_at": iso(c.last_message_at), "first_response_seconds": c.first_response_seconds,
        "created_at": iso(c.created_at),
    }


# ---------------------------------------------------------------------------
# Dashboard calculations (all derived from stored records)
# ---------------------------------------------------------------------------
def resolve_range(start_date: Optional[date], end_date: Optional[date]) -> Tuple[date, date, datetime, datetime]:
    end = end_date or today()
    start = start_date or (end - timedelta(days=29))
    if start > end:
        raise HTTPException(status_code=422, detail="start_date must be on or before end_date.")
    if (end - start).days > 366:
        raise HTTPException(status_code=422, detail="Date range cannot exceed 366 days.")
    return start, end, datetime.combine(start, datetime.min.time()), datetime.combine(end + timedelta(days=1), datetime.min.time())


def compute_dashboard(db: Session, hospital: models.Hospital, start_date: Optional[date] = None,
                      end_date: Optional[date] = None, source: Optional[str] = None) -> dict:
    hc = hospital.hospital_code
    start, end, start_dt, end_dt = resolve_range(start_date, end_date)
    if source and source not in SOURCES:
        raise HTTPException(status_code=422, detail=f"Invalid source. Allowed: {', '.join(SOURCES)}")

    all_leads = db.query(models.Lead).filter(
        models.Lead.hospital_id == hc, models.Lead.created_at >= start_dt, models.Lead.created_at < end_dt
    ).all()
    leads = [l for l in all_leads if not source or l.source == source]
    lead_ids = {l.id for l in leads}
    stage_counts = {s: 0 for s in STAGES}
    for l in leads:
        stage_counts[l.stage] = stage_counts.get(l.stage, 0) + 1
    total = len(leads)
    qualified = sum(1 for l in leads if l.stage in QUALIFIED_STAGES)
    converted = stage_counts.get("Converted", 0)

    metrics = db.query(models.CampaignDailyMetric).filter(
        models.CampaignDailyMetric.hospital_id == hc,
        models.CampaignDailyMetric.metric_date >= start, models.CampaignDailyMetric.metric_date <= end,
    ).all()
    spend = round(sum(m.spend_inr or 0 for m in metrics), 2)
    meta_unique = sum(1 for l in all_leads if l.source == "Meta Ads")

    web_days = db.query(models.WebsiteDailyAnalytics).filter(
        models.WebsiteDailyAnalytics.hospital_id == hc,
        models.WebsiteDailyAnalytics.metric_date >= start, models.WebsiteDailyAnalytics.metric_date <= end,
    ).all()
    sessions = sum(d.sessions or 0 for d in web_days)
    web_submissions = sum((d.appointment_form_submissions or 0) + (d.contact_form_submissions or 0) for d in web_days)

    convs = db.query(models.Conversation).filter(models.Conversation.hospital_id == hc).all()
    convs_in_range = [c for c in convs if c.created_at and start_dt <= c.created_at < end_dt]
    unread = sum(1 for c in convs if c.status == "open" and (c.unread_count or 0) > 0)
    frt = [c.first_response_seconds for c in convs
           if c.first_response_seconds is not None and c.first_inbound_at and start_dt <= c.first_inbound_at < end_dt]
    avg_frt = round(sum(frt) / len(frt)) if frt else None

    appts = db.query(models.LeadAppointment).filter(
        models.LeadAppointment.hospital_id == hc,
        models.LeadAppointment.created_at >= start_dt, models.LeadAppointment.created_at < end_dt,
        models.LeadAppointment.status != "Cancelled",
    ).all()
    if source:
        source_lead_ids = {l.id for l in db.query(models.Lead.id).filter(models.Lead.hospital_id == hc, models.Lead.source == source).all()}
        appts = [a for a in appts if a.lead_id in source_lead_ids]

    # Trend
    days = [(start + timedelta(days=i)) for i in range((end - start).days + 1)]
    trend_map = {d: {s: 0 for s in SOURCES} for d in days}
    for l in leads:
        d = l.created_at.date()
        if d in trend_map and l.source in SOURCES:
            trend_map[d][l.source] += 1
    trend = [{"date": d.isoformat(), **trend_map[d], "total": sum(trend_map[d].values())} for d in days]

    # Channel performance
    events = db.query(models.LeadSourceEvent).filter(
        models.LeadSourceEvent.hospital_id == hc,
        models.LeadSourceEvent.recorded_at >= start_dt, models.LeadSourceEvent.recorded_at < end_dt,
    ).all()
    touch_counts = defaultdict(int)
    for e in events:
        touch_counts[e.source_channel] += 1
    appts_by_lead = defaultdict(int)
    for a in appts:
        appts_by_lead[a.lead_id] += 1
    channels = []
    for s in SOURCES:
        if source and s != source:
            continue
        sl = [l for l in all_leads if l.source == s]
        conv_n = sum(1 for l in sl if l.stage == "Converted")
        ch_spend = spend if s == "Meta Ads" else 0.0
        channels.append({
            "source": s,
            "leads": len(sl),
            "qualified": sum(1 for l in sl if l.stage in QUALIFIED_STAGES),
            "appointments": sum(appts_by_lead.get(l.id, 0) for l in sl),
            "converted": conv_n,
            "conversion_rate": pct(conv_n, len(sl)),
            "interactions": touch_counts.get(s, 0),
            "spend_inr": ch_spend,
            "cost_per_lead": ratio(ch_spend, len(sl)) if s == "Meta Ads" else None,
        })

    # Campaign performance
    campaigns = db.query(models.MarketingCampaign).filter(models.MarketingCampaign.hospital_id == hc).all()
    camp_rows = []
    for c in campaigns:
        cm = [m for m in metrics if m.campaign_id == c.id]
        c_spend = sum(m.spend_inr or 0 for m in cm)
        c_impr = sum(m.impressions or 0 for m in cm)
        c_clicks = sum(m.clicks or 0 for m in cm)
        c_platform_leads = sum(m.leads_count or 0 for m in cm)
        crm = [l for l in all_leads if l.campaign_id == c.id]
        c_conv = sum(1 for l in crm if l.stage == "Converted")
        camp_rows.append({
            "id": c.id, "campaign_code": c.campaign_code, "name": c.name, "status": c.status,
            "spend_inr": round(c_spend, 2), "impressions": c_impr, "clicks": c_clicks,
            "platform_leads": c_platform_leads, "crm_leads": len(crm), "converted": c_conv,
            "ctr": pct(c_clicks, c_impr), "cpl": ratio(c_spend, c_platform_leads),
            "conversion_rate": pct(c_conv, len(crm)),
        })
    camp_rows.sort(key=lambda r: r["spend_inr"], reverse=True)

    # Funnel (current-stage based; Lost leads are counted only at the top of the funnel)
    order = {s: i for i, s in enumerate(FUNNEL_STAGES)}
    funnel = []
    for i, s in enumerate(FUNNEL_STAGES):
        reached = total if i == 0 else sum(1 for l in leads if l.stage in order and order[l.stage] >= i)
        funnel.append({"stage": s, "count": reached, "rate": pct(reached, total)})

    users = _user_map(db)
    recent_events = sorted([e for e in events if e.lead_id in lead_ids or not source], key=lambda e: e.recorded_at, reverse=True)[:8]
    lead_by_id = {l.id: l for l in all_leads}
    recent = []
    for e in recent_events:
        l = lead_by_id.get(e.lead_id) or e.lead
        recent.append({
            "event_id": e.id, "lead_id": e.lead_id, "lead_code": l.lead_code if l else None,
            "contact_name": l.contact_name if l else None, "channel": e.source_channel,
            "event_type": e.event_type, "is_original_source": e.is_original_source,
            "summary": e.enquiry_summary, "recorded_at": iso(e.recorded_at), "stage": l.stage if l else None,
        })

    t = today()
    fus = db.query(models.FollowUp).filter(
        models.FollowUp.hospital_id == hc, models.FollowUp.status == "Pending", models.FollowUp.due_date >= t
    ).order_by(models.FollowUp.due_date.asc(), models.FollowUp.id.asc()).limit(8).all()
    overdue = db.query(func.count(models.FollowUp.id)).filter(
        models.FollowUp.hospital_id == hc, models.FollowUp.status == "Pending", models.FollowUp.due_date < t
    ).scalar()
    upcoming = [{
        "id": f.id, "lead_id": f.lead_id, "lead_code": f.lead.lead_code if f.lead else None,
        "contact_name": f.lead.contact_name if f.lead else None, "title": f.title,
        "due_date": iso(f.due_date), "due_time": f.due_time, "priority": f.priority,
        "assigned_to_name": users.get(f.assigned_to_id) if f.assigned_to_id else None,
    } for f in fus]

    integrations = db.query(models.HospitalIntegration).filter(models.HospitalIntegration.hospital_id == hc).all()
    integ_out = [{
        "provider": i.provider, "display_name": i.display_name, "sync_status": i.sync_status,
        "last_sync_at": iso(i.last_sync_at), "integration_mode": i.integration_mode,
        "last_error_message": i.last_error_message,
    } for i in integrations]
    last_sync = max((i.last_sync_at for i in integrations if i.last_sync_at), default=None)

    return {
        "hospital": hospital_out(hospital),
        "filters": {"start_date": start.isoformat(), "end_date": end.isoformat(), "source": source},
        "kpis": {
            "total_leads": total,
            "new_leads": stage_counts.get("New", 0),
            "qualified_leads": qualified,
            "converted_leads": converted,
            "lost_leads": stage_counts.get("Lost", 0),
            "ad_spend_inr": spend,
            "cost_per_lead_inr": ratio(spend, meta_unique),
            "meta_attributed_leads": meta_unique,
            "website_sessions": sessions,
            "website_form_submissions": web_submissions,
            "website_conversion_rate": pct(web_submissions, sessions),
            "whatsapp_enquiries": len(convs_in_range),
            "unread_conversations": unread,
            "avg_first_response_seconds": avg_frt,
            "appointments_booked": len(appts),
            "lead_conversion_rate": pct(converted, total),
        },
        "stage_counts": stage_counts,
        "trend": trend,
        "channels": channels,
        "campaigns": camp_rows,
        "funnel": funnel,
        "recent_enquiries": recent,
        "upcoming_follow_ups": upcoming,
        "overdue_follow_ups": overdue,
        "integrations": integ_out,
        "last_sync_at": iso(last_sync),
        "calculation_notes": {
            "date_basis": "Lead metrics use lead creation date; spend and sessions use the metric date.",
            "qualified": "Leads currently in Qualified, Appointment Booked or Converted.",
            "cost_per_lead": "Meta Ads spend ÷ unique CRM leads whose original source is Meta Ads (de-duplicated).",
            "website_conversion_rate": "Website form submissions (CRM-ingested) ÷ GA4 sessions.",
            "funnel": "Based on current stage; Lost leads are counted only in the first step.",
        },
    }


# ---------------------------------------------------------------------------
# Meta & GA4 analytics
# ---------------------------------------------------------------------------
def _metric_totals(rows) -> dict:
    spend = round(sum(r.spend_inr or 0 for r in rows), 2)
    impr = sum(r.impressions or 0 for r in rows)
    reach = sum(r.reach or 0 for r in rows)
    clicks = sum(r.clicks or 0 for r in rows)
    leads = sum(r.leads_count or 0 for r in rows)
    return {
        "spend_inr": spend, "impressions": impr, "reach": reach, "clicks": clicks, "leads": leads,
        "ctr": pct(clicks, impr), "cpc": ratio(spend, clicks), "cpm": ratio(spend * 1000, impr), "cpl": ratio(spend, leads),
    }


def campaign_out(db: Session, c: models.MarketingCampaign, rows: list, crm_leads: list) -> dict:
    totals = _metric_totals(rows)
    conv = sum(1 for l in crm_leads if l.stage == "Converted")
    all_rows = db.query(models.CampaignDailyMetric).filter(models.CampaignDailyMetric.campaign_id == c.id).all()
    return {
        "id": c.id, "campaign_code": c.campaign_code, "platform": c.platform, "name": c.name,
        "objective": c.objective, "department": c.department, "status": c.status,
        "budget_inr": c.budget_inr, "daily_budget_inr": c.daily_budget_inr,
        "lifetime_spend_inr": round(sum(r.spend_inr or 0 for r in all_rows), 2),
        "start_date": iso(c.start_date), "end_date": iso(c.end_date), "lead_form_name": c.lead_form_name,
        "utm_campaign": c.utm_campaign,
        **totals,
        "crm_leads": len(crm_leads), "converted": conv,
        "conversion_rate": pct(conv, len(crm_leads)) if crm_leads else None,
    }


def meta_campaigns(db: Session, hc: str, start_date=None, end_date=None, search=None, status=None) -> dict:
    start, end, start_dt, end_dt = resolve_range(start_date, end_date)
    q = db.query(models.MarketingCampaign).filter(models.MarketingCampaign.hospital_id == hc)
    if search:
        s = f"%{search.strip()}%"
        q = q.filter((models.MarketingCampaign.name.ilike(s)) | (models.MarketingCampaign.campaign_code.ilike(s)))
    if status:
        q = q.filter(models.MarketingCampaign.status == status)
    campaigns = q.order_by(models.MarketingCampaign.start_date.desc()).all()
    rows = db.query(models.CampaignDailyMetric).filter(
        models.CampaignDailyMetric.hospital_id == hc,
        models.CampaignDailyMetric.metric_date >= start, models.CampaignDailyMetric.metric_date <= end,
    ).all()
    leads = db.query(models.Lead).filter(
        models.Lead.hospital_id == hc, models.Lead.campaign_id.isnot(None),
        models.Lead.created_at >= start_dt, models.Lead.created_at < end_dt,
    ).all()
    items = [campaign_out(db, c, [r for r in rows if r.campaign_id == c.id], [l for l in leads if l.campaign_id == c.id])
             for c in campaigns]
    return {"items": items, "total": len(items), "filters": {"start_date": start.isoformat(), "end_date": end.isoformat()}}


def meta_analytics(db: Session, hc: str, start_date=None, end_date=None) -> dict:
    start, end, start_dt, end_dt = resolve_range(start_date, end_date)
    rows = db.query(models.CampaignDailyMetric).filter(
        models.CampaignDailyMetric.hospital_id == hc,
        models.CampaignDailyMetric.metric_date >= start, models.CampaignDailyMetric.metric_date <= end,
    ).all()
    by_day = defaultdict(list)
    for r in rows:
        by_day[r.metric_date].append(r)
    days = [(start + timedelta(days=i)) for i in range((end - start).days + 1)]
    daily = [{"date": d.isoformat(), **_metric_totals(by_day.get(d, []))} for d in days]
    unique_leads = db.query(func.count(models.Lead.id)).filter(
        models.Lead.hospital_id == hc, models.Lead.source == "Meta Ads",
        models.Lead.created_at >= start_dt, models.Lead.created_at < end_dt,
    ).scalar()
    totals = _metric_totals(rows)
    totals["unique_crm_leads"] = unique_leads
    return {"totals": totals, "daily": daily, "filters": {"start_date": start.isoformat(), "end_date": end.isoformat()}}


def meta_campaign_detail(db: Session, hc: str, campaign_id: int, start_date=None, end_date=None) -> dict:
    c = db.query(models.MarketingCampaign).filter(
        models.MarketingCampaign.id == campaign_id, models.MarketingCampaign.hospital_id == hc).first()
    if not c:
        raise HTTPException(status_code=404, detail="Campaign not found")
    start, end, start_dt, end_dt = resolve_range(start_date, end_date)
    rows = db.query(models.CampaignDailyMetric).filter(
        models.CampaignDailyMetric.campaign_id == c.id,
        models.CampaignDailyMetric.metric_date >= start, models.CampaignDailyMetric.metric_date <= end,
    ).order_by(models.CampaignDailyMetric.metric_date.asc()).all()
    crm_leads = db.query(models.Lead).filter(models.Lead.hospital_id == hc, models.Lead.campaign_id == c.id) \
        .order_by(models.Lead.created_at.desc()).all()
    submissions = db.query(models.LeadSourceEvent).filter(
        models.LeadSourceEvent.campaign_id == c.id, models.LeadSourceEvent.source_channel == "Meta Ads"
    ).order_by(models.LeadSourceEvent.recorded_at.desc()).limit(50).all()
    users = _user_map(db)
    camps = {c.id: c}
    out = campaign_out(db, c, rows, [l for l in crm_leads if start_dt <= l.created_at < end_dt])
    out["daily"] = [{
        "date": r.metric_date.isoformat(), "spend_inr": r.spend_inr, "impressions": r.impressions, "reach": r.reach,
        "clicks": r.clicks, "leads": r.leads_count, "ctr": pct(r.clicks, r.impressions), "cpl": ratio(r.spend_inr, r.leads_count),
    } for r in rows]
    out["leads"] = [lead_out(l, users, camps) for l in crm_leads[:100]]
    out["lead_form_submissions"] = [{
        "id": e.id, "external_event_id": e.external_event_id, "lead_id": e.lead_id,
        "contact_name": e.lead.contact_name if e.lead else None, "lead_code": e.lead.lead_code if e.lead else None,
        "is_original_source": e.is_original_source, "summary": e.enquiry_summary, "recorded_at": iso(e.recorded_at),
    } for e in submissions]
    return out


def analytics_overview(db: Session, hc: str, start_date=None, end_date=None) -> dict:
    start, end, start_dt, end_dt = resolve_range(start_date, end_date)
    rows = db.query(models.WebsiteDailyAnalytics).filter(
        models.WebsiteDailyAnalytics.hospital_id == hc,
        models.WebsiteDailyAnalytics.metric_date >= start, models.WebsiteDailyAnalytics.metric_date <= end,
    ).order_by(models.WebsiteDailyAnalytics.metric_date.asc()).all()
    sessions = sum(r.sessions or 0 for r in rows)
    engaged = sum(r.engaged_sessions or 0 for r in rows)
    appt = sum(r.appointment_form_submissions or 0 for r in rows)
    contact = sum(r.contact_form_submissions or 0 for r in rows)
    wa = sum(r.whatsapp_button_clicks or 0 for r in rows)
    weighted_time = sum((r.avg_engagement_time_sec or 0) * (r.sessions or 0) for r in rows)
    devices = defaultdict(int)
    geo = defaultdict(int)
    for r in rows:
        for k, v in (r.device_categories_json or {}).items():
            devices[k] += v
        for k, v in (r.geo_distribution_json or {}).items():
            geo[k] += v
    web_leads = db.query(models.LeadSourceEvent).filter(
        models.LeadSourceEvent.hospital_id == hc, models.LeadSourceEvent.source_channel == "Website",
        models.LeadSourceEvent.recorded_at >= start_dt, models.LeadSourceEvent.recorded_at < end_dt,
    ).all()
    new_crm_leads = sum(1 for e in web_leads if e.is_original_source)
    return {
        "filters": {"start_date": start.isoformat(), "end_date": end.isoformat()},
        "totals": {
            "active_users": sum(r.active_users or 0 for r in rows),
            "new_users": sum(r.new_users or 0 for r in rows),
            "sessions": sessions,
            "engaged_sessions": engaged,
            "engagement_rate": pct(engaged, sessions),
            "avg_engagement_time_sec": round(weighted_time / sessions, 1) if sessions else 0,
            "page_views": sum(r.page_views or 0 for r in rows),
            "appointment_form_submissions": appt,
            "contact_form_submissions": contact,
            "whatsapp_button_clicks": wa,
            "key_events": appt + contact + wa,
            "form_conversion_rate": pct(appt + contact, sessions),
            "website_enquiries_crm": len(web_leads),
            "new_crm_leads_from_website": new_crm_leads,
        },
        "daily": [{
            "date": r.metric_date.isoformat(), "active_users": r.active_users, "new_users": r.new_users,
            "sessions": r.sessions, "engaged_sessions": r.engaged_sessions, "page_views": r.page_views,
            "form_submissions": (r.appointment_form_submissions or 0) + (r.contact_form_submissions or 0),
            "whatsapp_button_clicks": r.whatsapp_button_clicks,
        } for r in rows],
        "devices": [{"device": k, "sessions": v, "share": pct(v, sessions)} for k, v in sorted(devices.items(), key=lambda x: -x[1])],
        "geo": [{"city": k, "sessions": v, "share": pct(v, sessions)} for k, v in sorted(geo.items(), key=lambda x: -x[1])],
        "key_events": [
            {"event": "appointment_form_submit", "label": "Appointment form submissions", "count": appt},
            {"event": "contact_form_submit", "label": "Contact form submissions", "count": contact},
            {"event": "whatsapp_click", "label": "WhatsApp button clicks", "count": wa},
        ],
        "privacy_note": "GA4 data is aggregated and anonymous. Names, phone numbers and health details are never sent to or stored from Google Analytics; enquiries are ingested separately through the CRM form endpoint.",
    }


def analytics_acquisition(db: Session, hc: str, start_date=None, end_date=None) -> dict:
    start, end, start_dt, end_dt = resolve_range(start_date, end_date)
    rows = db.query(models.WebsiteAcquisitionMetric).filter(
        models.WebsiteAcquisitionMetric.hospital_id == hc,
        models.WebsiteAcquisitionMetric.metric_date >= start, models.WebsiteAcquisitionMetric.metric_date <= end,
    ).all()
    agg = {ch: {"channel": ch, "source_medium": None, "sessions": 0, "engaged_sessions": 0, "active_users": 0,
                "new_users": 0, "key_events": 0, "form_submissions": 0} for ch in GA4_CHANNELS}
    daily = defaultdict(lambda: {ch: 0 for ch in GA4_CHANNELS})
    for r in rows:
        a = agg.setdefault(r.channel, {"channel": r.channel, "sessions": 0, "engaged_sessions": 0, "active_users": 0,
                                        "new_users": 0, "key_events": 0, "form_submissions": 0, "source_medium": None})
        a["source_medium"] = r.source_medium or a["source_medium"]
        for k in ("sessions", "engaged_sessions", "active_users", "new_users", "key_events", "form_submissions"):
            a[k] += getattr(r, k) or 0
        daily[r.metric_date][r.channel] = daily[r.metric_date].get(r.channel, 0) + (r.sessions or 0)
    events = db.query(models.LeadSourceEvent).filter(
        models.LeadSourceEvent.hospital_id == hc, models.LeadSourceEvent.source_channel == "Website",
        models.LeadSourceEvent.recorded_at >= start_dt, models.LeadSourceEvent.recorded_at < end_dt,
    ).all()
    crm_by_channel = defaultdict(lambda: {"enquiries": 0, "new_leads": 0, "converted": 0})
    for e in events:
        ch = classify_web_channel(e.utm_source, e.utm_medium)
        crm_by_channel[ch]["enquiries"] += 1
        if e.is_original_source:
            crm_by_channel[ch]["new_leads"] += 1
            if e.lead and e.lead.stage == "Converted":
                crm_by_channel[ch]["converted"] += 1
    items = []
    for ch, a in agg.items():
        crm = crm_by_channel.get(ch, {"enquiries": 0, "new_leads": 0, "converted": 0})
        items.append({**a, "engagement_rate": pct(a["engaged_sessions"], a["sessions"]),
                      "conversion_rate": pct(a["form_submissions"], a["sessions"]),
                      "crm_enquiries": crm["enquiries"], "crm_new_leads": crm["new_leads"], "crm_converted": crm["converted"]})
    items.sort(key=lambda x: -x["sessions"])
    days = [(start + timedelta(days=i)) for i in range((end - start).days + 1)]
    return {
        "filters": {"start_date": start.isoformat(), "end_date": end.isoformat()},
        "items": items,
        "daily": [{"date": d.isoformat(), **daily.get(d, {ch: 0 for ch in GA4_CHANNELS})} for d in days],
    }


def analytics_pages(db: Session, hc: str, start_date=None, end_date=None) -> dict:
    start, end, _, _ = resolve_range(start_date, end_date)
    rows = db.query(models.WebsiteDailyAnalytics).filter(
        models.WebsiteDailyAnalytics.hospital_id == hc,
        models.WebsiteDailyAnalytics.metric_date >= start, models.WebsiteDailyAnalytics.metric_date <= end,
    ).all()
    agg = defaultdict(lambda: {"sessions": 0, "engaged_sessions": 0})
    for r in rows:
        for p in r.landing_pages_json or []:
            agg[p["page"]]["sessions"] += p.get("sessions", 0)
            agg[p["page"]]["engaged_sessions"] += p.get("engaged_sessions", 0)
    total = sum(v["sessions"] for v in agg.values())
    items = [{"page": k, **v, "engagement_rate": pct(v["engaged_sessions"], v["sessions"]), "share": pct(v["sessions"], total)}
             for k, v in agg.items()]
    items.sort(key=lambda x: -x["sessions"])
    return {"filters": {"start_date": start.isoformat(), "end_date": end.isoformat()}, "items": items}
