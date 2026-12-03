from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app.core.database import Base, SessionLocal, engine
from app.main import app
from app.modules import Customer, Order, OrderItem, Product

SAMPLES = Path(__file__).resolve().parents[2] / "samples"

MAPPING = {
    "customer_id": "customer_external_id",
    "customer_name": "name",
    "email": "email",
    "phone": "phone",
    "registration_date": "registration_date",
    "order_id": "order_external_id",
    "order_date": "order_date",
    "status": "status",
    "total_amount": "total_amount",
    "product_id": "product_external_id",
    "sku": "sku",
    "category": "category",
    "unit_price": "unit_price",
    "quantity": "quantity",
}


@pytest.fixture
def storage(tmp_path, monkeypatch):
    settings = SimpleNamespace(
        storage_root=str(tmp_path),
        max_upload_bytes=25 * 1024 * 1024,
        allowed_upload_mime_types="text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/octet-stream",
        etl_run_lock_ttl_seconds=60,
    )
    monkeypatch.setattr("app.core.config.get_settings", lambda: settings)
    monkeypatch.setattr("app.etl.extract.get_settings", lambda: settings)
    monkeypatch.setattr("app.etl.pipeline.get_settings", lambda: settings)
    monkeypatch.setattr("app.etl.transform.get_settings", lambda: settings)
    monkeypatch.setattr("app.api.v1.analytics.get_settings", lambda: settings)
    monkeypatch.setattr(
        "app.modules.data_ingestion.file_management.service.get_settings", lambda: settings
    )
    return settings


@pytest.fixture
def client(storage):
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    return TestClient(app)


def _auth(client: TestClient):
    client.post(
        "/api/v1/auth/register",
        json={"email": "slice@example.com", "password": "secure-password", "name": "Slice"},
    )
    login = client.post(
        "/api/v1/auth/login",
        json={"email": "slice@example.com", "password": "secure-password"},
    )
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    workspaces = client.get("/api/v1/workspaces", headers=headers).json()
    return headers, workspaces[0]["id"]


def _upload(client: TestClient, headers, workspace_id: str, filename: str):
    content = (SAMPLES / filename).read_bytes()
    media_type = (
        "text/csv" if filename.endswith(".csv") else "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )
    response = client.post(
        "/api/v1/imports",
        params={"workspace_id": workspace_id},
        headers=headers,
        files={"file": (filename, content, media_type)},
    )
    assert response.status_code == 201, response.text
    return response.json()["id"]


def _await_mapping(client: TestClient, headers, workspace_id: str, import_id: str):
    response = client.post(
        f"/api/v1/imports/{import_id}/run",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert response.status_code == 200, response.text
    assert response.json()["state"] == "AWAITING_MAPPING"
    return response.json()


def _confirm(client: TestClient, headers, workspace_id: str, import_id: str):
    response = client.put(
        f"/api/v1/imports/{import_id}/mapping",
        params={"workspace_id": workspace_id},
        headers=headers,
        json={"mappings": MAPPING},
    )
    assert response.status_code == 200, response.text
    return response.json()


def _canonical_counts(workspace_id: str) -> dict[str, int]:
    with SessionLocal() as db:
        return {
            "customers": db.query(Customer).filter(Customer.workspace_id == workspace_id).count(),
            "orders": db.query(Order).filter(Order.workspace_id == workspace_id).count(),
            "products": db.query(Product).filter(Product.workspace_id == workspace_id).count(),
            "order_items": db.query(OrderItem).filter(OrderItem.workspace_id == workspace_id).count(),
        }


@pytest.mark.parametrize(
    ("filename", "sheet_name"),
    [("crm_clean.csv", "Sheet1"), ("crm_clean.xlsx", "CRM_Sales")],
)
def test_clean_files_complete_full_ingestion_and_retry(
    client: TestClient, filename: str, sheet_name: str
) -> None:
    headers, workspace_id = _auth(client)
    import_id = _upload(client, headers, workspace_id, filename)
    _await_mapping(client, headers, workspace_id, import_id)

    profile = client.get(
        f"/api/v1/imports/{import_id}/profile",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).json()
    assert profile["rows"] == 60
    assert profile["sheets"] == [sheet_name]
    assert profile["sheet_columns"][sheet_name] == [*MAPPING, "region"]
    assert profile["columns"][0]["suggested_field"] == "customer_external_id"

    _confirm(client, headers, workspace_id, import_id)

    validation = client.post(
        f"/api/v1/imports/{import_id}/validate",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert validation.status_code == 200, validation.text
    assert validation.json()["valid"] is True

    quality = client.post(
        f"/api/v1/imports/{import_id}/quality",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert quality.status_code == 200
    assert quality.json()["score"] > 80

    clean = client.post(
        f"/api/v1/imports/{import_id}/clean",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert clean.status_code == 200, clean.text
    expected_counts = {"customers": 24, "orders": 60, "products": 15, "order_items": 60}
    assert clean.json()["persisted"] == expected_counts
    assert _canonical_counts(workspace_id) == expected_counts

    retry = client.post(
        f"/api/v1/imports/{import_id}/clean",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert retry.status_code == 200, retry.text
    assert retry.json()["persisted"] == expected_counts
    assert _canonical_counts(workspace_id) == expected_counts
    with SessionLocal() as db:
        assert db.query(Product).filter(
            Product.workspace_id == workspace_id,
            Product.name.is_not(None),
        ).count() == 0

    execution = client.get(
        f"/api/v1/imports/{import_id}/execution",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).json()
    assert execution["state"] == "COMPLETED"
    assert execution["import_status"] == "COMPLETED"


@pytest.mark.parametrize("filename", ["crm_dirty.csv", "crm_dirty.xlsx"])
def test_dirty_files_are_blocked_with_field_issues_and_cannot_persist(
    client: TestClient, filename: str
) -> None:
    headers, workspace_id = _auth(client)
    import_id = _upload(client, headers, workspace_id, filename)
    _await_mapping(client, headers, workspace_id, import_id)
    _confirm(client, headers, workspace_id, import_id)

    validation = client.post(
        f"/api/v1/imports/{import_id}/validate",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert validation.status_code == 422
    issues = validation.json()["detail"]
    assert isinstance(issues, list) and issues
    blockers = {
        issue["field"]
        for issue in issues
        if issue["severity"] == "BLOCKER"
    }
    assert {
        "customer_external_id",
        "order_external_id",
        "order_date",
        "total_amount",
    }.issubset(blockers)
    assert any(issue["severity"] == "WARNING" for issue in issues)

    persist = client.post(
        f"/api/v1/imports/{import_id}/clean",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert persist.status_code == 409
    assert _canonical_counts(workspace_id) == {
        "customers": 0,
        "orders": 0,
        "products": 0,
        "order_items": 0,
    }
