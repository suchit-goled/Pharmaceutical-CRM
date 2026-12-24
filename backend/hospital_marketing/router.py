"""
FastAPI router for Hospital Marketing Analytics, Communication & Unified Lead Pipeline.

All endpoints under /api/hospitals/... enforce server-side authentication, RBAC,
hospital_id scoping, Pydantic validation, and audit logging on mutations.
"""
from datetime import date
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import desc, or_
from sqlalchemy.orm import Session, joinedload

import models
from auth import get_current_user, log_audit_event
from database import ensure_hospital_marketing_seeded, get_db
from .adapters import PROVIDER_GA4, PROVIDER_META, PROVIDER_WHATSAPP, PROVIDERS, get_adapter
from .ai_reply import suggest_reply
from .services import (
    DEMO_ROLES, HOSPITAL_ROLES, SOURCES, STAGES,
    add_note, analytics_acquisition, analytics_overview, analytics_pages,
    assign_lead, change_stage, compute_dashboard, conversation_summary_out,
    create_appointment, create_follow_up, ensure_hospital_access, get_conversation,
    get_hospital, get_lead, hospital_out, integration_out, iso, lead_out,
    message_out, meta_analytics, meta_campaign_detail, meta_campaigns,
    process_meta_lead, process_website_enquiry, receive_whatsapp_message,
    run_sync, send_reply, staff_query, sync_log_out, update_follow_up, utcnow,
    validate_staff,
)

def _ensure_seeded(db: Session = Depends(get_db)) -> None:
    ensure_hospital_marketing_seeded(db)


router = APIRouter(
    prefix="/api/hospitals",
    tags=["Hospital Marketing & Lead Pipeline"],
    dependencies=[Depends(_ensure_seeded)],
)


# ---------------------------------------------------------------------------
# Request schemas
# ---------------------------------------------------------------------------
class SyncRequest(BaseModel):
    inject_failure: bool = False


class SendMessageRequest(BaseModel):
    body: str = Field(..., min_length=1, max_length=2000)
    ai_generated: bool = False
    approved: bool = False
    category: Optional[str] = None


class ConversationPatchRequest(BaseModel):
    mark_read: Optional[bool] = None
    status: Optional[str] = None  # open, closed
    assigned_to_id: Optional[int] = None
    unassign: bool = False
    lead_stage: Optional[str] = None
    internal_note: Optional[str] = Field(default=None, max_length=2000)


class SuggestReplyRequest(BaseModel):
    instruction: Optional[str] = Field(default=None, max_length=400)


class LeadPatchRequest(BaseModel):
    stage: Optional[str] = None
    assigned_to_id: Optional[int] = None
    unassign: bool = False
    note: Optional[str] = Field(default=None, max_length=2000)
    reason: Optional[str] = Field(default=None, max_length=300)


class FollowUpCreateRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=250)
    due_date: date
    due_time: str = Field(default="11:00 AM", max_length=30)
    notes: Optional[str] = Field(default=None, max_length=1000)
    priority: str = Field(default="Medium")
    assigned_to_id: Optional[int] = None


class FollowUpPatchRequest(BaseModel):
    status: str  # Pending, Completed, Cancelled


class AppointmentCreateRequest(BaseModel):
    department: str = Field(..., min_length=1, max_length=120)
    appointment_date: date
    slot_time: str = Field(..., min_length=1, max_length=40)
    visit_type: str = Field(default="OPD Consultation", max_length=80)
    status: str = Field(default="Booked")
    notes: Optional[str] = Field(default=None, max_length=1000)


class DemoEventRequest(BaseModel):
    event_type: str = Field(
        ...,
        description="meta_lead | website_enquiry | whatsapp_message | sync_all | sync_failure | retry_sync",
    )
    provider: Optional[str] = None
    campaign_code: Optional[str] = None
    full_name: Optional[str] = Field(default=None, max_length=150)
    phone: Optional[str] = Field(default=None, max_length=40)
    email: Optional[str] = Field(default=None, max_length=120)
    department: Optional[str] = Field(default=None, max_length=120)
    channel: Optional[str] = Field(default=None, max_length=80)
    form_type: Optional[str] = Field(default=None, max_length=50)
    message: Optional[str] = Field(default=None, max_length=1500)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def _require_hospital_staff(db: Session, hospital_code: str, user: models.User) -> models.Hospital:
    if user.role not in HOSPITAL_ROLES:
        raise HTTPException(
            status_code=403,
            detail="Access denied: hospital lead and conversation data is restricted to CRM staff.",
        )
    hospital = get_hospital(db, hospital_code)
    ensure_hospital_access(user, hospital)
    return hospital


