from fastapi.testclient import TestClient
from app.main import app
from app.core.database import SessionLocal
from app.core.database import Base, engine


client = TestClient(app)


def setup_module():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)


def test_health():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_register_login_and_workspace():
    register = client.post("/api/v1/auth/register", json={
        "email": "owner@nextlytics.com",
        "password": "secure-password",
        "name": "Owner",
    })
    assert register.status_code == 201
    login = client.post("/api/v1/auth/login", json={
        "email": "owner@nextlytics.com",
        "password": "secure-password",
    })
    assert login.status_code == 200
    token = login.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    workspaces = client.get("/api/v1/workspaces", headers=headers)
    assert workspaces.status_code == 200
    assert len(workspaces.json()) == 1
