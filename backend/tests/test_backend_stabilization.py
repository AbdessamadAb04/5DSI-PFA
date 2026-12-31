from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path
from threading import Event
from types import SimpleNamespace

import joblib
import numpy as np
import pytest
from fastapi.testclient import TestClient
from sklearn.ensemble import RandomForestClassifier

from app.core.database import Base, SessionLocal, engine
from app.etl import pipeline
from app.etl.pipeline import PipelineConflictError
from app.main import app
from app.modules import (
    AnalysisRun,
    Customer,
    CustomerFeatureSnapshot,
    CustomerPrediction,
    ETLExecution,
    ImportBatch,
    SourceFile,
    WorkspaceMember,
)
from app.modules.business_intelligence.recommendations.recommendations.service import should_upsell_cross_sell

CSV = """customer_id,order_id,order_date,total_amount,sku,quantity,unit_price
C1,O1,2024-01-05,100.50,SKU1,2,50.25
C1,O2,2024-02-06,80.25,SKU2,1,80.25
"""

MAPPING = {
    "customer_id": "customer_external_id",
    "order_id": "order_external_id",
    "order_date": "order_date",
    "total_amount": "total_amount",
    "sku": "product_external_id",
    "quantity": "quantity",
    "unit_price": "unit_price",
}

MAPPING_B = {
    **MAPPING,
    "sku": "sku",
}


@pytest.fixture
def storage(tmp_path, monkeypatch):
    settings = SimpleNamespace(
        storage_root=str(tmp_path),
        max_upload_bytes=1024 * 1024,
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


def _auth(client: TestClient, email: str = "stabilization@example.com"):
    client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "secure-password", "name": "Stabilization"},
    )
    login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "secure-password"},
    )
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    workspaces = client.get("/api/v1/workspaces", headers=headers).json()
    return headers, workspaces[0]["id"]


def _upload(client: TestClient, headers: dict[str, str], workspace_id: str, filename: str = "sales.csv"):
    return client.post(
        "/api/v1/imports",
        params={"workspace_id": workspace_id},
        headers=headers,
        files={"file": (filename, CSV, "text/csv")},
    )


