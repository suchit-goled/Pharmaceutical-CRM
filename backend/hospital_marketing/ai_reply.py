"""
Knowledge-base grounded AI response assistance for hospital WhatsApp enquiries.

Guardrails:
- Grounded strictly in verified hospital data stored in `Hospital.knowledge_base`.
- Never invents doctors, consultation fees, appointment slot availability, diagnoses,
  prescriptions, or treatment recommendations.
- Escalates potentially urgent medical situations to human operators and advises
  immediate emergency services (108 / 112 or 24x7 Emergency).
- When Groq AI is unconfigured or unavailable, returns clearly labelled predefined
  administrative reply templates instead of pretending an AI response was generated.
- All drafts require employee review and approval before sending.
"""
import json
import logging
import re
from typing import Dict, List, Optional

import models
from config import settings
from services.ai_service import clean_json_output, get_groq_client

logger = logging.getLogger("hospital_marketing.ai_reply")

SUPPORTED_CATEGORIES = [
    "location",
    "consultation",
    "appointment",
    "department",
    "health_checkup",
    "facility",
    "follow_up",
    "administrative",
    "urgent",
]

URGENT_KEYWORDS = [
    "chest pain",
    "difficulty breathing",
    "shortness of breath",
    "can't breathe",
    "cannot breathe",
    "unconscious",
    "fainted",
    "stroke",
    "paralysis",
    "seizure",
    "severe bleeding",
    "heavy bleeding",
    "heart attack",
    "emergency",
    "accident",
    "trauma",
    "poison",
    "overdose",
    "suicidal",
    "unresponsive",
]

DEFAULT_KNOWLEDGE_BASE: Dict[str, object] = {
    "hospital_name": "Aarogya Multispeciality Hospital",
    "hospital_id": "HOSP-001",
    "address": "No. 18, Outer Ring Road, Bellandur, Bengaluru, Karnataka 560103",
    "landmark": "Near Bellandur Lake Junction",
    "opd_hours": "Monday to Saturday, 8:00 AM to 8:00 PM; Sunday 9:00 AM to 1:00 PM",
    "emergency_hours": "24x7 Emergency & Trauma Care available",
    "emergency_numbers": "108 / 112 (Ambulance) or hospital reception +91 80 4000 1000",
    "departments": [
        "General Medicine",
        "Cardiology",
        "Orthopaedics",
        "Dental Care",
        "Obstetrics & Gynaecology",
        "Paediatrics",
        "Dermatology",
        "ENT",
        "Preventive Health Checkup",
    ],
    "facilities": [
        "24x7 Emergency & Ambulance Desk",
        "24x7 In-house Pharmacy",
        "Diagnostic Laboratory",
        "Radiology (X-Ray, Ultrasound, CT)",
        "On-site Parking & Wheelchair Access",
        "Cashless Insurance Facilitation Desk",
    ],
    "parking": "Dedicated patient parking and wheelchair access are available at the main gate.",
    "insurance_note": "Our insurance desk assists with cashless pre-authorisation; coverage depends on your insurer and policy terms.",
    "health_checkup_note": "Preventive health checkup packages are coordinated by the front desk. Package components and schedule options are shared by our staff upon request.",
}


def classify_enquiry(text: str) -> str:
    """Classify an inbound hospital message into an administrative or urgent category."""
    low = (text or "").lower()
    if any(kw in low for kw in URGENT_KEYWORDS):
        return "urgent"
    if any(k in low for k in ("follow up", "follow-up", "revisit", "last week", "review visit")):
        return "follow_up"
    if any(k in low for k in ("location", "address", "where", "directions", "parking", "map", "reach")):
        return "location"
    if any(k in low for k in ("checkup", "health package", "full body", "preventive", "screening")):
        return "health_checkup"
    if any(k in low for k in ("book", "appointment", "slot", "schedule", "reschedule", "cancel")):
        return "appointment"
    if any(k in low for k in ("department", "speciality", "specialty", "cardiology", "orthopaedic", "dental", "gynaecolog", "dermatology", "paediatric", "ent")):
        return "department"
    if any(k in low for k in ("pharmacy", "lab", "x-ray", "xray", "ct", "ultrasound", "facility", "radiology", "ambulance", "wheelchair")):
        return "facility"
    if any(k in low for k in ("consult", "opd", "timing", "hours", "doctor", "saturday", "sunday")):
        return "consultation"
    return "administrative"


