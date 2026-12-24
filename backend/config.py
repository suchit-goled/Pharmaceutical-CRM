import os
import tempfile
from pathlib import Path
from typing import Optional
from pydantic import BaseModel
from dotenv import load_dotenv

# Load from backend/.env or root .env
BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")
load_dotenv(BASE_DIR.parent / ".env")


def is_cloud_environment() -> bool:
    """Return True when running in a managed cloud runtime (Vercel or Render)."""
    return bool(
        os.getenv("VERCEL") == "1"
        or os.getenv("NOW_REGION") is not None
        or os.getenv("RENDER") is not None
        or os.getenv("RENDER_SERVICE_ID") is not None
    )


def build_allowed_origins() -> list[str]:
    """Combine local dev origins with any configured or platform-provided origins."""
    origins = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    ]
    extra_raw = ",".join(
        filter(
            None,
            [
                os.getenv("ALLOWED_ORIGINS"),
                os.getenv("FRONTEND_URL"),
                os.getenv("RENDER_EXTERNAL_URL"),
            ],
        )
    )
    for item in extra_raw.split(","):
        cleaned = item.strip().rstrip("/")
        if cleaned and cleaned not in origins:
            origins.append(cleaned)

    for vercel_host in (os.getenv("VERCEL_URL"), os.getenv("VERCEL_PROJECT_PRODUCTION_URL")):
        if vercel_host:
            host = vercel_host.strip().removeprefix("https://").removeprefix("http://").rstrip("/")
            url = f"https://{host}"
            if host and url not in origins:
                origins.append(url)
    return origins


class Settings(BaseModel):
    # App config
    APP_NAME: str = "MedIntel AI Pharmaceutical CRM"
    APP_VERSION: str = "2.0.0"
    ENVIRONMENT: str = os.getenv("ENVIRONMENT", "development")
    DEBUG: bool = os.getenv("DEBUG", "false").lower() in ("true", "1")
    IS_CLOUD: bool = is_cloud_environment()

    # Server & CORS
    HOST: str = os.getenv("HOST", "0.0.0.0")
    PORT: int = int(os.getenv("PORT", "8000"))
    ALLOWED_ORIGINS: list[str] = build_allowed_origins()
    ALLOWED_ORIGIN_REGEX: Optional[str] = os.getenv("ALLOWED_ORIGIN_REGEX") or None
    
    # Database with high-concurrency pool configuration
    DATABASE_URL: str = os.getenv(
        "DATABASE_URL",
        "postgresql://postgres:postgres123@localhost:5432/medintelcrm"
    )
    DB_POOL_SIZE: int = int(os.getenv("DB_POOL_SIZE", "20"))
    DB_MAX_OVERFLOW: int = int(os.getenv("DB_MAX_OVERFLOW", "40"))
    DB_POOL_TIMEOUT: int = int(os.getenv("DB_POOL_TIMEOUT", "30"))
    DB_POOL_RECYCLE: int = int(os.getenv("DB_POOL_RECYCLE", "1800"))

    # Security & JWT
    # ⚠️  SECURITY: No default secret. Must be set via environment variable.
    JWT_SECRET_KEY: str = os.getenv("JWT_SECRET_KEY", "")
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "1440"))  # 24 hours

    # Rate Limiting (Token Bucket)
    RATE_LIMIT_PER_MINUTE: int = int(os.getenv("RATE_LIMIT_PER_MINUTE", "180"))

    # AI Engine (Groq)
    # ⚠️  SECURITY: No default key. Must be set via environment variable.
    GROQ_API_KEY: str = os.getenv("GROQ_API_KEY", "")
    GROQ_MODEL: str = os.getenv("GROQ_MODEL", "qwen/qwen3.8-27b")
    AI_TIMEOUT_SECONDS: int = int(os.getenv("AI_TIMEOUT_SECONDS", "15"))

    # Exports Directory (using temp directory in cloud environments like Vercel and Render)
    EXPORTS_DIR: Path = Path(os.getenv("EXPORTS_DIR", "")) if os.getenv("EXPORTS_DIR") else (
        Path(tempfile.gettempdir()) / "exports"
        if is_cloud_environment()
        else BASE_DIR / "exports"
    )

settings = Settings()

# ---------------------------------------------------------------------------
# Startup security validation — fail fast before accepting any requests
# ---------------------------------------------------------------------------
_KNOWN_WEAK_SECRETS = {
    "",
    "changeme",
    "secret",
    "your-secret-here",
    "medintel-enterprise-pharma-crm-super-secure-jwt-key-2026-xyz-production",
}

if settings.ENVIRONMENT == "production" or settings.IS_CLOUD:
    import hashlib
    import warnings

    _explicit_weak = settings.JWT_SECRET_KEY in (_KNOWN_WEAK_SECRETS - {""})
    if _explicit_weak and settings.ENVIRONMENT == "production":
        raise RuntimeError(
            "SECURITY STARTUP CHECK FAILED — cannot start in production with an insecure JWT_SECRET_KEY."
        )

    if not settings.JWT_SECRET_KEY or _explicit_weak:
        if settings.IS_CLOUD and settings.ENVIRONMENT != "production":
            _seed = ":".join(
                [
                    os.getenv("VERCEL_PROJECT_ID", ""),
                    os.getenv("VERCEL_GIT_COMMIT_SHA", ""),
                    os.getenv("VERCEL_URL", ""),
                    os.getenv("RENDER_SERVICE_ID", ""),
                    "medintel-cloud-fallback-key",
                ]
            )
            settings.JWT_SECRET_KEY = hashlib.sha256(_seed.encode("utf-8")).hexdigest()
            warnings.warn(
                "JWT_SECRET_KEY is not set in cloud environment. Using a deployment-scoped fallback key; "
                "set JWT_SECRET_KEY in Vercel/cloud Environment Variables for persistent production tokens.",
                stacklevel=1,
            )
        else:
            raise RuntimeError(
                "SECURITY STARTUP CHECK FAILED — cannot start in production with insecure configuration:\n"
                "  • JWT_SECRET_KEY is missing or uses an insecure default value.\n"
                "Set JWT_SECRET_KEY in your deployment environment."
            )

    if not settings.GROQ_API_KEY:
        warnings.warn(
            "GROQ_API_KEY is not set in cloud environment. AI endpoints will use deterministic local fallbacks.",
            stacklevel=1,
        )
elif not settings.JWT_SECRET_KEY:
    # Development: use a stable local-only default and warn loudly
    import warnings
    warnings.warn(
        "JWT_SECRET_KEY is not set. Using an insecure local-dev default. "
        "Set JWT_SECRET_KEY in backend/.env before running in production.",
        stacklevel=1,
    )
    settings.JWT_SECRET_KEY = "LOCAL_DEV_ONLY_insecure_jwt_key_do_not_use_in_production"

try:
    settings.EXPORTS_DIR.mkdir(parents=True, exist_ok=True)
except Exception:
    pass
