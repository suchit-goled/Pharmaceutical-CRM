import sys
from pathlib import Path

# Ensure backend and root directories are in sys.path for root-level ASGI runners (e.g. Render)
_ROOT_DIR = Path(__file__).resolve().parent
_BACKEND_DIR = _ROOT_DIR / "backend"

if str(_BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(_BACKEND_DIR))
if str(_ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(_ROOT_DIR))

from backend.app import app

__all__ = ["app"]

if __name__ == "__main__":
    import uvicorn
    from config import settings

    uvicorn.run("app:app", host=settings.HOST, port=settings.PORT)
