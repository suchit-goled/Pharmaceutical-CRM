"""
Reproducible, idempotent demo dataset seed for Aarogya Multispeciality Hospital (HOSP-001).

Generates:
- 1 hospital (HOSP-001, Bengaluru, Demo / Sandbox)
- 3 simulated integrations (meta_ads, google_analytics, whatsapp_business)
- 5 Meta Ads campaigns + 30 days of daily insights
- 30 days of GA4 aggregated daily analytics & 5 acquisition channels
- ~145 unique synthetic leads across 30 days (with ~15 multi-channel deduplicated touches)
- 38 WhatsApp conversations with inbound & outbound messages (including 1 urgent unread enquiry)
- Lead activities, follow-up tasks, appointment records, and initial sync logs

Safe to execute repeatedly without duplicating records:
    python -m hospital_marketing.seed
"""
import hashlib
import logging
import random
from datetime import date, datetime, timedelta

from sqlalchemy import func
from sqlalchemy.orm import Session

import models
from . import DEFAULT_HOSPITAL_CODE
from .adapters import (
    CHANNEL_UTM, GA4_CHANNELS, LANDING_PAGES, PROVIDER_GA4, PROVIDER_META,
    PROVIDER_WHATSAPP, MockGA4Adapter, MockMetaAdsAdapter,
)
from .ai_reply import DEFAULT_KNOWLEDGE_BASE
from .services import (
    _meta_form_events_on, _refresh_website_event_counts, _upsert_campaign_metric,
    apply_ga4_report, change_stage, create_appointment, create_follow_up,
    process_meta_lead, process_website_enquiry, receive_whatsapp_message,
    send_reply, today, utcnow,
)
from .synthetic_data import (
    DEPARTMENTS, FIRST_NAMES, FOLLOW_UP_INBOUND, LAST_NAMES, LOCALITIES,
    URGENT_THREAD, WEBSITE_MESSAGES, WHATSAPP_THREADS,
)

logger = logging.getLogger("hospital_marketing.seed")

SEED_CAMPAIGNS = [
    {
        "campaign_code": "CAMP-META-001",
        "name": "General Health Checkup",
        "objective": "Lead Generation",
        "department": "Preventive Health Checkup",
        "status": "Active",
        "budget_inr": 90000.0,
        "daily_budget_inr": 3000.0,
        "lead_form_name": "Full Body Health Checkup Enquiry",
        "utm_campaign": "general_health_checkup",
        "days_active": 30,
    },
    {
        "campaign_code": "CAMP-META-002",
        "name": "Cardiology Consultation Awareness",
        "objective": "Lead Generation",
        "department": "Cardiology",
        "status": "Active",
        "budget_inr": 105000.0,
        "daily_budget_inr": 3500.0,
        "lead_form_name": "Cardiology OPD Consultation Form",
        "utm_campaign": "cardiology_consultation_awareness",
        "days_active": 30,
    },
    {
        "campaign_code": "CAMP-META-003",
        "name": "Orthopaedic Consultation",
        "objective": "Lead Generation",
        "department": "Orthopaedics",
        "status": "Active",
        "budget_inr": 75000.0,
        "daily_budget_inr": 2500.0,
        "lead_form_name": "Joint & Spine Consultation Form",
        "utm_campaign": "orthopaedic_consultation",
        "days_active": 30,
    },
    {
        "campaign_code": "CAMP-META-004",
        "name": "Dental Care Awareness",
        "objective": "Lead Generation",
        "department": "Dental Care",
        "status": "Active",
        "budget_inr": 54000.0,
        "daily_budget_inr": 1800.0,
        "lead_form_name": "Dental Checkup Appointment Form",
        "utm_campaign": "dental_care_awareness",
        "days_active": 30,
    },
    {
        "campaign_code": "CAMP-META-005",
        "name": "Women's Health Awareness",
        "objective": "Lead Generation",
        "department": "Obstetrics & Gynaecology",
        "status": "Paused",
        "budget_inr": 60000.0,
        "daily_budget_inr": 2200.0,
        "lead_form_name": "Women's Wellness & Gynaecology Form",
        "utm_campaign": "womens_health_awareness",
        "days_active": 24,
    },
]


