"""
Integration adapter layer.

Business logic in services.py only talks to the abstract interfaces below. In this phase every
provider is served by a *Mock* adapter that produces platform-shaped payloads deterministically.
Future live adapters (Meta Marketing API / Lead Ads webhooks, GA4 Data API, WhatsApp Cloud API)
can implement the same interface and be selected in `get_adapter` without touching services.py.
"""
import hashlib
import random
import uuid
from abc import ABC, abstractmethod
from datetime import date, datetime, timezone
from typing import Dict, List, Optional

from .synthetic_data import (
    DEPARTMENTS, FIRST_NAMES, LAST_NAMES, LOCALITIES, WEBSITE_MESSAGES, WHATSAPP_THREADS,
)

PROVIDER_META = "meta_ads"
PROVIDER_GA4 = "google_analytics"
PROVIDER_WHATSAPP = "whatsapp_business"
PROVIDERS = [PROVIDER_META, PROVIDER_GA4, PROVIDER_WHATSAPP]

GA4_CHANNELS = ["Organic Search", "Paid Social", "Paid Search", "Direct", "Referral"]

CHANNEL_UTM = {
    "Organic Search": ("google", "organic"),
    "Paid Social": ("facebook", "paid_social"),
    "Paid Search": ("google", "cpc"),
    "Direct": ("(direct)", "(none)"),
    "Referral": ("healthdirectory.example", "referral"),
}

LANDING_PAGES = [
    "/", "/book-appointment", "/departments/cardiology", "/departments/orthopaedics",
    "/health-checkup-packages", "/departments/dental-care", "/womens-health", "/contact-us",
]


class IntegrationError(Exception):
    """Raised by an adapter when the (simulated) platform call fails."""


def _stable_rng(*parts) -> random.Random:
    key = "|".join(str(p) for p in parts)
    return random.Random(int(hashlib.sha256(key.encode()).hexdigest()[:12], 16))


def synthetic_person(rng: random.Random) -> Dict[str, str]:
    first = rng.choice(FIRST_NAMES)
    last = rng.choice(LAST_NAMES)
    return {
        "full_name": f"{first} {last}",
        "email": f"{first.lower()}.{last.lower()}{rng.randint(10, 99)}@example.com",
        "locality": rng.choice(LOCALITIES),
    }


def synthetic_phone(rng: random.Random) -> str:
    return f"+91 90000 {rng.randint(50000, 99999)}"


class BaseIntegrationAdapter(ABC):
    provider: str = ""
    is_simulated: bool = True

    def __init__(self, hospital_code: str, config: Optional[dict] = None):
        self.hospital_code = hospital_code
        self.config = config or {}

    def check_connection(self, inject_failure: bool = False) -> None:
        if inject_failure:
            raise IntegrationError(self.failure_message())

    @abstractmethod
    def failure_message(self) -> str:
        ...


class MetaAdsAdapter(BaseIntegrationAdapter, ABC):
    provider = PROVIDER_META

    @abstractmethod
    def fetch_daily_insights(self, campaign: dict, metric_date: date) -> dict:
        """Return platform-shaped daily insights (spend, impressions, reach, clicks) for a campaign."""

    @abstractmethod
    def generate_lead_form_submission(self, campaigns: List[dict], overrides: Optional[dict] = None) -> dict:
        """Return a Lead Ads webhook-shaped payload."""


class GA4Adapter(BaseIntegrationAdapter, ABC):
    provider = PROVIDER_GA4

    @abstractmethod
    def fetch_daily_report(self, metric_date: date) -> dict:
        """Return an aggregated, anonymous daily report (no PII)."""

    @abstractmethod
    def generate_website_enquiry(self, overrides: Optional[dict] = None) -> dict:
        """Return a website enquiry form payload (handled by CRM ingestion, NOT by GA4)."""


class WhatsAppAdapter(BaseIntegrationAdapter, ABC):
    provider = PROVIDER_WHATSAPP

    @abstractmethod
    def generate_inbound_message(self, overrides: Optional[dict] = None) -> dict:
        ...

    @abstractmethod
    def send_message(self, to_phone: str, body: str) -> dict:
        ...

    @abstractmethod
    def fetch_message_statuses(self, external_message_ids: List[str]) -> Dict[str, str]:
        ...


