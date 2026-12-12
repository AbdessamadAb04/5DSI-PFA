from fastapi.testclient import TestClient

from app.core.database import Base, SessionLocal, engine
from app.core.security import create_access_token
from app.main import app
from app.modules import User

client = TestClient(app)


def setup_module():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)


def test_guest_endpoint_is_removed():
    response = client.post("/api/v1/auth/guest")

    assert response.status_code == 404


def test_registration_login_and_workspace_scoping():
    first_registration = client.post(
        "/api/v1/auth/register",
        json={"email": "first@example.com", "password": "secure-pass-1", "name": "First"},
    )
    second_registration = client.post(
        "/api/v1/auth/register",
        json={"email": "second@example.com", "password": "secure-pass-2", "name": "Second"},
    )
    assert first_registration.status_code == 201
    assert second_registration.status_code == 201

    first_login = client.post(
        "/api/v1/auth/login",
        json={"email": "first@example.com", "password": "secure-pass-1"},
    )
    second_login = client.post(
        "/api/v1/auth/login",
        json={"email": "second@example.com", "password": "secure-pass-2"},
    )
    assert first_login.status_code == 200
    assert second_login.status_code == 200

    first_headers = {"Authorization": f"Bearer {first_login.json()['access_token']}"}
    second_headers = {"Authorization": f"Bearer {second_login.json()['access_token']}"}
    first_workspaces = client.get("/api/v1/workspaces", headers=first_headers)
    second_workspaces = client.get("/api/v1/workspaces", headers=second_headers)
    assert first_workspaces.status_code == 200
    assert second_workspaces.status_code == 200
    assert len(first_workspaces.json()) == 1
    assert len(second_workspaces.json()) == 1
    first_workspace_id = first_workspaces.json()[0]["id"]
    second_workspace_id = second_workspaces.json()[0]["id"]
    assert first_workspace_id != second_workspace_id

    upload = client.post(
        f"/api/v1/imports?workspace_id={first_workspace_id}",
        headers=first_headers,
        files={
            "file": (
                "orders.csv",
                (
                    "customer_id,order_id,order_date,total_amount,sku,quantity,unit_price\n"
                    "C1,O1,2024-01-05,100.50,SKU1,2,50.25\n"
                    "C1,O2,2024-02-06,80.25,SKU2,1,80.25\n"
                ).encode(),
                "text/csv",
            )
        },
    )
    assert upload.status_code == 201
    import_id = upload.json()["id"]

    nested_foreign_read = client.get(
        f"/api/v1/workspaces/{second_workspace_id}/imports/{import_id}",
        headers=first_headers,
    )
    assert nested_foreign_read.status_code == 404
    nested_foreign_list = client.get(
        f"/api/v1/workspaces/{second_workspace_id}/imports",
        headers=first_headers,
    )
    assert nested_foreign_list.status_code == 404
    nested_foreign_delete = client.delete(
        f"/api/v1/workspaces/{second_workspace_id}/imports/{import_id}",
        headers=first_headers,
    )
    assert nested_foreign_delete.status_code == 404

    nested_foreign_upload = client.post(
        f"/api/v1/workspaces/{second_workspace_id}/imports",
        headers=first_headers,
        files={"file": ("orders.csv", b"id,name\n1,Ada\n", "text/csv")},
    )
    assert nested_foreign_upload.status_code == 404

    waiting = client.post(
        f"/api/v1/imports/{import_id}/run?workspace_id={first_workspace_id}",
        headers=first_headers,
    )
    assert waiting.status_code == 200
    assert waiting.json()["state"] == "AWAITING_MAPPING"

    confirmed = client.put(
        f"/api/v1/imports/{import_id}/mapping?workspace_id={first_workspace_id}",
        headers=first_headers,
        json={
            "mappings": {
                "customer_id": "customer_external_id",
                "order_id": "order_external_id",
                "order_date": "order_date",
                "total_amount": "total_amount",
                "sku": "product_external_id",
                "quantity": "quantity",
                "unit_price": "unit_price",
            }
        },
    )
    assert confirmed.status_code == 200
    validation = client.post(
        f"/api/v1/imports/{import_id}/validate?workspace_id={first_workspace_id}",
        headers=first_headers,
    )
    assert validation.status_code == 200
    assert validation.json()["valid"] is True
    quality = client.post(
        f"/api/v1/imports/{import_id}/quality?workspace_id={first_workspace_id}",
        headers=first_headers,
    )
    assert quality.status_code == 200
    cleaned = client.post(
        f"/api/v1/imports/{import_id}/clean?workspace_id={first_workspace_id}",
        headers=first_headers,
    )
    assert cleaned.status_code == 200

    denied = client.get(
        f"/api/v1/workspaces/{second_workspace_id}/preparation-settings",
        headers=first_headers,
    )
    assert denied.status_code == 404


