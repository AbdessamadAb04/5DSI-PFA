from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app.core.database import Base, SessionLocal, engine
from app.main import app
from app.modules import (
    AnalysisRun,
    Customer,
    ETLExecution,
    ImportBatch,
    Order,
    OrderItem,
    Product,
    SourceFile,
)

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
        "app.modules.data_ingestion.data_import.service.get_settings", lambda: settings
    )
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


def _imports_path(workspace_id: str, suffix: str = "") -> str:
    return f"/api/v1/workspaces/{workspace_id}/imports{suffix}"


def _upload(client: TestClient, headers, workspace_id: str, filename: str):
    content = (SAMPLES / filename).read_bytes()
    media_type = (
        "text/csv" if filename.endswith(".csv") else "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )
    response = client.post(
        _imports_path(workspace_id),
        headers=headers,
        files={"file": (filename, content, media_type)},
    )
    assert response.status_code == 201, response.text
    return response.json()["id"]


def _await_mapping(client: TestClient, headers, workspace_id: str, import_id: str):
    response = client.post(
        _imports_path(workspace_id, f"/{import_id}/run"),
        headers=headers,
    )
    assert response.status_code == 200, response.text
    assert response.json()["state"] == "AWAITING_MAPPING"
    return response.json()


def _confirm(client: TestClient, headers, workspace_id: str, import_id: str):
    response = client.put(
        _imports_path(workspace_id, f"/{import_id}/mapping"),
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


def test_upload_starts_workspace_scoped_profile_workflow(client: TestClient) -> None:
    headers, workspace_id = _auth(client)
    import_id = _upload(client, headers, workspace_id, "crm_clean.csv")
    base = _imports_path(workspace_id, f"/{import_id}")

    snapshot = client.get(f"{base}/profile", headers=headers)
    assert snapshot.status_code == 200
    assert snapshot.json()["not_available"] is True

    profile = client.post(f"{base}/profile", headers=headers)
    assert profile.status_code == 200, profile.text
    assert "not_available" not in profile.json()
    assert profile.json()["rows"] == 60

    execution = client.get(f"{base}/execution", headers=headers)
    assert execution.status_code == 200, execution.text
    assert execution.json()["state"] == "AWAITING_MAPPING"
    assert execution.json()["workspace_id"] == workspace_id


def test_workspace_imports_can_be_listed_and_deleted_with_their_files(
    client: TestClient,
    storage,
) -> None:
    headers, workspace_id = _auth(client)
    import_id = _upload(client, headers, workspace_id, "crm_clean.csv")
    base = _imports_path(workspace_id, f"/{import_id}")

    listing = client.get(_imports_path(workspace_id), headers=headers)
    assert listing.status_code == 200, listing.text
    assert listing.json()[0]["workflow_phase"] == "data_ingestion"
    assert listing.json()[0]["current_step"] == "data_ingestion.file_import_extraction"

    _await_mapping(client, headers, workspace_id, import_id)
    _confirm(client, headers, workspace_id, import_id)
    assert client.get(_imports_path(workspace_id), headers=headers).json()[0]["workflow_phase"] == "data_ingestion"

    validation = client.post(f"{base}/validate", headers=headers)
    assert validation.status_code == 200, validation.text
    assert client.get(_imports_path(workspace_id), headers=headers).json()[0]["workflow_phase"] == "data_engineering"

    quality = client.post(f"{base}/quality", headers=headers)
    assert quality.status_code == 200, quality.text
    assert client.get(_imports_path(workspace_id), headers=headers).json()[0]["workflow_phase"] == "data_engineering"

    clean = client.post(f"{base}/clean", headers=headers)
    assert clean.status_code == 200, clean.text
    completed_etl = client.get(_imports_path(workspace_id), headers=headers).json()[0]
    assert completed_etl["workflow_phase"] == "data_intelligence"
    assert completed_etl["workflow_status"] == "IN_PROGRESS"
    canonical_counts = _canonical_counts(workspace_id)

    with SessionLocal() as db:
        source = db.query(SourceFile).filter(SourceFile.import_batch_id == import_id).one()
        execution = db.query(ETLExecution).filter(
            ETLExecution.import_batch_id == import_id
        ).one()
        raw_path = Path(source.stored_path)
        staged_paths = list(execution.artifacts["staging"])
        validated_path = Path(execution.artifacts["validated"])
        prepared_path = Path(execution.artifacts["prepared"])

    listing = client.get(_imports_path(workspace_id), headers=headers)
    assert listing.status_code == 200, listing.text
    assert [item["id"] for item in listing.json()] == [import_id]
    assert listing.json()[0]["name"] == "crm_clean.csv"

    deleted = client.delete(base, headers=headers)
    assert deleted.status_code == 204, deleted.text
    assert not raw_path.exists()
    assert all(not Path(path).exists() for path in staged_paths)
    assert not validated_path.exists()
    assert not prepared_path.exists()
    assert _canonical_counts(workspace_id) == canonical_counts
    assert client.get(_imports_path(workspace_id), headers=headers).json() == []
    assert client.get(base, headers=headers).status_code == 404
    with SessionLocal() as db:
        assert db.get(ImportBatch, import_id) is None
        assert db.query(SourceFile).filter(SourceFile.import_batch_id == import_id).count() == 0
        assert db.query(ETLExecution).filter(ETLExecution.import_batch_id == import_id).count() == 0


def test_workflow_completion_is_persisted_separately_from_etl(client: TestClient) -> None:
    headers, workspace_id = _auth(client)
    import_id = _upload(client, headers, workspace_id, "crm_clean.csv")
    base = _imports_path(workspace_id, f"/{import_id}")
    _await_mapping(client, headers, workspace_id, import_id)
    _confirm(client, headers, workspace_id, import_id)

    validation = client.post(f"{base}/validate", headers=headers)
    assert validation.status_code == 200, validation.text

    blocked_load = client.post(f"{base}/clean", headers=headers)
    assert blocked_load.status_code == 409

    quality = client.post(f"{base}/quality", headers=headers)
    assert quality.status_code == 200, quality.text
    integration = client.post(f"{base}/clean", headers=headers)
    assert integration.status_code == 200, integration.text

    workflow = client.get(f"{base}/workflow", headers=headers)
    assert workflow.status_code == 200, workflow.text
    assert workflow.json()["etl_state"] == "COMPLETED"
    assert workflow.json()["workflow_status"] == "IN_PROGRESS"
    assert workflow.json()["workflow_phase"] == "data_intelligence"
    assert workflow.json()["current_step"] == "data_intelligence.customer_segmentation"

    analysis = client.post(
        "/api/v1/analytics/runs",
        params={"workspace_id": workspace_id},
        headers=headers,
        json={
            "import_id": import_id,
            "reference_date": "2024-03-15",
            "inactivity_days": 45,
            "segment_count": 3,
        },
    )
    assert analysis.status_code == 201, analysis.text
    analysis_id = analysis.json()["id"]

    workflow = client.get(f"{base}/workflow", headers=headers)
    assert workflow.json()["analysis_run_id"] == analysis_id
    assert workflow.json()["analysis_status"] == "COMPLETED"
    assert workflow.json()["workflow_status"] == "IN_PROGRESS"
    assert workflow.json()["current_step"] == "review_complete"

    for path in (
        f"/api/v1/analytics/segments?workspace_id={workspace_id}&analysis_run_id={analysis_id}",
        f"/api/v1/analytics/churn?workspace_id={workspace_id}&analysis_run_id={analysis_id}",
        f"/api/v1/recommendations?workspace_id={workspace_id}&analysis_run_id={analysis_id}",
    ):
        response = client.get(path, headers=headers)
        assert response.status_code == 200, response.text
        assert all(item["analysis_run_id"] == analysis_id for item in response.json())

    completion = client.post(
        f"{base}/workflow/complete",
        headers=headers,
        json={"analysis_run_id": analysis_id},
    )
    assert completion.status_code == 200, completion.text
    assert completion.json()["workflow_status"] == "COMPLETED"
    assert completion.json()["workflow_phase"] == "complete"
    assert completion.json()["workflow_completed_at"]

    repeated = client.post(
        f"{base}/workflow/complete",
        headers=headers,
        json={"analysis_run_id": analysis_id},
    )
    assert repeated.status_code == 200, repeated.text
    assert repeated.json()["workflow_completed_at"] == completion.json()["workflow_completed_at"]

    listing = client.get(_imports_path(workspace_id), headers=headers)
    assert listing.status_code == 200, listing.text
    assert listing.json()[0]["workflow_status"] == "COMPLETED"
    assert listing.json()[0]["workflow_phase"] == "complete"
    assert listing.json()[0]["analysis_run_id"] == analysis_id

    failed_rerun = client.post(
        "/api/v1/analytics/runs",
        params={"workspace_id": workspace_id},
        headers=headers,
        json={
            "import_id": import_id,
            "reference_date": "2024-03-15",
            "inactivity_days": 1000,
            "segment_count": 3,
        },
    )
    assert failed_rerun.status_code == 422
    reopened = client.get(f"{base}/workflow", headers=headers)
    assert reopened.json()["workflow_status"] == "IN_PROGRESS"
    assert reopened.json()["workflow_completed_at"] is None
    assert reopened.json()["analysis_run_id"] != analysis_id
    assert reopened.json()["analysis_status"] == "FAILED"
    history = client.get(
        "/api/v1/analytics/runs",
        params={"workspace_id": workspace_id, "import_id": import_id},
        headers=headers,
    )
    assert history.status_code == 200, history.text
    assert {run["id"] for run in history.json()} >= {
        analysis_id,
        reopened.json()["analysis_run_id"],
    }
    with SessionLocal() as db:
        previous_run = db.get(AnalysisRun, analysis_id)
        assert previous_run.status == "COMPLETED"

    _confirm(client, headers, workspace_id, import_id)
    stale_completion = client.post(
        f"{base}/workflow/complete",
        headers=headers,
        json={"analysis_run_id": analysis_id},
    )
    assert stale_completion.status_code == 409
    reopened_after_mapping = client.get(f"{base}/workflow", headers=headers)
    assert reopened_after_mapping.json()["analysis_run_id"] is None
    assert reopened_after_mapping.json()["current_step"] == "data_ingestion.data_validation"


@pytest.mark.parametrize(
    ("filename", "sheet_name"),
    [("crm_clean.csv", "Sheet1"), ("crm_clean.xlsx", "CRM_Sales")],
)
def test_clean_files_complete_full_ingestion_and_retry(
    client: TestClient, filename: str, sheet_name: str
) -> None:
    headers, workspace_id = _auth(client)
    import_id = _upload(client, headers, workspace_id, filename)
    with SessionLocal() as db:
        batch = db.get(ImportBatch, import_id)
        source = db.query(SourceFile).filter(SourceFile.import_batch_id == import_id).one()
        execution = db.query(ETLExecution).filter(
            ETLExecution.import_batch_id == import_id
        ).one()
        assert batch is not None and batch.workspace_id == workspace_id
        assert execution.workspace_id == workspace_id
        assert Path(source.stored_path).parent.name == workspace_id

    _await_mapping(client, headers, workspace_id, import_id)

    profile = client.get(
        _imports_path(workspace_id, f"/{import_id}/profile"),
        headers=headers,
    ).json()
    assert profile["rows"] == 60
    assert profile["sheets"] == [sheet_name]
    assert profile["sheet_columns"][sheet_name] == [*MAPPING, "region"]
    assert profile["columns"][0]["suggested_field"] == "customer_external_id"

    _confirm(client, headers, workspace_id, import_id)

    validation = client.post(
        _imports_path(workspace_id, f"/{import_id}/validate"),
        headers=headers,
    )
    assert validation.status_code == 200, validation.text
    assert validation.json()["valid"] is True

    quality = client.post(
        _imports_path(workspace_id, f"/{import_id}/quality"),
        headers=headers,
    )
    assert quality.status_code == 200
    assert quality.json()["score"] > 80

    clean = client.post(
        _imports_path(workspace_id, f"/{import_id}/clean"),
        headers=headers,
    )
    assert clean.status_code == 200, clean.text
    expected_counts = {"customers": 24, "orders": 60, "products": 15, "order_items": 60}
    assert clean.json()["persisted"] == expected_counts
    assert _canonical_counts(workspace_id) == expected_counts

    retry = client.post(
        _imports_path(workspace_id, f"/{import_id}/clean"),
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
        _imports_path(workspace_id, f"/{import_id}/execution"),
        headers=headers,
    ).json()
    assert execution["state"] == "COMPLETED"
    assert execution["import_status"] == "COMPLETED"
    assert Path(execution["artifacts"]["staging"][0]).parents[1].name == workspace_id
    assert Path(execution["artifacts"]["validated"]).parent.name == workspace_id
    assert Path(execution["artifacts"]["prepared"]).parent.name == workspace_id


@pytest.mark.parametrize("filename", ["crm_dirty.csv", "crm_dirty.xlsx"])
def test_dirty_files_are_blocked_with_field_issues_and_cannot_persist(
    client: TestClient, filename: str
) -> None:
    headers, workspace_id = _auth(client)
    import_id = _upload(client, headers, workspace_id, filename)
    _await_mapping(client, headers, workspace_id, import_id)
    _confirm(client, headers, workspace_id, import_id)

    validation = client.post(
        _imports_path(workspace_id, f"/{import_id}/validate"),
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
        "customer.external_id",
        "order.external_id",
        "order.order_date",
        "order.total_amount",
    }.issubset(blockers)
    assert any(issue["severity"] == "WARNING" for issue in issues)

    persist = client.post(
        _imports_path(workspace_id, f"/{import_id}/clean"),
        headers=headers,
    )
    assert persist.status_code == 409
    assert _canonical_counts(workspace_id) == {
        "customers": 0,
        "orders": 0,
        "products": 0,
        "order_items": 0,
    }