# ---------------------------------------------------------------------------
# Mock adapters (Demo / Sandbox)
# ---------------------------------------------------------------------------
class MockMetaAdsAdapter(MetaAdsAdapter):
    def failure_message(self) -> str:
        return ("Simulated failure: Meta Marketing API sandbox returned HTTP 503 (Service temporarily "
                "unavailable). No data was modified; previous records are retained.")

    def fetch_daily_insights(self, campaign: dict, metric_date: date) -> dict:
        rng = _stable_rng(self.hospital_code, campaign["campaign_code"], metric_date.isoformat())
        weekday_factor = 0.88 if metric_date.weekday() >= 5 else 1.0
        spend = round(campaign["daily_budget_inr"] * rng.uniform(0.82, 1.0) * weekday_factor, 2)
        cpm = rng.uniform(115, 190)
        impressions = int(spend / cpm * 1000)
        reach = int(impressions * rng.uniform(0.62, 0.78))
        clicks = int(impressions * rng.uniform(0.009, 0.019))
        return {
            "date_start": metric_date.isoformat(),
            "campaign_id": campaign["campaign_code"],
            "spend": spend,
            "impressions": impressions,
            "reach": reach,
            "clicks": clicks,
        }

    def generate_lead_form_submission(self, campaigns: List[dict], overrides: Optional[dict] = None) -> dict:
        overrides = overrides or {}
        rng = random.Random()
        if not campaigns:
            raise IntegrationError("No active Meta campaigns with lead forms are available.")
        campaign = next((c for c in campaigns if c["campaign_code"] == overrides.get("campaign_code")), None) \
            or rng.choice(campaigns)
        person = synthetic_person(rng)
        return {
            "object": "page",
            "leadgen_id": f"demo_lg_{uuid.uuid4().hex[:16]}",
            "campaign_id": campaign["campaign_code"],
            "form_name": campaign.get("lead_form_name") or "Consultation Enquiry Form",
            "created_time": datetime.now(timezone.utc).isoformat(),
            "field_data": {
                "full_name": overrides.get("full_name") or person["full_name"],
                "phone_number": overrides.get("phone") or synthetic_phone(rng),
                "email": overrides.get("email") or person["email"],
                "department": overrides.get("department") or campaign.get("department") or "General Medicine",
                "preferred_time": rng.choice(["Morning", "Afternoon", "Evening"]),
            },
        }


