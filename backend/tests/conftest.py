import os
import sys
import tempfile
from pathlib import Path

_TEST_DIR = tempfile.TemporaryDirectory(prefix="crm-tests-")
os.environ["DATABASE_URL"] = "sqlite:///" + str(Path(_TEST_DIR.name) / "crm.db")
os.environ["DEMO_MODE"] = "true"
os.environ["ENVIRONMENT"] = "test"
os.environ["JWT_SECRET_KEY"] = "test-only-randomized-jwt-secret-" + os.urandom(24).hex()
os.environ["RATE_LIMIT_PER_MINUTE"] = "10000"
os.environ.pop("GROQ_API_KEY", None)
# Existing modules import both app and backend.app; keep one application/DB instance.
import app as app_module
sys.modules["backend.app"] = app_module
from database import Base, engine, ensure_db_initialized
Base.metadata.create_all(bind=engine)
from seed_data import seed
seed()
from seed_indian_data import seed_india
seed_india()
ensure_db_initialized()