def test_authenticated_user_can_update_profile_and_password():
    registration = client.post(
        "/api/v1/auth/register",
        json={"email": "profile@example.com", "password": "secure-pass-1", "name": "Profile"},
    )
    assert registration.status_code == 201
    login = client.post(
        "/api/v1/auth/login",
        json={"email": "profile@example.com", "password": "secure-pass-1"},
    )
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    updated = client.patch(
        "/api/v1/auth/me",
        headers=headers,
        json={
            "name": "Updated Profile",
            "email": "updated-profile@example.com",
            "current_password": "secure-pass-1",
            "new_password": "secure-pass-2",
        },
    )

    assert updated.status_code == 200
    assert updated.json() == {
        "id": registration.json()["id"],
        "email": "updated-profile@example.com",
        "name": "Updated Profile",
    }

    assert client.post(
        "/api/v1/auth/login",
        json={"email": "profile@example.com", "password": "secure-pass-1"},
    ).status_code == 401
    assert client.post(
        "/api/v1/auth/login",
        json={"email": "updated-profile@example.com", "password": "secure-pass-2"},
    ).status_code == 200

    missing_current_password = client.patch(
        "/api/v1/auth/me",
        headers=headers,
        json={"new_password": "another-secure-pass"},
    )
    assert missing_current_password.status_code == 422


def test_registration_rejects_reserved_legacy_guest_domain():
    response = client.post(
        "/api/v1/auth/register",
        json={"email": "new-user@nextlytics.local", "password": "secure-pass-1"},
    )

    assert response.status_code == 422


def test_workflow_requires_bearer_authentication():
    workspace_id = "unknown"
    import_id = "unknown"
    responses = [
        client.get("/api/v1/workspaces"),
        client.patch("/api/v1/auth/me", json={"name": "Anonymous"}),
        client.post(
            f"/api/v1/imports?workspace_id={workspace_id}",
            files={"file": ("customers.csv", b"id,name\n1,Ada\n", "text/csv")},
        ),
        client.get(f"/api/v1/workspaces/{workspace_id}/imports"),
        client.delete(f"/api/v1/workspaces/{workspace_id}/imports/{import_id}"),
        client.get(f"/api/v1/imports/{import_id}?workspace_id={workspace_id}"),
        client.get(f"/api/v1/imports/{import_id}/profile?workspace_id={workspace_id}"),
        client.get(f"/api/v1/imports/{import_id}/mapping?workspace_id={workspace_id}"),
        client.post(f"/api/v1/imports/{import_id}/validate?workspace_id={workspace_id}"),
        client.post(f"/api/v1/imports/{import_id}/quality?workspace_id={workspace_id}"),
        client.post(f"/api/v1/imports/{import_id}/clean?workspace_id={workspace_id}"),
        client.post(f"/api/v1/imports/{import_id}/run?workspace_id={workspace_id}"),
        client.get(f"/api/v1/analytics/dashboard?workspace_id={workspace_id}"),
        client.get(f"/api/v1/recommendations?workspace_id={workspace_id}"),
    ]

    assert [response.status_code for response in responses] == [401] * len(responses)


def test_legacy_guest_user_token_is_rejected():
    with SessionLocal() as db:
        user = User(
            email="guest+legacy@nextlytics.local",
            password_hash="unusable",
            name="Legacy Guest",
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        token = create_access_token(user.id)

    response = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 401