def _seed_phone(idx: int) -> str:
    # Guaranteed unique deterministic 10-digit Indian synthetic number in +91 90000 xxxxx
    return f"+91 90000 {10000 + idx:05d}"


def _seed_person(rng: random.Random, idx: int) -> dict:
    first = FIRST_NAMES[idx % len(FIRST_NAMES)]
    last = LAST_NAMES[(idx * 7 + rng.randint(0, 5)) % len(LAST_NAMES)]
    return {
        "full_name": f"{first} {last}",
        "phone": _seed_phone(idx),
        "email": f"{first.lower()}.{last.lower()}.{idx}@example.com",
        "locality": LOCALITIES[idx % len(LOCALITIES)],
    }


def _ensure_hospital_and_integrations(db: Session, ref_now: datetime) -> models.Hospital:
    hospital = db.query(models.Hospital).filter(
        models.Hospital.hospital_code == DEFAULT_HOSPITAL_CODE
    ).first()
    if not hospital:
        hospital = models.Hospital(
            hospital_code=DEFAULT_HOSPITAL_CODE,
            name="Aarogya Multispeciality Hospital",
            location="Bengaluru",
            address="No. 18, Outer Ring Road, Bellandur, Bengaluru, Karnataka 560103",
            city="Bengaluru",
            state="Karnataka",
            pin_code="560103",
            phone="+91 80 4000 1000",
            whatsapp_number="+91 90000 00001",
            email="care.desk@aarogyahospital.example.com",
            website_url="https://aarogyahospital.example.com",
            integration_mode="Demo / Sandbox",
            knowledge_base=DEFAULT_KNOWLEDGE_BASE,
        )
        db.add(hospital)
        db.flush()

    integ_specs = [
        {
            "provider": PROVIDER_META,
            "display_name": "Meta Ads",
            "account_name": "Aarogya Multispeciality Hospital — Demo Ad Account",
            "account_id": "act_demo_9001001",
            "website_identifier": None,
            "phone_identifier": None,
            "config_json": {"mode": "Demo / Sandbox", "currency": "INR", "ad_account_tz": "Asia/Kolkata"},
        },
        {
            "provider": PROVIDER_GA4,
            "display_name": "Google Analytics",
            "account_name": "Aarogya Hospital Web Property (Demo)",
            "account_id": "G-DEMO001HOSP",
            "website_identifier": "aarogyahospital.example.com",
            "phone_identifier": None,
            "config_json": {"mode": "Demo / Sandbox", "measurement_id": "G-DEMO001HOSP", "pii_redacted": True},
        },
        {
            "provider": PROVIDER_WHATSAPP,
            "display_name": "WhatsApp Business",
            "account_name": "Aarogya Patient Desk (Demo)",
            "account_id": "waba_demo_9001001",
            "website_identifier": None,
            "phone_identifier": "+91 90000 00001 (Demo WABA)",
            "config_json": {"mode": "Demo / Sandbox", "phone_number_id": "pn_demo_9001001"},
        },
    ]
    for spec in integ_specs:
        integ = db.query(models.HospitalIntegration).filter(
            models.HospitalIntegration.hospital_id == DEFAULT_HOSPITAL_CODE,
            models.HospitalIntegration.provider == spec["provider"],
        ).first()
        if not integ:
            integ = models.HospitalIntegration(
                hospital_id=DEFAULT_HOSPITAL_CODE,
                provider=spec["provider"],
                display_name=spec["display_name"],
                account_name=spec["account_name"],
                account_id=spec["account_id"],
                website_identifier=spec["website_identifier"],
                phone_identifier=spec["phone_identifier"],
                integration_mode="Demo / Sandbox",
                sync_status="Synced",
                last_sync_at=ref_now - timedelta(minutes=18),
                config_json=spec["config_json"],
            )
            db.add(integ)
            db.flush()

            sync_code = f"SYNC-SEED-{spec['provider'].upper()[:6]}"
            if not db.query(models.IntegrationSyncLog).filter(models.IntegrationSyncLog.sync_code == sync_code).first():
                db.add(models.IntegrationSyncLog(
                    hospital_id=DEFAULT_HOSPITAL_CODE,
                    integration_id=integ.id,
                    provider=spec["provider"],
                    sync_code=sync_code,
                    trigger_type="initial_seed",
                    status="SUCCESS",
                    records_processed=30,
                    summary=f"Initial Demo / Sandbox sync completed for {spec['display_name']}.",
                    started_at=ref_now - timedelta(minutes=19),
                    completed_at=ref_now - timedelta(minutes=18),
                ))
    db.flush()
    return hospital