def _require_demo_operator(user: models.User) -> None:
    if user.role not in DEMO_ROLES:
        raise HTTPException(
            status_code=403,
            detail="Access denied: simulated demo controls are restricted to authorised demo operators (ADMIN or MEDICAL_DIRECTOR).",
        )


def _user_map(db: Session) -> Dict[int, str]:
    return {u.id: u.full_name for u in db.query(models.User.id, models.User.full_name).all()}


def _conv_id_map(db: Session, hospital_code: str, lead_ids: List[int]) -> Dict[int, int]:
    if not lead_ids:
        return {}
    rows = (
        db.query(models.Conversation.lead_id, models.Conversation.id)
        .filter(
            models.Conversation.hospital_id == hospital_code,
            models.Conversation.lead_id.in_(lead_ids),
        )
        .order_by(models.Conversation.last_message_at.desc())
        .all()
    )
    out: Dict[int, int] = {}
    for lid, cid in rows:
        if lid not in out:
            out[lid] = cid
    return out


# ---------------------------------------------------------------------------
# Hospital & Dashboard
# ---------------------------------------------------------------------------
@router.get("")
def list_hospitals(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    if current_user.role not in HOSPITAL_ROLES:
        raise HTTPException(
            status_code=403,
            detail="Access denied: hospital marketing module is restricted to CRM staff.",
        )
    hospitals = db.query(models.Hospital).order_by(models.Hospital.hospital_code.asc()).all()
    return {
        "items": [hospital_out(h) for h in hospitals],
        "can_trigger_demo_events": current_user.role in DEMO_ROLES,
    }


@router.get("/{hospital_code}/staff")
def list_hospital_staff(
    hospital_code: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    _require_hospital_staff(db, hospital_code, current_user)
    staff = staff_query(db).order_by(models.User.full_name.asc()).all()
    return {
        "items": [
            {"id": u.id, "full_name": u.full_name, "role": u.role, "email": u.email}
            for u in staff
        ]
    }


@router.get("/{hospital_code}/dashboard")
def get_hospital_dashboard(
    hospital_code: str,
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    source: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    hospital = _require_hospital_staff(db, hospital_code, current_user)
    data = compute_dashboard(db, hospital, start_date=start_date, end_date=end_date, source=source)
    data["can_trigger_demo_events"] = current_user.role in DEMO_ROLES
    return data


# ---------------------------------------------------------------------------
# Integrations
# ---------------------------------------------------------------------------
@router.get("/{hospital_code}/integrations")
def get_integrations(
    hospital_code: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    _require_hospital_staff(db, hospital_code, current_user)
    integs = (
        db.query(models.HospitalIntegration)
        .filter(models.HospitalIntegration.hospital_id == hospital_code)
        .order_by(models.HospitalIntegration.id.asc())
        .all()
    )
    logs = (
        db.query(models.IntegrationSyncLog)
        .filter(models.IntegrationSyncLog.hospital_id == hospital_code)
        .order_by(models.IntegrationSyncLog.completed_at.desc(), models.IntegrationSyncLog.id.desc())
        .limit(20)
        .all()
    )
    return {
        "items": [integration_out(db, i) for i in integs],
        "recent_logs": [sync_log_out(l) for l in logs],
        "can_trigger_demo_events": current_user.role in DEMO_ROLES,
    }


@router.post("/{hospital_code}/integrations/{provider}/sync")
def sync_integration(
    hospital_code: str,
    provider: str,
    body: Optional[SyncRequest] = None,
    request: Request = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    _require_hospital_staff(db, hospital_code, current_user)
    inject_failure = bool(body.inject_failure) if body else False
    if inject_failure:
        _require_demo_operator(current_user)
    log = run_sync(
        db,
        hospital_code,
        provider,
        user=current_user,
        inject_failure=inject_failure,
        trigger="manual_failure_simulation" if inject_failure else "manual_sync",
    )
    db.commit()
    integ = (
        db.query(models.HospitalIntegration)
        .filter(
            models.HospitalIntegration.hospital_id == hospital_code,
            models.HospitalIntegration.provider == provider,
        )
        .first()
    )
    log_audit_event(
        db,
        actor_email=current_user.email,
        action="SIMULATED_INTEGRATION_SYNC",
        entity_type="HospitalIntegration",
        entity_id=f"{hospital_code}:{provider}",
        details=f"status={log.status}; records={log.records_processed}",
        ip_address=request.client.host if request and request.client else None,
        user_id=current_user.id,
    )
    return {
        "sync_log": sync_log_out(log),
        "integration": integration_out(db, integ) if integ else None,
    }


# ---------------------------------------------------------------------------
# Meta Ads
# ---------------------------------------------------------------------------
@router.get("/{hospital_code}/meta/campaigns")
def get_meta_campaigns(
    hospital_code: str,
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    search: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    _require_hospital_staff(db, hospital_code, current_user)
    return meta_campaigns(db, hospital_code, start_date=start_date, end_date=end_date, search=search, status=status)


@router.get("/{hospital_code}/meta/campaigns/{campaign_id}")
def get_meta_campaign_detail(
    hospital_code: str,
    campaign_id: int,
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    _require_hospital_staff(db, hospital_code, current_user)
    return meta_campaign_detail(db, hospital_code, campaign_id, start_date=start_date, end_date=end_date)


@router.get("/{hospital_code}/meta/analytics")
def get_meta_analytics(
    hospital_code: str,
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    _require_hospital_staff(db, hospital_code, current_user)
    return meta_analytics(db, hospital_code, start_date=start_date, end_date=end_date)


# ---------------------------------------------------------------------------
# Google Analytics 4 (Aggregated, Anonymous)
# ---------------------------------------------------------------------------
@router.get("/{hospital_code}/analytics/overview")
def get_ga4_overview(
    hospital_code: str,
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    _require_hospital_staff(db, hospital_code, current_user)
    return analytics_overview(db, hospital_code, start_date=start_date, end_date=end_date)


@router.get("/{hospital_code}/analytics/acquisition")
def get_ga4_acquisition(
    hospital_code: str,
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    _require_hospital_staff(db, hospital_code, current_user)
    return analytics_acquisition(db, hospital_code, start_date=start_date, end_date=end_date)


@router.get("/{hospital_code}/analytics/pages")
def get_ga4_pages(
    hospital_code: str,
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    _require_hospital_staff(db, hospital_code, current_user)
    return analytics_pages(db, hospital_code, start_date=start_date, end_date=end_date)


# ---------------------------------------------------------------------------
# WhatsApp Inbox & AI Reply Assistance
# ---------------------------------------------------------------------------
@router.get("/{hospital_code}/conversations")
def list_conversations(
    hospital_code: str,
    search: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    unread_only: bool = Query(False),
    assigned: Optional[str] = Query(None, description="all | assigned | unassigned | mine"),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    _require_hospital_staff(db, hospital_code, current_user)
    q = (
        db.query(models.Conversation)
        .options(joinedload(models.Conversation.contact), joinedload(models.Conversation.lead))
        .filter(models.Conversation.hospital_id == hospital_code)
    )
    if status in ("open", "closed"):
        q = q.filter(models.Conversation.status == status)
    if unread_only:
        q = q.filter(models.Conversation.unread_count > 0)
    if assigned == "assigned":
        q = q.filter(models.Conversation.assigned_to_id.isnot(None))
    elif assigned == "unassigned":
        q = q.filter(models.Conversation.assigned_to_id.is_(None))
    elif assigned == "mine":
        q = q.filter(models.Conversation.assigned_to_id == current_user.id)

    if search and search.strip():
        s = f"%{search.strip()}%"
        q = q.join(models.Contact, models.Conversation.contact_id == models.Contact.id).filter(
            or_(
                models.Contact.full_name.ilike(s),
                models.Contact.phone_display.ilike(s),
                models.Conversation.conversation_code.ilike(s),
                models.Conversation.last_message_preview.ilike(s),
            )
        )

    total = q.count()
    items = (
        q.order_by(desc(models.Conversation.last_message_at), desc(models.Conversation.id))
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    unread_total = (
        db.query(models.Conversation)
        .filter(
            models.Conversation.hospital_id == hospital_code,
            models.Conversation.status == "open",
            models.Conversation.unread_count > 0,
        )
        .count()
    )
    users = _user_map(db)
    return {
        "items": [conversation_summary_out(c, users) for c in items],
        "total": total,
        "unread_conversations": unread_total,
        "page": page,
        "page_size": page_size,
    }


@router.get("/{hospital_code}/conversations/{conversation_id}")
def get_conversation_detail(
    hospital_code: str,
    conversation_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    _require_hospital_staff(db, hospital_code, current_user)
    conv = get_conversation(db, hospital_code, conversation_id)
    users = _user_map(db)
    messages = (
        db.query(models.ConversationMessage)
        .filter(models.ConversationMessage.conversation_id == conv.id)
        .order_by(models.ConversationMessage.sent_at.asc(), models.ConversationMessage.id.asc())
        .all()
    )
    lead_detail = None
    if conv.lead:
        camps = (
            {conv.lead.campaign_id: conv.lead.marketing_campaign}
            if conv.lead.campaign_id and conv.lead.marketing_campaign
            else {}
        )
        lead_detail = lead_out(conv.lead, users, camps, {conv.lead.id: conv.id})
        lead_detail["follow_ups"] = [
            {
                "id": f.id,
                "title": f.title,
                "notes": f.notes,
                "due_date": iso(f.due_date),
                "due_time": f.due_time,
                "priority": f.priority,
                "status": f.status,
                "assigned_to_id": f.assigned_to_id,
                "assigned_to_name": users.get(f.assigned_to_id) if f.assigned_to_id else None,
            }
            for f in sorted(conv.lead.follow_ups, key=lambda x: (x.due_date, x.id))
        ]
        lead_detail["appointments"] = [
            {
                "id": a.id,
                "appointment_ref": a.appointment_ref,
                "department": a.department,
                "appointment_date": iso(a.appointment_date),
                "slot_time": a.slot_time,
                "visit_type": a.visit_type,
                "status": a.status,
                "notes": a.notes,
            }
            for a in sorted(conv.lead.lead_appointments, key=lambda x: x.created_at or utcnow(), reverse=True)
        ]
        lead_detail["source_events"] = [
            {
                "id": e.id,
                "source_channel": e.source_channel,
                "event_type": e.event_type,
                "is_original_source": e.is_original_source,
                "utm_campaign": e.utm_campaign,
                "enquiry_summary": e.enquiry_summary,
                "recorded_at": iso(e.recorded_at),
            }
            for e in sorted(conv.lead.source_events, key=lambda x: x.recorded_at, reverse=True)
        ]

    contact = conv.contact
    return {
        "conversation": conversation_summary_out(conv, users),
        "contact": {
            "id": contact.id,
            "full_name": contact.full_name,
            "phone": contact.phone_display,
            "email": contact.normalized_email,
            "locality": contact.locality,
            "preferred_language": contact.preferred_language,
            "whatsapp_id": contact.whatsapp_id,
        } if contact else None,
        "lead": lead_detail,
        "messages": [message_out(m) for m in messages],
    }


@router.post("/{hospital_code}/conversations/{conversation_id}/messages")
def post_conversation_message(
    hospital_code: str,
    conversation_id: int,
    body: SendMessageRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    _require_hospital_staff(db, hospital_code, current_user)
    conv = get_conversation(db, hospital_code, conversation_id)
    msg = send_reply(
        db,
        hospital_code,
        conv,
        current_user,
        body.body,
        ai_generated=body.ai_generated,
        approved=body.approved,
        category=body.category,
    )
    db.commit()
    log_audit_event(
        db,
        actor_email=current_user.email,
        action="SIMULATED_WHATSAPP_REPLY",
        entity_type="Conversation",
        entity_id=conv.conversation_code,
        details=f"ai_draft={body.ai_generated}; len={len(body.body)}",
        ip_address=request.client.host if request.client else None,
        user_id=current_user.id,
    )
    users = _user_map(db)
    return {
        "message": message_out(msg),
        "conversation": conversation_summary_out(conv, users),
    }


@router.patch("/{hospital_code}/conversations/{conversation_id}")
def patch_conversation(
    hospital_code: str,
    conversation_id: int,
    body: ConversationPatchRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    _require_hospital_staff(db, hospital_code, current_user)
    conv = get_conversation(db, hospital_code, conversation_id)

    if body.mark_read is True:
        conv.unread_count = 0
    elif body.mark_read is False and (conv.unread_count or 0) == 0:
        conv.unread_count = 1

    if body.status is not None:
        if body.status not in ("open", "closed"):
            raise HTTPException(status_code=422, detail="Conversation status must be 'open' or 'closed'.")
        if conv.status != body.status:
            conv.status = body.status
            if conv.lead:
                from .services import record_activity
                record_activity(
                    db,
                    conv.lead,
                    "conversation",
                    f"WhatsApp conversation marked {body.status}",
                    user=current_user,
                )

    if body.unassign:
        conv.assigned_to_id = None
        if conv.lead:
            assign_lead(db, conv.lead, None, current_user)
    elif body.assigned_to_id is not None:
        validate_staff(db, body.assigned_to_id)
        conv.assigned_to_id = body.assigned_to_id
        if conv.lead:
            assign_lead(db, conv.lead, body.assigned_to_id, current_user)

    if body.lead_stage is not None and conv.lead:
        change_stage(db, conv.lead, body.lead_stage, current_user, reason="Updated from WhatsApp Inbox")

    if body.internal_note and body.internal_note.strip() and conv.lead:
        add_note(db, conv.lead, body.internal_note, current_user)

    conv.updated_at = utcnow()
    db.commit()
    users = _user_map(db)
    return {"conversation": conversation_summary_out(conv, users)}


@router.post("/{hospital_code}/conversations/{conversation_id}/suggest-reply")
def suggest_conversation_reply(
    hospital_code: str,
    conversation_id: int,
    body: Optional[SuggestReplyRequest] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    hospital = _require_hospital_staff(db, hospital_code, current_user)
    conv = get_conversation(db, hospital_code, conversation_id)
    messages = (
        db.query(models.ConversationMessage)
        .filter(models.ConversationMessage.conversation_id == conv.id)
        .order_by(models.ConversationMessage.sent_at.asc(), models.ConversationMessage.id.asc())
        .all()
    )
    return suggest_reply(hospital, conv, messages, custom_instruction=body.instruction if body else None)


# ---------------------------------------------------------------------------
# Unified Hospital Lead Pipeline
# ---------------------------------------------------------------------------
@router.get("/{hospital_code}/leads")
def list_hospital_leads(
    hospital_code: str,
    search: Optional[str] = Query(None),
    stage: Optional[str] = Query(None),
    source: Optional[str] = Query(None),
    campaign_id: Optional[int] = Query(None),
    assigned_to_id: Optional[int] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    _require_hospital_staff(db, hospital_code, current_user)
    q = db.query(models.Lead).filter(models.Lead.hospital_id == hospital_code)
    if stage:
        if stage not in STAGES:
            raise HTTPException(status_code=422, detail=f"Invalid stage. Allowed: {', '.join(STAGES)}")
        q = q.filter(models.Lead.stage == stage)
    if source:
        if source not in SOURCES:
            raise HTTPException(status_code=422, detail=f"Invalid source. Allowed: {', '.join(SOURCES)}")
        q = q.filter(models.Lead.source == source)
    if campaign_id is not None:
        q = q.filter(models.Lead.campaign_id == campaign_id)
    if assigned_to_id is not None:
        q = q.filter(models.Lead.assigned_rep_id == assigned_to_id)
    if search and search.strip():
        s = f"%{search.strip()}%"
        q = q.filter(
            or_(
                models.Lead.contact_name.ilike(s),
                models.Lead.phone.ilike(s),
                models.Lead.email.ilike(s),
                models.Lead.lead_code.ilike(s),
                models.Lead.specialty.ilike(s),
            )
        )

    total = q.count()
    leads = (
        q.order_by(desc(models.Lead.last_interaction_at), desc(models.Lead.created_at), desc(models.Lead.id))
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    users = _user_map(db)
    campaigns = {
        c.id: c
        for c in db.query(models.MarketingCampaign)
        .filter(models.MarketingCampaign.hospital_id == hospital_code)
        .all()
    }
    conv_ids = _conv_id_map(db, hospital_code, [l.id for l in leads])

    all_hosp_leads = db.query(models.Lead.stage).filter(models.Lead.hospital_id == hospital_code).all()
    stage_counts = {s: 0 for s in STAGES}
    for (st,) in all_hosp_leads:
        stage_counts[st] = stage_counts.get(st, 0) + 1

    return {
        "items": [lead_out(l, users, campaigns, conv_ids) for l in leads],
        "total": total,
        "page": page,
        "page_size": page_size,
        "stage_counts": stage_counts,
        "stages": STAGES,
        "sources": SOURCES,
    }


@router.get("/{hospital_code}/leads/{lead_id}")
def get_hospital_lead_detail(
    hospital_code: str,
    lead_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    _require_hospital_staff(db, hospital_code, current_user)
    lead = get_lead(db, hospital_code, lead_id)
    users = _user_map(db)
    camps = {lead.campaign_id: lead.marketing_campaign} if lead.campaign_id and lead.marketing_campaign else {}
    conv_ids = _conv_id_map(db, hospital_code, [lead.id])
    out = lead_out(lead, users, camps, conv_ids)
    out["source_events"] = [
        {
            "id": e.id,
            "external_event_id": e.external_event_id,
            "source_channel": e.source_channel,
            "event_type": e.event_type,
            "is_original_source": e.is_original_source,
            "campaign_id": e.campaign_id,
            "campaign_name": e.campaign.name if e.campaign else None,
            "utm_source": e.utm_source,
            "utm_medium": e.utm_medium,
            "utm_campaign": e.utm_campaign,
            "enquiry_summary": e.enquiry_summary,
            "recorded_at": iso(e.recorded_at),
        }
        for e in sorted(lead.source_events, key=lambda x: x.recorded_at, reverse=True)
    ]
    out["activities"] = [
        {
            "id": a.id,
            "activity_type": a.activity_type,
            "title": a.title,
            "description": a.description,
            "actor_name": a.actor_name,
            "metadata": a.metadata_json,
            "created_at": iso(a.created_at),
        }
        for a in sorted(lead.activities, key=lambda x: (x.created_at or utcnow(), x.id), reverse=True)
    ]
    out["follow_ups"] = [
        {
            "id": f.id,
            "title": f.title,
            "notes": f.notes,
            "due_date": iso(f.due_date),
            "due_time": f.due_time,
            "priority": f.priority,
            "status": f.status,
            "assigned_to_id": f.assigned_to_id,
            "assigned_to_name": users.get(f.assigned_to_id) if f.assigned_to_id else None,
            "completed_at": iso(f.completed_at),
        }
        for f in sorted(lead.follow_ups, key=lambda x: (x.due_date, x.id))
    ]
    out["appointments"] = [
        {
            "id": a.id,
            "appointment_ref": a.appointment_ref,
            "department": a.department,
            "appointment_date": iso(a.appointment_date),
            "slot_time": a.slot_time,
            "visit_type": a.visit_type,
            "status": a.status,
            "notes": a.notes,
            "created_at": iso(a.created_at),
        }
        for a in sorted(lead.lead_appointments, key=lambda x: x.created_at or utcnow(), reverse=True)
    ]
    return out


@router.patch("/{hospital_code}/leads/{lead_id}")
def patch_hospital_lead(
    hospital_code: str,
    lead_id: int,
    body: LeadPatchRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    _require_hospital_staff(db, hospital_code, current_user)
    lead = get_lead(db, hospital_code, lead_id)

    if body.stage is not None:
        change_stage(db, lead, body.stage, current_user, reason=body.reason)
    if body.unassign:
        assign_lead(db, lead, None, current_user)
    elif body.assigned_to_id is not None:
        assign_lead(db, lead, body.assigned_to_id, current_user)
    if body.note and body.note.strip():
        add_note(db, lead, body.note, current_user)

    db.commit()
    log_audit_event(
        db,
        actor_email=current_user.email,
        action="HOSPITAL_LEAD_UPDATED",
        entity_type="Lead",
        entity_id=lead.lead_code or str(lead.id),
        details=f"stage={lead.stage}; assigned={lead.assigned_rep_id}",
        ip_address=request.client.host if request.client else None,
        user_id=current_user.id,
    )
    return get_hospital_lead_detail(hospital_code, lead_id, db=db, current_user=current_user)


@router.post("/{hospital_code}/leads/{lead_id}/follow-ups")
def create_lead_follow_up(
    hospital_code: str,
    lead_id: int,
    body: FollowUpCreateRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    _require_hospital_staff(db, hospital_code, current_user)
    lead = get_lead(db, hospital_code, lead_id)
    fu = create_follow_up(
        db,
        lead,
        current_user,
        title=body.title,
        due_date=body.due_date,
        due_time=body.due_time,
        notes=body.notes,
        priority=body.priority,
        assigned_to_id=body.assigned_to_id,
    )
    db.commit()
    users = _user_map(db)
    return {
        "id": fu.id,
        "title": fu.title,
        "notes": fu.notes,
        "due_date": iso(fu.due_date),
        "due_time": fu.due_time,
        "priority": fu.priority,
        "status": fu.status,
        "assigned_to_id": fu.assigned_to_id,
        "assigned_to_name": users.get(fu.assigned_to_id) if fu.assigned_to_id else None,
    }


@router.patch("/{hospital_code}/leads/{lead_id}/follow-ups/{follow_up_id}")
def patch_lead_follow_up(
    hospital_code: str,
    lead_id: int,
    follow_up_id: int,
    body: FollowUpPatchRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    _require_hospital_staff(db, hospital_code, current_user)
    fu = (
        db.query(models.FollowUp)
        .filter(
            models.FollowUp.id == follow_up_id,
            models.FollowUp.lead_id == lead_id,
            models.FollowUp.hospital_id == hospital_code,
        )
        .first()
    )
    if not fu:
        raise HTTPException(status_code=404, detail="Follow-up not found")
    update_follow_up(db, fu, body.status, current_user)
    db.commit()
    return {"id": fu.id, "status": fu.status, "completed_at": iso(fu.completed_at)}


@router.post("/{hospital_code}/leads/{lead_id}/appointments")
def create_lead_appointment(
    hospital_code: str,
    lead_id: int,
    body: AppointmentCreateRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    _require_hospital_staff(db, hospital_code, current_user)
    lead = get_lead(db, hospital_code, lead_id)
    appt = create_appointment(
        db,
        lead,
        current_user,
        department=body.department,
        appointment_date=body.appointment_date,
        slot_time=body.slot_time,
        visit_type=body.visit_type,
        status=body.status,
        notes=body.notes,
    )
    db.commit()
    return {
        "id": appt.id,
        "appointment_ref": appt.appointment_ref,
        "department": appt.department,
        "appointment_date": iso(appt.appointment_date),
        "slot_time": appt.slot_time,
        "visit_type": appt.visit_type,
        "status": appt.status,
        "notes": appt.notes,
        "lead_stage": lead.stage,
    }


# ---------------------------------------------------------------------------
# Simulated Demo Events Engine (Restricted to authorised demo operators)
# ---------------------------------------------------------------------------
@router.post("/{hospital_code}/demo/events")
def trigger_demo_event(
    hospital_code: str,
    body: DemoEventRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    hospital = _require_hospital_staff(db, hospital_code, current_user)
    _require_demo_operator(current_user)

    ev = body.event_type
    overrides = {
        k: v
        for k, v in {
            "campaign_code": body.campaign_code,
            "full_name": body.full_name,
            "phone": body.phone,
            "email": body.email,
            "department": body.department,
            "channel": body.channel,
            "form_type": body.form_type,
            "message": body.message,
        }.items()
        if v is not None and str(v).strip() != ""
    }
    users = _user_map(db)
    result: Dict[str, Any] = {"event_type": ev, "simulated": True}

    if ev == "meta_lead":
        campaigns = (
            db.query(models.MarketingCampaign)
            .filter(models.MarketingCampaign.hospital_id == hospital_code, models.MarketingCampaign.status == "Active")
            .all()
        )
        if not campaigns:
            campaigns = db.query(models.MarketingCampaign).filter(models.MarketingCampaign.hospital_id == hospital_code).all()
        adapter = get_adapter(PROVIDER_META, hospital_code, hospital.integration_mode)
        payload = adapter.generate_lead_form_submission(
            [
                {
                    "campaign_code": c.campaign_code,
                    "daily_budget_inr": c.daily_budget_inr,
                    "department": c.department,
                    "lead_form_name": c.lead_form_name,
                }
                for c in campaigns
            ],
            overrides=overrides,
        )
        res = process_meta_lead(db, hospital_code, payload)
        db.commit()
        lead = res["lead"]
        result.update({
            "lead_created": res["lead_created"],
            "deduplicated": not res["lead_created"],
            "lead": lead_out(lead, users, {res["campaign"].id: res["campaign"]}),
            "campaign_name": res["campaign"].name,
            "message": (
                f"Simulated Meta Lead Ads submission for {lead.contact_name} ({res['campaign'].name}). "
                + ("Created new CRM lead." if res["lead_created"] else "Matched existing contact — added source interaction without duplicating lead.")
            ),
        })

    elif ev == "website_enquiry":
        adapter = get_adapter(PROVIDER_GA4, hospital_code, hospital.integration_mode)
        payload = adapter.generate_website_enquiry(overrides=overrides)
        res = process_website_enquiry(db, hospital_code, payload)
        db.commit()
        lead = res["lead"]
        result.update({
            "lead_created": res["lead_created"],
            "deduplicated": not res["lead_created"],
            "channel": res["channel"],
            "lead": lead_out(lead, users),
            "message": (
                f"Simulated website enquiry ({res['channel']}) for {lead.contact_name}. "
                + ("Created new CRM lead." if res["lead_created"] else "Matched existing contact — recorded interaction on existing lead.")
            ),
        })

    elif ev == "whatsapp_message":
        adapter = get_adapter(PROVIDER_WHATSAPP, hospital_code, hospital.integration_mode)
        payload = adapter.generate_inbound_message(overrides=overrides)
        res = receive_whatsapp_message(db, hospital_code, payload)
        db.commit()
        result.update({
            "conversation_created": res["conversation_created"],
            "lead_created": res["lead_created"],
            "deduplicated": not res["lead_created"],
            "conversation": conversation_summary_out(res["conversation"], users),
            "message_record": message_out(res["message"]),
            "lead": lead_out(res["lead"], users, conv_ids={res["lead"].id: res["conversation"].id}),
            "message": (
                f"Simulated inbound WhatsApp message from {res['conversation'].contact.full_name}. "
                + ("New lead & conversation created." if res["lead_created"] else "Matched existing CRM lead & appended to WhatsApp thread.")
            ),
        })

    elif ev == "sync_all":
        logs = [run_sync(db, hospital_code, p, user=current_user, trigger="demo_sync_all") for p in PROVIDERS]
        db.commit()
        result.update({
            "sync_logs": [sync_log_out(l) for l in logs],
            "message": "Synchronised Meta Ads, Google Analytics, and WhatsApp Business (Demo / Sandbox).",
        })

    elif ev == "sync_failure":
        provider = body.provider if body.provider in PROVIDERS else PROVIDER_META
        log = run_sync(db, hospital_code, provider, user=current_user, inject_failure=True, trigger="demo_failure_simulation")
        db.commit()
        result.update({
            "sync_log": sync_log_out(log),
            "provider": provider,
            "message": log.error_detail or log.summary,
        })

    elif ev == "retry_sync":
        provider = body.provider if body.provider in PROVIDERS else PROVIDER_META
        log = run_sync(db, hospital_code, provider, user=current_user, inject_failure=False, trigger="retry_sync")
        db.commit()
        result.update({
            "sync_log": sync_log_out(log),
            "provider": provider,
            "message": f"Retry succeeded for {provider}: {log.summary}",
        })

    else:
        raise HTTPException(
            status_code=422,
            detail="Unsupported demo event_type. Use meta_lead, website_enquiry, whatsapp_message, sync_all, sync_failure, or retry_sync.",
        )

    log_audit_event(
        db,
        actor_email=current_user.email,
        action="SIMULATED_DEMO_EVENT",
        entity_type="Hospital",
        entity_id=hospital_code,
        details=f"event_type={ev}",
        ip_address=request.client.host if request.client else None,
        user_id=current_user.id,
    )
    return result