def _kb_for(hospital: models.Hospital) -> Dict[str, object]:
    kb = dict(DEFAULT_KNOWLEDGE_BASE)
    if isinstance(hospital.knowledge_base, dict):
        kb.update(hospital.knowledge_base)
    kb["hospital_name"] = hospital.name
    kb["hospital_id"] = hospital.hospital_code
    if hospital.address:
        kb["address"] = hospital.address
    return kb


def _build_templates(kb: Dict[str, object], contact_name: str, category: str) -> Dict[str, str]:
    name = kb.get("hospital_name", "Aarogya Multispeciality Hospital")
    address = kb.get("address", DEFAULT_KNOWLEDGE_BASE["address"])
    landmark = kb.get("landmark", DEFAULT_KNOWLEDGE_BASE["landmark"])
    opd_hours = kb.get("opd_hours", DEFAULT_KNOWLEDGE_BASE["opd_hours"])
    emergency = kb.get("emergency_numbers", DEFAULT_KNOWLEDGE_BASE["emergency_numbers"])
    depts = ", ".join(kb.get("departments", []) or DEFAULT_KNOWLEDGE_BASE["departments"])
    facilities = ", ".join(kb.get("facilities", []) or DEFAULT_KNOWLEDGE_BASE["facilities"])
    greeting = f"Hello {contact_name}," if contact_name else "Hello,"

    return {
        "urgent": (
            f"{greeting} your message indicates a potentially urgent medical situation. "
            f"Please call {emergency} immediately or come directly to the 24x7 Emergency department at "
            f"{name}, {address}. Our care coordinator is being alerted to escalate this immediately."
        ),
        "location": (
            f"{greeting} thank you for contacting {name}. We are located at {address} ({landmark}). "
            f"{kb.get('parking', '')} Please let us know if you would like directions or assistance from our front desk."
        ).strip(),
        "appointment": (
            f"{greeting} thank you for reaching out to {name}. To help schedule your appointment, "
            f"please share the patient's name, preferred department, and preferred date/time. "
            f"Our OPD hours are {opd_hours}, and our front desk will confirm the next available slot."
        ),
        "consultation": (
            f"{greeting} our OPD at {name} operates {opd_hours}. "
            f"Please share your preferred department and convenient date/time so our coordinator can confirm consultation availability."
        ),
        "department": (
            f"{greeting} {name} offers OPD services across: {depts}. "
            f"Let us know which department you are enquiring about and your preferred date so our desk can assist with scheduling."
        ),
        "health_checkup": (
            f"{greeting} {name} offers Preventive Health Checkup coordination. "
            f"{kb.get('health_checkup_note', '')} Please share a preferred date or let us know if you would like a callback from our checkup desk."
        ).strip(),
        "facility": (
            f"{greeting} verified facilities at {name} include: {facilities}. "
            f"OPD hours are {opd_hours}, and emergency services run 24x7."
        ),
        "follow_up": (
            f"{greeting} we would be glad to help arrange your follow-up visit at {name}. "
            f"Please share the department, your preferred date and time, and the name registered during your previous visit."
        ),
        "administrative": (
            f"{greeting} thank you for contacting {name}. Our front desk is open {opd_hours}. "
            f"{kb.get('insurance_note', '')} Please share your query details and a team member will respond shortly."
        ).strip(),
    }


def _ask_groq_draft(
    kb: Dict[str, object],
    contact_name: str,
    category: str,
    recent_messages: List[dict],
    custom_instruction: Optional[str],
) -> Optional[tuple]:
    client = get_groq_client()
    if not client:
        return None

    transcript = "\n".join(
        f"[{m['direction'].upper()} - {m['sender_name']}]: {m['body']}"
        for m in recent_messages[-8:]
    )
    system_prompt = (
        "You are an administrative front-desk assistant for a hospital CRM.\n"
        "STRICT SAFETY RULES:\n"
        "1. Use ONLY the verified Hospital Knowledge Base JSON below.\n"
        "2. NEVER invent doctor names, consultation fees, exact slot availability, medical claims, diagnoses, prescriptions, or treatment advice.\n"
        "3. Keep the response polite, concise (2-4 sentences), WhatsApp-ready, and purely administrative.\n"
        "4. Output ONLY JSON with a single key: {\"draft\": \"...\"}.\n\n"
        f"Verified Hospital Knowledge Base:\n{json.dumps(kb, indent=2)}"
    )
    user_prompt = (
        f"Contact Name: {contact_name}\n"
        f"Detected Category: {category}\n"
        f"Employee Instruction (optional): {custom_instruction or 'None'}\n\n"
        f"Recent WhatsApp Messages:\n{transcript}\n\n"
        "Draft a verified administrative reply for the employee to review and edit before sending."
    )
    candidate_models: List[str] = []
    for m in [settings.GROQ_MODEL, "qwen/qwen3.8-27b", "openai/gpt-oss-120b", "openai/gpt-oss-20b"]:
        if m and m not in candidate_models:
            candidate_models.append(m)

    for model_name in candidate_models:
        try:
            resp = client.chat.completions.create(
                model=model_name,
                temperature=0.2,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
            )
            raw = resp.choices[0].message.content or ""
            try:
                parsed = clean_json_output(raw)
                draft = (parsed.get("draft") or "").strip()
                if draft:
                    return draft, model_name
            except Exception:
                cleaned = re.sub(r"<think>.*?</think>", "", raw, flags=re.DOTALL)
                cleaned = re.sub(r"^```(?:json)?|```$", "", cleaned.strip(), flags=re.MULTILINE).strip()
                if cleaned and len(cleaned) <= 1200:
                    return cleaned, model_name
        except Exception as exc:
            logger.warning("Hospital AI reply Groq fallback triggered on %s: %s", model_name, exc)
    return None