class MockGA4Adapter(GA4Adapter):
    def failure_message(self) -> str:
        return ("Simulated failure: GA4 Data API sandbox quota exhausted (RESOURCE_EXHAUSTED). "
                "No analytics were overwritten; previous records are retained.")

    def fetch_daily_report(self, metric_date: date) -> dict:
        rng = _stable_rng(self.hospital_code, "ga4", metric_date.isoformat())
        weekday_factor = 0.78 if metric_date.weekday() >= 5 else 1.0
        sessions = int(rng.randint(950, 1350) * weekday_factor)
        shares = {
            "Organic Search": rng.uniform(0.34, 0.42),
            "Paid Social": rng.uniform(0.18, 0.24),
            "Paid Search": rng.uniform(0.12, 0.17),
            "Direct": rng.uniform(0.14, 0.19),
            "Referral": rng.uniform(0.05, 0.08),
        }
        total_share = sum(shares.values())
        channels = []
        allocated = 0
        for i, ch in enumerate(GA4_CHANNELS):
            ch_sessions = sessions - allocated if i == len(GA4_CHANNELS) - 1 else int(sessions * shares[ch] / total_share)
            allocated += ch_sessions
            engaged = int(ch_sessions * rng.uniform(0.52, 0.71))
            users = int(ch_sessions * rng.uniform(0.78, 0.88))
            channels.append({
                "channel": ch,
                "source_medium": " / ".join(CHANNEL_UTM[ch]),
                "sessions": ch_sessions,
                "engaged_sessions": engaged,
                "active_users": users,
                "new_users": int(users * rng.uniform(0.55, 0.72)),
            })
        page_weights = [0.30, 0.17, 0.12, 0.10, 0.11, 0.07, 0.07, 0.06]
        pages = [
            {"page": p, "sessions": int(sessions * w), "engaged_sessions": int(sessions * w * rng.uniform(0.5, 0.75))}
            for p, w in zip(LANDING_PAGES, page_weights)
        ]
        mobile = rng.uniform(0.63, 0.70)
        tablet = rng.uniform(0.03, 0.05)
        devices = {
            "mobile": int(sessions * mobile),
            "tablet": int(sessions * tablet),
        }
        devices["desktop"] = sessions - devices["mobile"] - devices["tablet"]
        geo_share = [("Bengaluru", 0.71), ("Mysuru", 0.05), ("Hosur", 0.05), ("Tumakuru", 0.03), ("Chennai", 0.04)]
        geo = {city: int(sessions * s * rng.uniform(0.9, 1.1)) for city, s in geo_share}
        geo["Other"] = max(0, sessions - sum(geo.values()))
        return {
            "date": metric_date.isoformat(),
            "sessions": sessions,
            "engaged_sessions": sum(c["engaged_sessions"] for c in channels),
            "active_users": sum(c["active_users"] for c in channels),
            "new_users": sum(c["new_users"] for c in channels),
            "avg_engagement_time_sec": round(rng.uniform(58, 96), 1),
            "page_views": int(sessions * rng.uniform(2.1, 2.8)),
            "whatsapp_button_clicks": rng.randint(14, 38),
            "channels": channels,
            "landing_pages": pages,
            "devices": devices,
            "geo": geo,
        }

    def generate_website_enquiry(self, overrides: Optional[dict] = None) -> dict:
        overrides = overrides or {}
        rng = random.Random()
        person = synthetic_person(rng)
        channel = overrides.get("channel") or rng.choices(GA4_CHANNELS, weights=[38, 22, 15, 17, 8])[0]
        utm_source, utm_medium = CHANNEL_UTM.get(channel, CHANNEL_UTM["Direct"])
        form_type = overrides.get("form_type") or rng.choice(["appointment_request", "contact_enquiry"])
        department = overrides.get("department") or rng.choice(DEPARTMENTS)
        return {
            "submission_id": f"demo_web_{uuid.uuid4().hex[:16]}",
            "form_type": form_type,
            "full_name": overrides.get("full_name") or person["full_name"],
            "phone": overrides.get("phone") or synthetic_phone(rng),
            "email": overrides.get("email") or person["email"],
            "department": department,
            "message": overrides.get("message") or rng.choice(WEBSITE_MESSAGES),
            "landing_page": "/book-appointment" if form_type == "appointment_request" else "/contact-us",
            "channel": channel,
            "utm_source": utm_source,
            "utm_medium": utm_medium,
            "utm_campaign": overrides.get("utm_campaign") or ("aarogya_awareness" if channel == "Paid Social" else None),
            "submitted_at": datetime.now(timezone.utc).isoformat(),
        }


class MockWhatsAppAdapter(WhatsAppAdapter):
    def failure_message(self) -> str:
        return ("Simulated failure: WhatsApp Cloud API sandbox webhook verification timed out. "
                "No conversations were modified; previous records are retained.")

    def generate_inbound_message(self, overrides: Optional[dict] = None) -> dict:
        overrides = overrides or {}
        rng = random.Random()
        person = synthetic_person(rng)
        _, text, _ = rng.choice(WHATSAPP_THREADS)
        return {
            "wa_message_id": f"wamid.DEMO{uuid.uuid4().hex[:20].upper()}",
            "from": overrides.get("phone") or synthetic_phone(rng),
            "profile_name": overrides.get("full_name") or person["full_name"],
            "text": overrides.get("message") or text,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }

    def send_message(self, to_phone: str, body: str) -> dict:
        # Simulated only: nothing leaves the server.
        return {"external_message_id": f"wamid.OUT{uuid.uuid4().hex[:20].upper()}", "status": "sent", "simulated": True}

    def fetch_message_statuses(self, external_message_ids: List[str]) -> Dict[str, str]:
        return {mid: "delivered" for mid in external_message_ids}


_MOCKS = {
    PROVIDER_META: MockMetaAdsAdapter,
    PROVIDER_GA4: MockGA4Adapter,
    PROVIDER_WHATSAPP: MockWhatsAppAdapter,
}


def get_adapter(provider: str, hospital_code: str, integration_mode: str = "Demo / Sandbox", config: Optional[dict] = None):
    if provider not in _MOCKS:
        raise IntegrationError(f"Unknown integration provider '{provider}'.")
    if not (integration_mode or "").lower().startswith("demo"):
        # Live adapters are intentionally not implemented in this phase.
        raise IntegrationError(f"Live adapter for {provider} is not configured in this phase.")
    return _MOCKS[provider](hospital_code, config)