def seed_hospital_marketing(db: Session, force_if_empty: bool = True) -> dict:
    """Populate deterministic demo data for HOSP-001. Safe to call multiple times."""
    ref_now = utcnow()
    ref_date = ref_now.date()
    hospital = _ensure_hospital_and_integrations(db, ref_now)

    existing_leads_count = db.query(func.count(models.Lead.id)).filter(
        models.Lead.hospital_id == DEFAULT_HOSPITAL_CODE
    ).scalar() or 0
    if force_if_empty and existing_leads_count >= 100:
        db.commit()
        return {
            "status": "already_seeded",
            "hospital_id": DEFAULT_HOSPITAL_CODE,
            "leads": existing_leads_count,
        }

    rng = random.Random(20261218)
    staff_users = db.query(models.User).filter(
        models.User.role.in_(["SALES_REP", "ADMIN", "MEDICAL_DIRECTOR"]),
        models.User.is_active == True,  # noqa: E712
    ).order_by(models.User.id.asc()).all()
    rep_users = [u for u in staff_users if u.role == "SALES_REP"] or staff_users
    actor_user = next((u for u in staff_users if u.role == "ADMIN"), staff_users[0] if staff_users else None)

    # 1. Campaigns
    campaigns: list[models.MarketingCampaign] = []
    for spec in SEED_CAMPAIGNS:
        camp = db.query(models.MarketingCampaign).filter(
            models.MarketingCampaign.campaign_code == spec["campaign_code"]
        ).first()
        start_d = ref_date - timedelta(days=29)
        end_d = start_d + timedelta(days=spec["days_active"] - 1) if spec["status"] == "Paused" else (ref_date + timedelta(days=15))
        if not camp:
            camp = models.MarketingCampaign(
                hospital_id=DEFAULT_HOSPITAL_CODE,
                campaign_code=spec["campaign_code"],
                platform="Meta Ads",
                name=spec["name"],
                objective=spec["objective"],
                department=spec["department"],
                status=spec["status"],
                budget_inr=spec["budget_inr"],
                daily_budget_inr=spec["daily_budget_inr"],
                start_date=start_d,
                end_date=end_d,
                lead_form_name=spec["lead_form_name"],
                utm_campaign=spec["utm_campaign"],
                updated_at=datetime.combine(end_d, datetime.min.time()) if spec["status"] == "Paused" else ref_now,
            )
            db.add(camp)
            db.flush()
        campaigns.append(camp)

    # 2. 30 days of GA4 analytics (channels, landing pages, devices, geo)
    ga4_adapter = MockGA4Adapter(DEFAULT_HOSPITAL_CODE)
    for offset in range(29, -1, -1):
        d = ref_date - timedelta(days=offset)
        existing_day = db.query(models.WebsiteDailyAnalytics).filter(
            models.WebsiteDailyAnalytics.hospital_id == DEFAULT_HOSPITAL_CODE,
            models.WebsiteDailyAnalytics.metric_date == d,
        ).first()
        if not existing_day:
            report = ga4_adapter.fetch_daily_report(d)
            apply_ga4_report(db, DEFAULT_HOSPITAL_CODE, d, report)

    # 3. 145 unique synthetic leads across 30 days
    #    - 72 Meta Ads leads
    #    - 35 Website form leads
    #    - 38 WhatsApp-origin leads (plus 12 multi-channel deduplicated contacts from Meta/Website!)
    total_unique = 145
    stage_pool = (
        ["New"] * 28
        + ["Contacted"] * 26
        + ["Qualified"] * 26
        + ["Appointment Booked"] * 24
        + ["Converted"] * 28
        + ["Lost"] * 13
    )
    rng.shuffle(stage_pool)

    created_leads: list[models.Lead] = []
    meta_leads_list: list[tuple[models.Lead, dict]] = []
    web_leads_list: list[tuple[models.Lead, dict]] = []

    for idx in range(total_unique):
        person = _seed_person(rng, idx + 1)
        days_ago = int((idx * 29) / total_unique)
        # Keep more recent activity weighted nicely across all 30 days
        created_at = ref_now - timedelta(days=days_ago, hours=rng.randint(1, 10), minutes=rng.randint(0, 55))
        rep = rep_users[idx % len(rep_users)] if rep_users else None
        rep_id = rep.id if rep else None

        if idx < 72:
            camp = campaigns[idx % len(campaigns)]
            # Respect paused campaign date window
            if camp.status == "Paused" and days_ago < 6:
                camp = campaigns[idx % 4]
            payload = {
                "leadgen_id": f"seed_meta_{idx:04d}",
                "campaign_id": camp.campaign_code,
                "form_name": camp.lead_form_name,
                "field_data": {
                    "full_name": person["full_name"],
                    "phone_number": person["phone"],
                    "email": person["email"],
                    "department": camp.department,
                    "preferred_time": rng.choice(["Morning", "Afternoon", "Evening"]),
                },
            }
            res = process_meta_lead(db, DEFAULT_HOSPITAL_CODE, payload, occurred_at=created_at, assigned_rep_id=rep_id)
            lead = res["lead"]
            meta_leads_list.append((lead, person))
        elif idx < 107:
            ch = rng.choices(GA4_CHANNELS, weights=[38, 22, 15, 17, 8])[0]
            utm_src, utm_med = CHANNEL_UTM[ch]
            form_type = "appointment_request" if idx % 3 != 0 else "contact_enquiry"
            dept = DEPARTMENTS[idx % len(DEPARTMENTS)]
            payload = {
                "submission_id": f"seed_web_{idx:04d}",
                "form_type": form_type,
                "full_name": person["full_name"],
                "phone": person["phone"],
                "email": person["email"],
                "department": dept,
                "message": WEBSITE_MESSAGES[idx % len(WEBSITE_MESSAGES)],
                "landing_page": "/book-appointment" if form_type == "appointment_request" else "/contact-us",
                "utm_source": utm_src,
                "utm_medium": utm_med,
                "utm_campaign": "aarogya_search_demo" if ch == "Paid Search" else ("aarogya_awareness" if ch == "Paid Social" else None),
            }
            res = process_website_enquiry(
                db, DEFAULT_HOSPITAL_CODE, payload, occurred_at=created_at, assigned_rep_id=rep_id, refresh_counts=False
            )
            lead = res["lead"]
            web_leads_list.append((lead, person))
        else:
            # WhatsApp-origin lead + conversation
            wa_idx = idx - 107  # 0..37 (38 total WhatsApp-origin)
            is_urgent_seed = (wa_idx == 37)
            if is_urgent_seed:
                cat, inbound_text, _ = URGENT_THREAD
                msg_time = ref_now - timedelta(minutes=12)
            else:
                cat, inbound_text, _ = WHATSAPP_THREADS[wa_idx % len(WHATSAPP_THREADS)]
                msg_time = created_at

            res = receive_whatsapp_message(
                db,
                DEFAULT_HOSPITAL_CODE,
                {
                    "wa_message_id": f"wamid.SEED_IN_{wa_idx:04d}",
                    "from": person["phone"],
                    "profile_name": person["full_name"],
                    "text": inbound_text,
                },
                occurred_at=msg_time,
                assigned_rep_id=rep_id,
                category=cat,
            )
            lead = res["lead"]
            lead.specialty = DEPARTMENTS[idx % len(DEPARTMENTS)]
            conv = res["conversation"]

            # Most conversations have an employee reply (so avg FRT is realistic, ~4–18 mins)
            # Keep last 7 conversations unread (including the urgent one) for live inbox demo!
            if not is_urgent_seed and wa_idx < 31:
                _, _, staff_reply = WHATSAPP_THREADS[wa_idx % len(WHATSAPP_THREADS)]
                reply_time = msg_time + timedelta(minutes=rng.randint(3, 19))
                if reply_time > ref_now:
                    reply_time = ref_now - timedelta(minutes=2)
                send_reply(
                    db,
                    DEFAULT_HOSPITAL_CODE,
                    conv,
                    rep or actor_user,
                    staff_reply,
                    ai_generated=(wa_idx % 2 == 0),
                    approved=True,
                    category=cat,
                    at=reply_time,
                )
                # Add a second inbound + optional close for some conversations
                if wa_idx % 3 == 0:
                    follow_text = FOLLOW_UP_INBOUND[wa_idx % len(FOLLOW_UP_INBOUND)]
                    t2 = reply_time + timedelta(minutes=rng.randint(8, 40))
                    if t2 <= ref_now:
                        receive_whatsapp_message(
                            db,
                            DEFAULT_HOSPITAL_CODE,
                            {
                                "wa_message_id": f"wamid.SEED_IN2_{wa_idx:04d}",
                                "from": person["phone"],
                                "profile_name": person["full_name"],
                                "text": follow_text,
                            },
                            occurred_at=t2,
                            category=cat,
                        )
                        if wa_idx < 20:
                            conv.unread_count = 0
                        if wa_idx < 8:
                            conv.status = "closed"

        created_leads.append(lead)

    # 4. Multi-channel deduplication touches (same synthetic contacts returning on Website / WhatsApp)
    #    8 Meta Ads leads also start a WhatsApp thread (46 WhatsApp conversations total, 0 duplicate leads!)
    for m_idx, (m_lead, person) in enumerate(meta_leads_list[:8]):
        cat, inbound_text, staff_reply = WHATSAPP_THREADS[m_idx % len(WHATSAPP_THREADS)]
        t_in = m_lead.created_at + timedelta(hours=rng.randint(2, 18))
        if t_in > ref_now:
            t_in = ref_now - timedelta(minutes=25)
        res = receive_whatsapp_message(
            db,
            DEFAULT_HOSPITAL_CODE,
            {
                "wa_message_id": f"wamid.SEED_MULTI_WA_{m_idx:04d}",
                "from": person["phone"],
                "profile_name": person["full_name"],
                "text": inbound_text,
            },
            occurred_at=t_in,
            category=cat,
        )
        if m_idx < 6:
            t_out = min(ref_now - timedelta(minutes=4), t_in + timedelta(minutes=rng.randint(4, 15)))
            send_reply(db, DEFAULT_HOSPITAL_CODE, res["conversation"], rep_users[m_idx % len(rep_users)], staff_reply,
                       ai_generated=True, approved=True, category=cat, at=t_out)

    #    5 Website leads also submit a Meta Ads form (tests cross-channel deduplication in reverse)
    for w_idx, (w_lead, person) in enumerate(web_leads_list[:5]):
        camp = campaigns[w_idx % len(campaigns)]
        t_meta = min(ref_now - timedelta(hours=1), w_lead.created_at + timedelta(hours=6))
        process_meta_lead(
            db,
            DEFAULT_HOSPITAL_CODE,
            {
                "leadgen_id": f"seed_multi_meta_{w_idx:04d}",
                "campaign_id": camp.campaign_code,
                "form_name": camp.lead_form_name,
                "field_data": {
                    "full_name": person["full_name"],
                    "phone_number": person["phone"],
                    "email": person["email"],
                    "department": camp.department,
                    "preferred_time": "Morning",
                },
            },
            occurred_at=t_meta,
        )

    # 5. Progress leads through realistic pipeline stages, follow-ups, and appointments
    for idx, lead in enumerate(created_leads):
        target_stage = stage_pool[idx]
        # Keep the newest urgent WhatsApp lead in "New" so staff can act on it
        if idx == total_unique - 1:
            target_stage = "New"

        rep = rep_users[idx % len(rep_users)] if rep_users else actor_user
        base_t = lead.created_at

        if target_stage in ("Contacted", "Qualified", "Appointment Booked", "Converted"):
            change_stage(db, lead, "Contacted", rep, at=min(ref_now, base_t + timedelta(hours=2)),
                         reason="Initial patient desk outreach")
        if target_stage in ("Qualified", "Appointment Booked", "Converted"):
            change_stage(db, lead, "Qualified", rep, at=min(ref_now, base_t + timedelta(hours=8)),
                         reason="Confirmed department interest & preferred consultation window")
        if target_stage in ("Appointment Booked", "Converted"):
            appt_date = ref_date + timedelta(days=(idx % 7) + 1)
            appt_status = "Completed" if target_stage == "Converted" else rng.choice(["Booked", "Confirmed"])
            create_appointment(
                db,
                lead,
                rep,
                department=lead.specialty or "General Medicine",
                appointment_date=appt_date,
                slot_time=rng.choice(["09:30 AM", "11:00 AM", "03:00 PM", "05:30 PM"]),
                visit_type="Preventive Health Checkup" if lead.specialty == "Preventive Health Checkup" else "OPD Consultation",
                status=appt_status,
                notes="Scheduled via Aarogya Lead Desk (Demo)",
                at=min(ref_now, base_t + timedelta(days=1)),
            )
        if target_stage == "Converted":
            change_stage(db, lead, "Converted", rep, at=min(ref_now, base_t + timedelta(days=2)),
                         reason="Patient completed hospital consultation / checkup")
        elif target_stage == "Lost":
            change_stage(db, lead, "Lost", rep, at=min(ref_now, base_t + timedelta(days=2)),
                         reason="Patient deferred visit / unreachable after 3 attempts")

        # Follow-ups for active pipeline leads
        if target_stage in ("New", "Contacted", "Qualified", "Appointment Booked") and idx % 3 == 0:
            due_offset = -1 if idx % 15 == 0 else (idx % 5)  # a couple overdue + mostly upcoming
            create_follow_up(
                db,
                lead,
                rep,
                title=f"Follow up on {lead.specialty or 'OPD'} enquiry",
                due_date=ref_date + timedelta(days=due_offset),
                due_time=rng.choice(["10:30 AM", "12:00 PM", "04:00 PM"]),
                notes="Confirm slot preference and share hospital directions.",
                priority="High" if target_stage == "Qualified" else "Medium",
                assigned_to_id=rep.id if rep else None,
                at=min(ref_now, base_t + timedelta(hours=3)),
            )

    # 6. Populate 30 days of Meta Ads daily performance aligned with seeded Meta form events
    meta_adapter = MockMetaAdsAdapter(DEFAULT_HOSPITAL_CODE)
    for camp in campaigns:
        c_end = ref_date if camp.status != "Paused" else (ref_date - timedelta(days=6))
        for offset in range(29, -1, -1):
            d = ref_date - timedelta(days=offset)
            if d < camp.start_date or d > c_end:
                continue
            insights = meta_adapter.fetch_daily_insights(
                {
                    "campaign_code": camp.campaign_code,
                    "daily_budget_inr": camp.daily_budget_inr,
                    "department": camp.department,
                    "lead_form_name": camp.lead_form_name,
                },
                d,
            )
            row = _upsert_campaign_metric(db, camp, d)
            row.spend_inr = insights["spend"]
            row.impressions = insights["impressions"]
            row.reach = insights["reach"]
            row.clicks = insights["clicks"]
            row.leads_count = _meta_form_events_on(db, camp.id, d)

    # 7. Refresh website daily & acquisition form event counts so GA4 totals match Website LeadSourceEvents
    for offset in range(29, -1, -1):
        _refresh_website_event_counts(db, DEFAULT_HOSPITAL_CODE, ref_date - timedelta(days=offset))

    db.commit()
    summary = {
        "status": "seeded",
        "hospital_id": DEFAULT_HOSPITAL_CODE,
        "campaigns": len(campaigns),
        "leads": db.query(func.count(models.Lead.id)).filter(models.Lead.hospital_id == DEFAULT_HOSPITAL_CODE).scalar(),
        "conversations": db.query(func.count(models.Conversation.id)).filter(models.Conversation.hospital_id == DEFAULT_HOSPITAL_CODE).scalar(),
    }
    logger.info("Seeded hospital marketing demo dataset: %s", summary)
    return summary


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    from database import SessionLocal, engine
    from .migrations import run_migrations

    run_migrations(engine)
    session = SessionLocal()
    try:
        print(seed_hospital_marketing(session))
    finally:
        session.close()
