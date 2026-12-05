from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app.core.database import Base, SessionLocal, engine
from app.main import app
from app.modules import Customer, WorkspaceMember

DEFAULTS = {
    "status_synonyms": {},
    "min_phone_digits": 6,
    "title_case_mixed_case_names": False,
    "phone_country_code": None,
}

CSV = (
    "customer_id,email,phone,order_id,order_date,status,sku,quantity,unit_price\n"
    "C1,a@example.com,0612345678,O1,2024-01-05,Livraison OK,SKU1,1,10\n"
    "C2,b@example.com,0698765432,O2,06/01/2024,completed,SKU1,2,10\n"
)
MAPPING = {
    "customer_id": "customer_external_id",
    "email": "email",
    "phone": "phone",
    "order_id": "order_external_id",
    "order_date": "order_date",
    "status": "status",
    "sku": "sku",
    "quantity": "quantity",
    "unit_price": "unit_price",
}


@pytest.fixture
def client(tmp_path, monkeypatch):
    settings = SimpleNamespace(
        storage_root=str(tmp_path),
        max_upload_bytes=25 * 1024 * 1024,
        allowed_upload_extensions=".csv,.xlsx",
        allowed_upload_mime_types="text/csv,application/octet-stream",
        etl_run_lock_ttl_seconds=3600,
    )
    for target in (
        "app.core.config.get_settings",
        "app.etl.extract.get_settings",
        "app.etl.transform.get_settings",
        "app.modules.data_ingestion.file_management.service.get_settings",
    ):
        monkeypatch.setattr(target, lambda: settings)
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    return TestClient(app)


def _auth(client: TestClient) -> tuple[dict[str, str], str]:
    credentials = {"email": "settings@example.com", "password": "secure-password"}
    client.post("/api/v1/auth/register", json={**credentials, "name": "Settings"})
    token = client.post("/api/v1/auth/login", json=credentials).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    return headers, client.get("/api/v1/workspaces", headers=headers).json()[0]["id"]


def _url(workspace_id: str) -> str:
    return f"/api/v1/workspaces/{workspace_id}/preparation-settings"


def test_settings_default_then_round_trip(client: TestClient) -> None:
    headers, workspace_id = _auth(client)

    assert client.get(_url(workspace_id), headers=headers).json() == DEFAULTS
    saved = {**DEFAULTS, "status_synonyms": {"Livraison OK": "COMPLETED"}, "phone_country_code": "212"}
    assert client.put(_url(workspace_id), headers=headers, json=saved).status_code == 200
    assert client.get(_url(workspace_id), headers=headers).json() == saved


@pytest.mark.parametrize(
    "payload",
    [
        {"status_synonyms": {"ok": "NOT_A_STATUS"}},
        {"status_synonyms": {"  ": "COMPLETED"}},
        {"phone_country_code": "+212"},
        {"min_phone_digits": 1},
        {"date_formats": ["%m/%d/%Y"]},
    ],
)
def test_invalid_settings_are_rejected(client: TestClient, payload: dict) -> None:
    headers, workspace_id = _auth(client)

    assert client.put(_url(workspace_id), headers=headers, json=payload).status_code == 422
    assert client.get(_url(workspace_id), headers=headers).json() == DEFAULTS


def test_members_can_read_but_not_change_settings(client: TestClient) -> None:
    headers, workspace_id = _auth(client)
    with SessionLocal() as db:
        db.query(WorkspaceMember).filter(WorkspaceMember.workspace_id == workspace_id).update({"role": "MEMBER"})
        db.commit()

    assert client.get(_url(workspace_id), headers=headers).status_code == 200
    assert client.put(_url(workspace_id), headers=headers, json=DEFAULTS).status_code == 403


def test_other_workspaces_settings_are_not_visible(client: TestClient) -> None:
    headers, _ = _auth(client)

    assert client.get(_url("00000000-0000-0000-0000-000000000000"), headers=headers).status_code == 404


def test_pipeline_applies_workspace_settings_and_stores_new_reports(client: TestClient) -> None:
    headers, workspace_id = _auth(client)
    client.put(
        _url(workspace_id),
        headers=headers,
        json={**DEFAULTS, "status_synonyms": {"Livraison OK": "COMPLETED"}, "phone_country_code": "212"},
    )
    params = {"workspace_id": workspace_id}
    import_id = client.post(
        "/api/v1/imports", params=params, headers=headers, files={"file": ("phones.csv", CSV, "text/csv")}
    ).json()["id"]
    run = f"/api/v1/imports/{import_id}/run"
    client.post(run, params=params, headers=headers)
    client.put(f"/api/v1/imports/{import_id}/mapping", params=params, headers=headers, json={"mappings": MAPPING})

    result = client.post(run, params=params, headers=headers).json()

    assert result["state"] == "COMPLETED", result.get("error")
    reports = result["reports"]
    assert reports["normalization"]["totals"]["status"] == {"changed": 2, "failed": 0}
    assert reports["normalization"]["totals"]["phone"] == {"changed": 2, "failed": 0}
    assert reports["quality_prepared"]["uniqueness"] == 100.0
    assert reports["deduplication"]["workbook"]["sheets_compared"] == 1
    with SessionLocal() as db:
        phones = {
            customer.external_id: customer.phone
            for customer in db.query(Customer).filter(Customer.workspace_id == workspace_id)
        }
    assert phones == {"C1": "+212612345678", "C2": "+212698765432"}


def test_mapping_change_clears_stale_preparation_reports(client: TestClient) -> None:
    headers, workspace_id = _auth(client)
    params = {"workspace_id": workspace_id}
    import_id = client.post(
        "/api/v1/imports", params=params, headers=headers, files={"file": ("phones.csv", CSV, "text/csv")}
    ).json()["id"]
    run = f"/api/v1/imports/{import_id}/run"
    mapping_url = f"/api/v1/imports/{import_id}/mapping"
    client.post(run, params=params, headers=headers)
    client.put(mapping_url, params=params, headers=headers, json={"mappings": MAPPING})
    assert "cleaning" in client.post(run, params=params, headers=headers).json()["reports"]

    client.put(mapping_url, params=params, headers=headers, json={"mappings": {**MAPPING, "status": "category"}})
    reports = client.get(f"/api/v1/imports/{import_id}/execution", params=params, headers=headers).json()["reports"]

    assert not {"cleaning", "normalization", "deduplication", "quality_prepared"} & set(reports)
