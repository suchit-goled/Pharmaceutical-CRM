from types import SimpleNamespace
from unittest.mock import patch
import pytest
from fastapi.testclient import TestClient
from app import app
from auth import get_current_user, create_access_token
from config import settings

STAFF_ROUTES = [("get", "/api/hcps"), ("post", "/api/hcps"), ("put", "/api/hcps/1"),
 ("post", "/api/hcos"), ("get", "/api/leads"), ("post", "/api/leads"),
 ("post", "/api/tasks"), ("patch", "/api/tasks/1/status?status_val=Completed"),
 ("post", "/save"), ("get", "/interactions"), ("delete", "/interaction/1"),
 ("post", "/generate"), ("post", "/api/reports/export"), ("get", "/api/reports/download/test.csv")]

@pytest.mark.parametrize("method,path", STAFF_ROUTES)
def test_anonymous_staff_routes_are_denied(method, path):
    with TestClient(app) as client:
        response = getattr(client, method)(path)
    assert response.status_code == 401

@pytest.mark.parametrize("method,path", STAFF_ROUTES)
@pytest.mark.parametrize("role", ["PATIENT", "PHARMACIST"])
def test_clinical_roles_cannot_access_crm_routes(method, path, role):
    app.dependency_overrides[get_current_user] = lambda: SimpleNamespace(id=999, role=role, is_active=True)
    try:
        with TestClient(app) as client:
            assert getattr(client, method)(path).status_code == 403
    finally:
        app.dependency_overrides.clear()

def test_payment_simulation_is_unavailable_without_demo_mode():
    app.dependency_overrides[get_current_user] = lambda: SimpleNamespace(id=999, role="PATIENT", is_active=True)
    try:
        with patch.object(settings, "DEMO_MODE", False), TestClient(app) as client:
            response = client.post("/api/payments/verify", json={"payment_id": "fake", "reference_id": 1, "order_type": "CONSULTATION", "payment_method": "UPI", "amount_inr": 500})
            assert response.status_code == 501
    finally:
        app.dependency_overrides.clear()

def test_demo_password_cannot_reset_an_existing_account():
    from database import SessionLocal
    from models import User
    from auth import hash_password, verify_password
    with SessionLocal() as db:
        user = db.query(User).filter(User.email == "admin@medintelcrm.com").first()
        original = user.hashed_password
        user.hashed_password = hash_password("Changed-password-123!")
        db.commit()
        try:
            with TestClient(app) as client:
                assert client.post("/api/auth/login", json={"email": user.email, "password": "AdminPassword123!"}).status_code == 401
            db.refresh(user)
            assert verify_password("Changed-password-123!", user.hashed_password)
        finally:
            user.hashed_password = original
            db.commit()

def test_malformed_subject_is_unauthorized():
    with TestClient(app) as client:
        response = client.get("/api/auth/me", headers={"Authorization": "Bearer " + create_access_token({"sub": "not-an-integer"})})
    assert response.status_code == 401

def test_rate_limiter_does_not_trust_client_bypass_header():
    from fastapi import FastAPI
    from middleware import RateLimitMiddleware
    limited = FastAPI()
    limited.add_middleware(RateLimitMiddleware, max_requests=1)
    @limited.get("/limited")
    def endpoint(): return {"ok": True}
    with TestClient(limited) as client:
        assert client.get("/limited").status_code == 200
        assert client.get("/limited", headers={"X-Bypass-Rate-Limit": "true"}).status_code == 429


def test_production_rejects_missing_jwt_secret():
    import os
    import subprocess
    import sys
    result = subprocess.run([sys.executable, "-c", "import config"],
        env={**os.environ, "ENVIRONMENT": "production", "JWT_SECRET_KEY": ""},
        cwd=__import__("pathlib").Path(__file__).resolve().parents[1],
        capture_output=True, text=True, timeout=10)
    assert result.returncode != 0
    assert "strong JWT_SECRET_KEY" in result.stderr


def test_representative_interaction_ownership_and_api_prefix():
    from database import SessionLocal
    from models import User, Interaction
    from auth import create_access_token
    with SessionLocal() as db:
        rep = db.query(User).filter(User.email == "rep1@medintelcrm.com").first()
        admin = db.query(User).filter(User.email == "admin@medintelcrm.com").first()
        foreign = Interaction(doctor="Synthetic owner test", user_id=admin.id)
        db.add(foreign)
        db.commit()
        db.refresh(foreign)
        headers = {"Authorization": "Bearer " + create_access_token({"sub": str(rep.id)})}
        own_id = None
        try:
            with TestClient(app) as client:
                payload = {"doctor": "Synthetic draft", "user_id": admin.id}
                saved = client.post("/api/interactions", json=payload, headers=headers)
                assert saved.status_code == 200
                own_id = saved.json()["id"]
                assert client.get(f"/api/interactions/{foreign.id}", headers=headers).status_code == 403
                assert client.put(f"/api/interactions/{foreign.id}", json=payload, headers=headers).status_code == 403
                assert client.delete(f"/api/interactions/{foreign.id}", headers=headers).status_code == 403
                items = client.get("/api/interactions", headers=headers).json()
                assert foreign.id not in [item["id"] for item in items]
                assert own_id in [item["id"] for item in items]
                db.expire_all()
                assert db.get(Interaction, own_id).user_id == rep.id
        finally:
            for item_id in [foreign.id, own_id]:
                if item_id:
                    record = db.get(Interaction, item_id)
                    if record: db.delete(record)
            db.commit()