def suggest_reply(
    hospital: models.Hospital,
    conversation: models.Conversation,
    messages: List[models.ConversationMessage],
    custom_instruction: Optional[str] = None,
) -> dict:
    """Produce an editable, review-required reply draft grounded in hospital KB."""
    kb = _kb_for(hospital)
    contact_name = conversation.contact.full_name if conversation.contact else "there"
    latest_inbound = next(
        (m for m in reversed(messages) if m.direction == "inbound"),
        messages[-1] if messages else None,
    )
    latest_text = latest_inbound.body if latest_inbound else ""
    category = classify_enquiry(latest_text)
    templates = _build_templates(kb, contact_name, category)

    is_urgent = category == "urgent"
    if is_urgent:
        return {
            "category": "urgent",
            "is_urgent": True,
            "escalate_to_human": True,
            "escalation_notice": (
                "Urgent symptom keywords detected. Do not give medical advice. "
                "Advise calling 108 / 112 or visiting the 24x7 Emergency department and escalate immediately to a human operator."
            ),
            "draft_text": templates["urgent"],
            "generation_mode": "urgent_escalation_protocol",
            "ai_available": False,
            "label": "Urgent Medical Escalation Protocol (Human Review Required)",
            "requires_review": True,
            "editable": True,
            "knowledge_source": f"{hospital.hospital_code} Verified Knowledge Base",
            "quick_templates": [
                {"category": k, "label": k.replace("_", " ").title(), "text": v}
                for k, v in templates.items()
            ],
            "disclaimer": (
                "Administrative draft only. Never provide diagnoses, prescriptions, or treatment advice. "
                "Employee review and approval required before sending."
            ),
        }

    recent_payload = [
        {"direction": m.direction, "sender_name": m.sender_name, "body": m.body}
        for m in messages
    ]
    ai_result = _ask_groq_draft(kb, contact_name, category, recent_payload, custom_instruction)
    if ai_result:
        ai_draft, used_model = ai_result
        return {
            "category": category,
            "is_urgent": False,
            "escalate_to_human": False,
            "escalation_notice": None,
            "draft_text": ai_draft,
            "generation_mode": "groq_ai",
            "ai_available": True,
            "label": "AI-Generated Draft (Editable — Employee Review Required)",
            "requires_review": True,
            "editable": True,
            "knowledge_source": f"{hospital.hospital_code} Verified Knowledge Base + Groq ({used_model})",
            "quick_templates": [
                {"category": k, "label": k.replace("_", " ").title(), "text": v}
                for k, v in templates.items() if k != "urgent"
            ],
            "disclaimer": (
                "AI-assisted administrative draft grounded in verified hospital info. "
                "Review and edit before sending; do not add unverified clinical or fee claims."
            ),
        }

    # Explicit predefined administrative template fallback (clearly labelled, never disguised as AI)
    return {
        "category": category,
        "is_urgent": False,
        "escalate_to_human": False,
        "escalation_notice": None,
        "draft_text": templates.get(category, templates["administrative"]),
        "generation_mode": "predefined_template",
        "ai_available": False,
        "label": "Predefined Administrative Template (AI service unavailable — edit & review before sending)",
        "requires_review": True,
        "editable": True,
        "knowledge_source": f"{hospital.hospital_code} Verified Knowledge Base (Template Fallback)",
        "quick_templates": [
            {"category": k, "label": k.replace("_", " ").title(), "text": v}
            for k, v in templates.items() if k != "urgent"
        ],
        "disclaimer": (
            "Existing AI service is not configured or unavailable. Showing a verified predefined administrative "
            "template. Employee review and approval required before sending."
        ),
    }