def _awaiting_import(client: TestClient):
    headers, workspace_id = _auth(client)
    import_id = _upload(client, headers, workspace_id).json()["id"]
    run = client.post(
        f"/api/v1/imports/{import_id}/run",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert run.status_code == 200
    return headers, workspace_id, import_id


def _execution(client: TestClient, headers: dict[str, str], workspace_id: str, import_id: str):
    return client.get(
        f"/api/v1/imports/{import_id}/execution",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).json()


def _canonical_customer_count(workspace_id: str) -> int:
    with SessionLocal() as db:
        return db.query(Customer).filter(Customer.workspace_id == workspace_id).count()


def test_mapping_confirmation_keeps_authoritative_state(client: TestClient) -> None:
    headers, workspace_id, import_id = _awaiting_import(client)

    response = client.put(
        f"/api/v1/imports/{import_id}/mapping",
        params={"workspace_id": workspace_id},
        headers=headers,
        json={"mappings": MAPPING},
    )
    assert response.status_code == 200

    execution = _execution(client, headers, workspace_id, import_id)
    assert execution["state"] == "AWAITING_MAPPING"
    assert execution["import_status"] == "MAPPING_REQUIRED"
    assert execution["reports"]["mapping_confirmed"] is True
    assert "mapping_fingerprint" in execution["artifacts"]


def test_profile_and_mapping_expose_sheet_metadata(client: TestClient) -> None:
    headers, workspace_id, import_id = _awaiting_import(client)

    profile = client.get(
        f"/api/v1/imports/{import_id}/profile",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert profile.status_code == 200
    assert profile.json()["sheet_columns"] == {
        "Sheet1": ["customer_id", "order_id", "order_date", "total_amount", "sku", "quantity", "unit_price"]
    }

    response = client.put(
        f"/api/v1/imports/{import_id}/mapping",
        params={"workspace_id": workspace_id},
        headers=headers,
        json={"mappings": MAPPING, "sheet_mappings": {"Sheet1": MAPPING}},
    )
    assert response.status_code == 200

    mapping = client.get(
        f"/api/v1/imports/{import_id}/mapping",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert mapping.status_code == 200
    assert mapping.json()["mapping"] == MAPPING
    assert mapping.json()["sheet_mappings"] == {"Sheet1": MAPPING}


def test_get_endpoints_do_not_mutate_state(client: TestClient) -> None:
    headers, workspace_id, import_id = _awaiting_import(client)
    before = _execution(client, headers, workspace_id, import_id)

    for path in ("profile", "mapping", "quality", "execution"):
        for _ in range(2):
            response = client.get(
                f"/api/v1/imports/{import_id}/{path}",
                params={"workspace_id": workspace_id},
                headers=headers,
            )
            assert response.status_code == 200

    after = _execution(client, headers, workspace_id, import_id)
    assert after["state"] == before["state"]
    assert after["import_status"] == before["import_status"]
    assert after["stages"] == before["stages"]
    assert after["reports"] == before["reports"]


def test_clean_requires_successful_validation(client: TestClient) -> None:
    headers, workspace_id, import_id = _awaiting_import(client)
    confirmed = client.put(
        f"/api/v1/imports/{import_id}/mapping",
        params={"workspace_id": workspace_id},
        headers=headers,
        json={"mappings": MAPPING},
    )
    assert confirmed.status_code == 200

    response = client.post(
        f"/api/v1/imports/{import_id}/clean",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert response.status_code == 409
    assert _canonical_customer_count(workspace_id) == 0


def test_validation_enables_clean(client: TestClient) -> None:
    headers, workspace_id, import_id = _awaiting_import(client)
    client.put(
        f"/api/v1/imports/{import_id}/mapping",
        params={"workspace_id": workspace_id},
        headers=headers,
        json={"mappings": MAPPING},
    )
    validated = client.post(
        f"/api/v1/imports/{import_id}/validate",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert validated.status_code == 200
    assert validated.json()["valid"] is True

    quality = client.post(
        f"/api/v1/imports/{import_id}/quality",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert quality.status_code == 200, quality.text

    cleaned = client.post(
        f"/api/v1/imports/{import_id}/clean",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert cleaned.status_code == 200
    assert cleaned.json()["persisted"]["customers"] == 1
    assert _execution(client, headers, workspace_id, import_id)["state"] == "COMPLETED"


def test_mapping_change_invalidates_validation(client: TestClient) -> None:
    headers, workspace_id, import_id = _awaiting_import(client)
    client.put(
        f"/api/v1/imports/{import_id}/mapping",
        params={"workspace_id": workspace_id},
        headers=headers,
        json={"mappings": MAPPING},
    )
    validated = client.post(
        f"/api/v1/imports/{import_id}/validate",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert validated.status_code == 200
    quality = client.post(
        f"/api/v1/imports/{import_id}/quality",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert quality.status_code == 200

    changed = client.put(
        f"/api/v1/imports/{import_id}/mapping",
        params={"workspace_id": workspace_id},
        headers=headers,
        json={"mappings": MAPPING_B},
    )
    assert changed.status_code == 200
    reports = _execution(client, headers, workspace_id, import_id)["reports"]
    assert "validation" not in reports
    assert "quality" not in reports

    cleaned = client.post(
        f"/api/v1/imports/{import_id}/clean",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert cleaned.status_code == 409
    assert _canonical_customer_count(workspace_id) == 0


def test_execution_does_not_expose_internal_failure_details(client: TestClient) -> None:
    headers, workspace_id, import_id = _awaiting_import(client)
    internal_detail = "C:\\private\\customer.csv: parser stack trace"
    with SessionLocal() as db:
        batch = db.get(ImportBatch, import_id)
        execution = (
            db.query(ETLExecution)
            .filter(ETLExecution.import_batch_id == import_id)
            .one()
        )
        pipeline._fail(db, batch, execution, internal_detail)

    response = client.get(
        f"/api/v1/imports/{import_id}/execution",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert response.status_code == 200
    assert internal_detail not in response.text
    assert response.json()["error"] == "Import processing failed. Review the stage status and retry."
    assert all(
        stage.get("error") != internal_detail
        for stage in response.json()["stages"].values()
    )


def test_import_api_does_not_expose_internal_value_errors(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    headers, workspace_id, import_id = _awaiting_import(client)
    internal_detail = "C:\\private\\customer.csv: parser stack trace"

    def fail_profile(*args, **kwargs):
        raise ValueError(internal_detail)

    monkeypatch.setattr(pipeline, "profile_snapshot", fail_profile)
    response = client.get(
        f"/api/v1/imports/{import_id}/profile",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert response.status_code == 400
    assert internal_detail not in response.text
    assert response.json()["error"] == "The request could not be processed."

    def fail_run(*args, **kwargs):
        raise ValueError(internal_detail)

    monkeypatch.setattr(pipeline, "run_pipeline", fail_run)
    response = client.post(
        f"/api/v1/imports/{import_id}/run",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert response.status_code == 422
    assert internal_detail not in response.text
    assert response.json()["detail"] == (
        "The import could not be processed. Review the current stage and retry."
    )


def test_member_cannot_mutate_import(client: TestClient) -> None:
    headers, workspace_id, import_id = _awaiting_import(client)
    with SessionLocal() as db:
        membership = (
            db.query(WorkspaceMember)
            .filter(
                WorkspaceMember.workspace_id == workspace_id,
                WorkspaceMember.role == "OWNER",
            )
            .first()
        )
        membership.role = "MEMBER"
        db.commit()

    assert client.get(
        f"/api/v1/imports/{import_id}",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).status_code == 200
    assert client.post(
        f"/api/v1/imports/{import_id}/run",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).status_code == 403


def test_oversized_upload_is_rejected(client: TestClient, storage) -> None:
    storage.max_upload_bytes = 50
    headers, workspace_id = _auth(client, "oversized@example.com")
    response = client.post(
        "/api/v1/imports",
        params={"workspace_id": workspace_id},
        headers=headers,
        files={"file": ("sales.csv", CSV, "text/csv")},
    )
    assert response.status_code == 413


def test_spoofed_xlsx_upload_is_rejected(client: TestClient) -> None:
    headers, workspace_id = _auth(client, "spoofed@example.com")
    response = client.post(
        "/api/v1/imports",
        params={"workspace_id": workspace_id},
        headers=headers,
        files={"file": ("sales.xlsx", CSV, "text/csv")},
    )
    assert response.status_code == 400


BAD_CSV = """customer_id,order_id,order_date,total_amount,sku,quantity,unit_price
C1,O1,not-a-date,100.50,SKU1,2,50.25
"""


def _upload_csv(client: TestClient, headers: dict[str, str], workspace_id: str, content: str):
    return client.post(
        "/api/v1/imports",
        params={"workspace_id": workspace_id},
        headers=headers,
        files={"file": ("sales.csv", content, "text/csv")},
    )


def _set_role(workspace_id: str, role: str) -> None:
    with SessionLocal() as db:
        membership = (
            db.query(WorkspaceMember)
            .filter(WorkspaceMember.workspace_id == workspace_id)
            .first()
        )
        membership.role = role
        db.commit()


@pytest.mark.parametrize(
    ("current", "new"),
    [
        ("PENDING", "COMPLETED"),
        ("AWAITING_MAPPING", "LOADING"),
        ("LOADING", "VALIDATING"),
    ],
)
def test_invalid_transitions_are_rejected(current: str, new: str) -> None:
    execution = SimpleNamespace(state=current)
    with pytest.raises(PipelineConflictError):
        pipeline._assert_transition(execution, new)


def test_get_execution_does_not_create_execution(client: TestClient) -> None:
    headers, workspace_id = _auth(client, "noexec@example.com")
    import_id = _upload(client, headers, workspace_id).json()["id"]
    with SessionLocal() as db:
        execution = db.query(ETLExecution).filter(ETLExecution.import_batch_id == import_id).first()
        db.delete(execution)
        db.commit()

    response = client.get(
        f"/api/v1/imports/{import_id}/execution",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert response.status_code == 404
    with SessionLocal() as db:
        assert db.query(ETLExecution).filter(ETLExecution.import_batch_id == import_id).count() == 0


def test_failed_validation_and_retry_persist_truthful_state(client: TestClient) -> None:
    headers, workspace_id = _auth(client, "failure@example.com")
    import_id = _upload_csv(client, headers, workspace_id, BAD_CSV).json()["id"]
    assert client.post(
        f"/api/v1/imports/{import_id}/run",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).status_code == 200
    assert client.put(
        f"/api/v1/imports/{import_id}/mapping",
        params={"workspace_id": workspace_id},
        headers=headers,
        json={"mappings": MAPPING},
    ).status_code == 200
    assert client.post(
        f"/api/v1/imports/{import_id}/validate",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).status_code == 422

    failed = _execution(client, headers, workspace_id, import_id)
    assert failed["state"] == "FAILED"
    assert failed["import_status"] == "FAILED"
    assert failed["error"]
    assert failed["finished_at"]
    assert client.post(
        f"/api/v1/imports/{import_id}/clean",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).status_code == 409

    with SessionLocal() as db:
        source = db.query(SourceFile).filter(SourceFile.import_batch_id == import_id).first()
        Path(source.stored_path).write_text(CSV, encoding="utf-8")

    retried = client.post(
        f"/api/v1/imports/{import_id}/run",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert retried.status_code == 200
    assert retried.json()["state"] == "COMPLETED"
    assert _canonical_customer_count(workspace_id) == 1

    again = client.post(
        f"/api/v1/imports/{import_id}/run",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert again.json()["state"] == "COMPLETED"
    assert _canonical_customer_count(workspace_id) == 1


def test_concurrent_runs_are_guarded(client: TestClient, monkeypatch) -> None:
    headers, workspace_id = _auth(client, "concurrent@example.com")
    import_id = _upload(client, headers, workspace_id).json()["id"]
    original = pipeline.extract_stage
    started = Event()
    release = Event()

    def slow_extract(*args, **kwargs):
        started.set()
        release.wait(5)
        return original(*args, **kwargs)

    monkeypatch.setattr(pipeline, "extract_stage", slow_extract)
    url = f"/api/v1/imports/{import_id}/run"
    with ThreadPoolExecutor(max_workers=2) as pool:
        first = pool.submit(client.post, url, params={"workspace_id": workspace_id}, headers=headers)
        assert started.wait(5)
        second = client.post(url, params={"workspace_id": workspace_id}, headers=headers)
        release.set()
        first_result = first.result()

    assert first_result.status_code == 200
    assert second.status_code == 409


def test_stale_run_claim_can_be_reclaimed(client: TestClient, storage) -> None:
    storage.etl_run_lock_ttl_seconds = 1
    headers, workspace_id = _auth(client, "stale@example.com")
    import_id = _upload(client, headers, workspace_id).json()["id"]
    stale = datetime.now(timezone.utc) - timedelta(seconds=10)
    with SessionLocal() as db:
        execution = db.query(ETLExecution).filter(ETLExecution.import_batch_id == import_id).first()
        execution.run_owner = "previous-worker"
        execution.run_token = "stale-token"
        execution.run_claimed_at = stale
        execution.run_heartbeat_at = stale
        db.commit()

    response = client.post(
        f"/api/v1/imports/{import_id}/run",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert response.status_code == 200, response.text
    assert response.json()["state"] == "AWAITING_MAPPING"


def _mark_execution(import_id: str, *, state: str, heartbeat: datetime) -> None:
    with SessionLocal() as db:
        execution = db.query(ETLExecution).filter(ETLExecution.import_batch_id == import_id).first()
        execution.state = state
        execution.run_owner = "previous-worker"
        execution.run_token = "held-token"
        execution.run_claimed_at = heartbeat
        execution.run_heartbeat_at = heartbeat
        db.commit()


def test_stale_transient_claim_does_not_block_run(client: TestClient, storage) -> None:
    storage.etl_run_lock_ttl_seconds = 1
    headers, workspace_id = _auth(client, "stale-transient@example.com")
    import_id = _upload(client, headers, workspace_id).json()["id"]
    stale = datetime.now(timezone.utc) - timedelta(seconds=10)
    _mark_execution(import_id, state="EXTRACTING", heartbeat=stale)

    response = client.post(
        f"/api/v1/imports/{import_id}/run",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert response.status_code == 200, response.text
    assert response.json()["state"] == "AWAITING_MAPPING"


def test_restart_recovers_stale_transient_claim(client: TestClient, storage) -> None:
    storage.etl_run_lock_ttl_seconds = 1
    headers, workspace_id = _auth(client, "stale-restart@example.com")
    import_id = _upload(client, headers, workspace_id).json()["id"]
    stale = datetime.now(timezone.utc) - timedelta(seconds=10)
    _mark_execution(import_id, state="TRANSFORMING", heartbeat=stale)
    _set_role(workspace_id, "ADMIN")

    response = client.post(
        f"/api/v1/workspaces/{workspace_id}/imports/{import_id}/restart",
        headers=headers,
    )
    assert response.status_code == 200, response.text
    assert response.json()["state"] == "AWAITING_MAPPING"


def test_restart_conflicts_with_live_claim(client: TestClient, storage) -> None:
    headers, workspace_id = _auth(client, "live-restart@example.com")
    import_id = _upload(client, headers, workspace_id).json()["id"]
    _mark_execution(import_id, state="EXTRACTING", heartbeat=datetime.now(timezone.utc))
    _set_role(workspace_id, "ADMIN")

    response = client.post(
        f"/api/v1/workspaces/{workspace_id}/imports/{import_id}/restart",
        headers=headers,
    )
    assert response.status_code == 409


def test_admin_can_mutate(client: TestClient) -> None:
    headers, workspace_id = _auth(client, "admin@example.com")
    import_id = _upload(client, headers, workspace_id).json()["id"]
    _set_role(workspace_id, "ADMIN")
    response = client.post(
        f"/api/v1/imports/{import_id}/run",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert response.status_code == 200


def test_upload_validation_rejects_bad_files_without_internal_paths(client: TestClient, storage) -> None:
    headers, workspace_id = _auth(client, "uploads@example.com")
    cases = [
        ("bad.txt", b"customer_id\nC1", "text/plain"),
        ("empty.csv", b"", "text/csv"),
        ("binary.csv", b"\xff\xfe\x00bad", "text/csv"),
    ]
    for filename, content, content_type in cases:
        response = client.post(
            "/api/v1/imports",
            params={"workspace_id": workspace_id},
            headers=headers,
            files={"file": (filename, content, content_type)},
        )
        assert response.status_code == 400
        assert storage.storage_root not in str(response.json()["detail"])
        assert "Traceback" not in str(response.json()["detail"])


def test_artifact_and_quality_metadata_are_truthful(client: TestClient) -> None:
    headers, workspace_id, import_id = _awaiting_import(client)
    client.put(
        f"/api/v1/imports/{import_id}/mapping",
        params={"workspace_id": workspace_id},
        headers=headers,
        json={"mappings": MAPPING},
    )
    client.post(
        f"/api/v1/imports/{import_id}/run",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    execution = _execution(client, headers, workspace_id, import_id)
    semantics = execution["reports"]["artifact_semantics"]
    assert "content-equivalent staging copy" in semantics["validated"]
    assert execution["reports"]["mapping_confidence"] == "heuristic_suggestions_only"
    quality = client.get(
        f"/api/v1/imports/{import_id}/quality",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).json()
    assert all("suggested_correction" in issue or issue["severity"] == "BLOCKER" for issue in quality["issues"])


def _seed_analysis(storage, workspace_id: str, inactivity_days: int = 30):
    with SessionLocal() as db:
        analysis = AnalysisRun(
            workspace_id=workspace_id,
            status="COMPLETED",
            reference_date=datetime.now(timezone.utc),
            configuration={"inactivity_days": inactivity_days},
            model_name="RandomForestClassifier",
            model_version="rfm-churn-v1",
            feature_definition_version="rfm-v1",
            evaluation_status="experimental_unvalidated",
            experimental=True,
        )
        db.add(analysis)
        db.flush()
        recencies = list(range(10, 130, 10))
        matrix = []
        for index, recency in enumerate(recencies):
            customer = Customer(
                workspace_id=workspace_id,
                external_id=f"AC{index}",
                name=f"Analysis customer {index}",
            )
            db.add(customer)
            db.flush()
            average = Decimal("10.0000") if recency < inactivity_days else Decimal("80.0000")
            db.add(
                CustomerFeatureSnapshot(
                    workspace_id=workspace_id,
                    analysis_run_id=analysis.id,
                    customer_id=customer.id,
                    recency=recency,
                    frequency=3,
                    monetary=Decimal("300.0000"),
                    average_order_value=average,
                    customer_lifetime=100,
                    purchase_interval=30.0,
                )
            )
            matrix.append([recency, 3, 300.0, float(average)])
        targets = [1 if recency >= inactivity_days else 0 for recency in recencies]
        model = RandomForestClassifier(n_estimators=20, random_state=42).fit(np.array(matrix), targets)
        models_root = Path(storage.storage_root) / "models"
        models_root.mkdir(parents=True, exist_ok=True)
        artifact = models_root / f"{analysis.id}.joblib"
        joblib.dump(model, artifact)
        analysis.model_artifact_path = str(artifact)
        db.flush()
        prediction = CustomerPrediction(
            workspace_id=workspace_id,
            analysis_run_id=analysis.id,
            customer_id=db.query(CustomerFeatureSnapshot)
            .filter(CustomerFeatureSnapshot.analysis_run_id == analysis.id)
            .first()
            .customer_id,
            probability=0.82,
            risk_level="HIGH",
            model_name="RandomForestClassifier",
        )
        db.add(prediction)
        db.commit()
        return analysis.id, prediction.id


def test_explanation_uses_configured_threshold_and_persisted_model(client: TestClient, storage) -> None:
    headers, workspace_id = _auth(client, "explanation@example.com")
    _, prediction_id = _seed_analysis(storage, workspace_id)
    response = client.get(
        f"/api/v1/analytics/churn/{prediction_id}/explanation",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["inactivity_days"] == 30
    assert body["model_version"] == "rfm-churn-v1"
    assert body["experimental"] is True
    assert len(body["main_factors"]) == 4


def test_explanation_with_missing_artifact_is_controlled(client: TestClient, storage) -> None:
    headers, workspace_id = _auth(client, "missingmodel@example.com")
    analysis_id, prediction_id = _seed_analysis(storage, workspace_id)
    with SessionLocal() as db:
        analysis = db.get(AnalysisRun, analysis_id)
        analysis.model_artifact_path = str(Path(storage.storage_root) / "models" / "missing.joblib")
        db.commit()

    response = client.get(
        f"/api/v1/analytics/churn/{prediction_id}/explanation",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert response.status_code == 422
    assert response.json()["detail"] == "Model artifact not available"


def test_explanation_is_workspace_scoped(client: TestClient, storage) -> None:
    headers, workspace_id = _auth(client, "scopemodel@example.com")
    _, prediction_id = _seed_analysis(storage, workspace_id)
    other = client.post(
        "/api/v1/workspaces",
        params={"workspace_id": workspace_id},
        headers=headers,
        json={"name": "Other analytics workspace"},
    )
    other_id = other.json()["id"]
    response = client.get(
        f"/api/v1/analytics/churn/{prediction_id}/explanation",
        params={"workspace_id": other_id},
        headers=headers,
    )
    assert response.status_code == 404


def test_churn_response_marks_outputs_experimental(client: TestClient, storage) -> None:
    headers, workspace_id = _auth(client, "churnmeta@example.com")
    _seed_analysis(storage, workspace_id)
    response = client.get(
        "/api/v1/analytics/churn",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert response.status_code == 200
    assert response.json()[0]["experimental"] is True
    assert response.json()[0]["calibrated"] is False


def test_failed_analysis_persists_failed_state(client: TestClient) -> None:
    headers, workspace_id = _auth(client, "analysisfailed@example.com")
    response = client.post(
        "/api/v1/analytics/runs",
        params={"workspace_id": workspace_id},
        headers=headers,
        json={"inactivity_days": 30},
    )
    assert response.status_code == 422
    with SessionLocal() as db:
        analysis = (
            db.query(AnalysisRun)
            .filter(AnalysisRun.workspace_id == workspace_id)
            .order_by(AnalysisRun.created_at.desc())
            .first()
        )
        assert analysis.status == "FAILED"
        assert analysis.error
        assert analysis.completed_at


def test_upsell_signal_has_positive_and_negative_cases() -> None:
    positive = SimpleNamespace(frequency=6, average_order_value=Decimal("10.0000"))
    negative_low_frequency = SimpleNamespace(frequency=4, average_order_value=Decimal("10.0000"))
    negative_high_aov = SimpleNamespace(frequency=6, average_order_value=Decimal("80.0000"))
    assert should_upsell_cross_sell(positive, 50.0) is True
    assert should_upsell_cross_sell(negative_low_frequency, 50.0) is False
    assert should_upsell_cross_sell(negative_high_aov, 50.0) is False
