from io import BytesIO
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from openpyxl import Workbook
from sqlalchemy import text

from app.core.database import Base, SessionLocal, engine
from app.etl import pipeline
from app.main import app
from app.modules import Customer, ETLExecution, MappingConfig, WorkspaceMember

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


@pytest.fixture
def storage(tmp_path, monkeypatch):
    settings = SimpleNamespace(
        storage_root=str(tmp_path),
        max_upload_bytes=25 * 1024 * 1024,
        allowed_upload_extensions=".csv,.xlsx",
        allowed_upload_mime_types="text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/octet-stream",
        etl_run_lock_ttl_seconds=3600,
    )
    monkeypatch.setattr("app.core.config.get_settings", lambda: settings)
    monkeypatch.setattr("app.etl.extract.get_settings", lambda: settings)
    monkeypatch.setattr("app.etl.transform.get_settings", lambda: settings)
    monkeypatch.setattr(
        "app.modules.data_ingestion.file_management.service.get_settings", lambda: settings
    )


@pytest.fixture
def client(storage):
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    return TestClient(app)


def _auth(client: TestClient):
    email = "pipeline@example.com"
    client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "secure-password", "name": "Pipeline"},
    )
    login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "secure-password"},
    )
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    workspaces = client.get("/api/v1/workspaces", headers=headers).json()
    return headers, workspaces[0]["id"]


def _upload(client: TestClient, headers: dict[str, str], workspace_id: str):
    return client.post(
        "/api/v1/imports",
        params={"workspace_id": workspace_id},
        headers=headers,
        files={"file": ("sales.csv", CSV, "text/csv")},
    )


def test_pipeline_lifecycle_and_endpoints(client: TestClient) -> None:
    headers, workspace_id = _auth(client)
    upload = _upload(client, headers, workspace_id)
    assert upload.status_code == 201
    import_id = upload.json()["id"]

    initial = client.get(
        f"/api/v1/imports/{import_id}/execution",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).json()
    assert initial["state"] == "PENDING"

    await_response = client.post(
        f"/api/v1/imports/{import_id}/run",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert await_response.status_code == 200
    awaiting = await_response.json()
    assert awaiting["state"] == "AWAITING_MAPPING"
    assert awaiting["import_status"] == "MAPPING_REQUIRED"
    assert {"extracting", "profiling"} <= set(awaiting["stages"])

    profile = client.get(
        f"/api/v1/imports/{import_id}/profile",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert profile.status_code == 200
    assert profile.json()["rows"] == 2
    assert client.get(
        f"/api/v1/imports/{import_id}/mapping",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).status_code == 200
    assert client.get(
        f"/api/v1/imports/{import_id}/quality",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).status_code == 200
    assert client.post(
        f"/api/v1/imports/{import_id}/validate",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).status_code == 422

    invalid = client.put(
        f"/api/v1/imports/{import_id}/mapping",
        params={"workspace_id": workspace_id},
        headers=headers,
        json={"mappings": {"order_id": "not_a_canonical_field"}},
    )
    assert invalid.status_code == 422

    confirmed = client.put(
        f"/api/v1/imports/{import_id}/mapping",
        params={"workspace_id": workspace_id},
        headers=headers,
        json={"mappings": MAPPING},
    )
    assert confirmed.status_code == 200
    assert client.post(
        f"/api/v1/imports/{import_id}/validate",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).json()["valid"] is True

    completed = client.post(
        f"/api/v1/imports/{import_id}/run",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert completed.status_code == 200
    result = completed.json()
    assert result["state"] == "COMPLETED"
    assert result["import_status"] == "COMPLETED"
    assert {"validating", "quality", "transforming", "loading", "completed"} <= set(result["stages"])
    assert {"profile", "validation", "quality", "load"} <= set(result["reports"])
    assert {
        key: result["reports"]["load"][key]
        for key in ("customers", "orders", "order_items", "products")
    } == {
        "customers": 1,
        "orders": 2,
        "order_items": 2,
        "products": 2,
    }
    assert result["reports"]["load"]["mapping_fingerprint"]
    assert result["reports"]["load"]["attempt"] == result["reports"]["attempt"]

    rerun = client.post(
        f"/api/v1/imports/{import_id}/run",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert rerun.json()["state"] == "COMPLETED"
    rerun_load = rerun.json()["reports"]["load"]
    assert {
        key: rerun_load[key]
        for key in ("customers", "orders", "order_items", "products")
    } == {
        key: result["reports"]["load"][key]
        for key in ("customers", "orders", "order_items", "products")
    }
    assert rerun_load["mapping_fingerprint"] == result["reports"]["load"]["mapping_fingerprint"]
    assert rerun_load["attempt"] == rerun.json()["reports"]["attempt"]


def test_execution_endpoints_enforce_workspace_isolation(client: TestClient) -> None:
    headers, workspace_id = _auth(client)
    other = client.post(
        "/api/v1/workspaces",
        params={"workspace_id": workspace_id},
        headers=headers,
        json={"name": "Other workspace"},
    )
    assert other.status_code == 201
    other_id = other.json()["id"]
    import_id = _upload(client, headers, workspace_id).json()["id"]

    assert client.get(
        f"/api/v1/imports/{import_id}/execution",
        params={"workspace_id": other_id},
        headers=headers,
    ).status_code == 404
    assert client.put(
        f"/api/v1/imports/{import_id}/mapping",
        params={"workspace_id": other_id},
        headers=headers,
        json={"mappings": MAPPING},
    ).status_code == 404
    assert client.post(
        f"/api/v1/imports/{import_id}/run",
        params={"workspace_id": other_id},
        headers=headers,
    ).status_code == 404


LOW_QUALITY_CSV = """customer_id,order_id,order_date,total_amount,sku,quantity,unit_price
C1,O1,2024-01-05,100.50,SKU1,2,50.25
C1,O1,2024-01-05,100.50,SKU1,2,50.25
"""

B_MAPPING = {
    "client_id": "customer_external_id",
    "invoice_id": "order_external_id",
    "date": "order_date",
    "revenue": "total_amount",
    "product_code": "product_external_id",
    "qty": "quantity",
    "cost": "unit_price",
}


def _execution(client: TestClient, headers: dict[str, str], workspace_id: str, import_id: str) -> dict:
    response = client.get(
        f"/api/v1/imports/{import_id}/execution",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert response.status_code == 200
    return response.json()


def _awaiting_import(client: TestClient) -> tuple[dict[str, str], str, str]:
    headers, workspace_id = _auth(client)
    import_id = _upload(client, headers, workspace_id).json()["id"]
    response = client.post(
        f"/api/v1/imports/{import_id}/run",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert response.status_code == 200
    assert response.json()["state"] == "AWAITING_MAPPING"
    return headers, workspace_id, import_id


def _confirm(client: TestClient, headers: dict[str, str], workspace_id: str, import_id: str, payload: dict) -> None:
    response = client.put(
        f"/api/v1/imports/{import_id}/mapping",
        params={"workspace_id": workspace_id},
        headers=headers,
        json=payload,
    )
    assert response.status_code == 200


def _upload_bytes(
    client: TestClient,
    headers: dict[str, str],
    workspace_id: str,
    filename: str,
    content: bytes,
    mime: str,
) -> str:
    response = client.post(
        "/api/v1/imports",
        params={"workspace_id": workspace_id},
        headers=headers,
        files={"file": (filename, content, mime)},
    )
    assert response.status_code == 201
    return response.json()["id"]


def _two_sheet_xlsx() -> bytes:
    workbook = Workbook()
    first = workbook.active
    first.title = "SheetA"
    first.append(list(MAPPING))
    first.append(["C1", "O1", "2024-01-05", "100.50", "SKU1", "2", "50.25"])
    second = workbook.create_sheet("SheetB")
    second.append(list(B_MAPPING))
    second.append(["C2", "O2", "2024-02-06", "80.25", "SKU2", "1", "80.25"])
    buffer = BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()


def test_mapping_confirmation_regulation_state(client: TestClient) -> None:
    headers, workspace_id, import_id = _awaiting_import(client)
    _confirm(client, headers, workspace_id, import_id, {"mappings": MAPPING})
    execution = _execution(client, headers, workspace_id, import_id)
    assert execution["state"] == "AWAITING_MAPPING"
    assert execution["import_status"] == "MAPPING_REQUIRED"
    assert execution["reports"]["mapping_confirmed"] is True
    assert execution["artifacts"]["mapping_fingerprint"]
    assert execution["import_status"] != "READY_FOR_PERSISTENCE"


def test_get_endpoints_do_not_mutate_after_mapping(client: TestClient) -> None:
    headers, workspace_id, import_id = _awaiting_import(client)
    _confirm(client, headers, workspace_id, import_id, {"mappings": MAPPING})
    before = _execution(client, headers, workspace_id, import_id)

    for path in ("", "/profile", "/mapping", "/quality", "/execution"):
        response = client.get(
            f"/api/v1/imports/{import_id}{path}",
            params={"workspace_id": workspace_id},
            headers=headers,
        )
        assert response.status_code == 200

    after = _execution(client, headers, workspace_id, import_id)
    assert after == before


def test_clean_cannot_bypass_validation(client: TestClient) -> None:
    headers, workspace_id, import_id = _awaiting_import(client)
    _confirm(client, headers, workspace_id, import_id, {"mappings": MAPPING})
    response = client.post(
        f"/api/v1/imports/{import_id}/clean",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert response.status_code in (409, 422)
    with SessionLocal() as db:
        assert db.query(Customer).filter(Customer.workspace_id == workspace_id).count() == 0


def test_validate_enables_clean(client: TestClient) -> None:
    headers, workspace_id, import_id = _awaiting_import(client)
    _confirm(client, headers, workspace_id, import_id, {"mappings": MAPPING})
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
    assert quality.status_code == 200, quality.text
    cleaned = client.post(
        f"/api/v1/imports/{import_id}/clean",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert cleaned.status_code == 200
    assert _execution(client, headers, workspace_id, import_id)["state"] == "COMPLETED"


def test_stale_validation_is_rejected_after_mapping_change(client: TestClient) -> None:
    headers, workspace_id, import_id = _awaiting_import(client)
    _confirm(client, headers, workspace_id, import_id, {"mappings": MAPPING})
    assert client.post(
        f"/api/v1/imports/{import_id}/validate",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).status_code == 200
    changed = dict(MAPPING)
    changed["sku"] = "name"
    _confirm(client, headers, workspace_id, import_id, {"mappings": changed})
    assert client.post(
        f"/api/v1/imports/{import_id}/clean",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).status_code == 409


def test_workspace_isolation_for_profile_quality_and_clean(client: TestClient) -> None:
    headers, workspace_id, import_id = _awaiting_import(client)
    other = client.post(
        "/api/v1/workspaces",
        params={"workspace_id": workspace_id},
        headers=headers,
        json={"name": "Isolated workspace"},
    )
    other_id = other.json()["id"]
    for path in ("/profile", "/quality"):
        assert client.get(
            f"/api/v1/imports/{import_id}{path}",
            params={"workspace_id": other_id},
            headers=headers,
        ).status_code == 404
    assert client.post(
        f"/api/v1/imports/{import_id}/clean",
        params={"workspace_id": other_id},
        headers=headers,
    ).status_code == 404


def test_member_cannot_mutate_import_gates(client: TestClient) -> None:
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
        f"/api/v1/imports/{import_id}/profile",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).status_code == 200
    assert client.put(
        f"/api/v1/imports/{import_id}/mapping",
        params={"workspace_id": workspace_id},
        headers=headers,
        json={"mappings": MAPPING},
    ).status_code == 403
    assert client.post(
        f"/api/v1/imports/{import_id}/validate",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).status_code == 403
    assert client.post(
        f"/api/v1/imports/{import_id}/clean",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).status_code == 403


def test_mapping_confirmation_does_not_call_transition(client: TestClient, monkeypatch) -> None:
    headers, workspace_id, import_id = _awaiting_import(client)
    calls: list[tuple[tuple, dict]] = []

    def _recorded_transition(*args, **kwargs):
        calls.append((args, kwargs))

    monkeypatch.setattr(pipeline, "_transition", _recorded_transition)
    response = client.put(
        f"/api/v1/imports/{import_id}/mapping",
        params={"workspace_id": workspace_id},
        headers=headers,
        json={"mappings": MAPPING},
    )
    assert response.status_code == 200
    assert calls == []


def test_mapping_confirmation_deactivates_previous_mapping(client: TestClient) -> None:
    headers, workspace_id, import_id = _awaiting_import(client)
    _confirm(client, headers, workspace_id, import_id, {"mappings": MAPPING})
    changed = dict(MAPPING)
    changed["sku"] = "name"
    _confirm(client, headers, workspace_id, import_id, {"mappings": changed})

    with SessionLocal() as db:
        confirmed = (
            db.query(MappingConfig)
            .filter(MappingConfig.import_batch_id == import_id, MappingConfig.confirmed.is_(True))
            .all()
        )
    assert len(confirmed) == 1
    assert confirmed[0].mapping == changed


def test_rerun_tracks_attempt_and_resets_reports(client: TestClient) -> None:
    headers, workspace_id, import_id = _awaiting_import(client)
    _confirm(client, headers, workspace_id, import_id, {"mappings": MAPPING})
    assert client.post(
        f"/api/v1/imports/{import_id}/run",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).status_code == 200
    first = _execution(client, headers, workspace_id, import_id)
    assert first["reports"]["attempt"] >= 1

    second_response = client.post(
        f"/api/v1/imports/{import_id}/run",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert second_response.status_code == 200
    second = _execution(client, headers, workspace_id, import_id)
    assert second["reports"]["attempt"] > first["reports"]["attempt"]


def test_quality_issues_include_corrections(client: TestClient) -> None:
    headers, workspace_id = _auth(client)
    import_id = _upload_bytes(
        client,
        headers,
        workspace_id,
        "low-quality.csv",
        LOW_QUALITY_CSV.encode(),
        "text/csv",
    )
    assert client.post(
        f"/api/v1/imports/{import_id}/run",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).status_code == 200
    _confirm(client, headers, workspace_id, import_id, {"mappings": MAPPING})
    assert client.post(
        f"/api/v1/imports/{import_id}/validate",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).status_code == 200
    response = client.post(
        f"/api/v1/imports/{import_id}/quality",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert response.status_code == 200
    issues = response.json()["issues"]
    assert issues
    assert all(issue["suggested_correction"] for issue in issues)


def test_profile_columns_include_confidence_scores(client: TestClient) -> None:
    headers, workspace_id, import_id = _awaiting_import(client)
    profile = client.get(
        f"/api/v1/imports/{import_id}/profile",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).json()
    assert profile["columns"]
    for column in profile["columns"]:
        assert isinstance(column["suggestion_confidences"], dict)
    customer = next(item for item in profile["columns"] if item["original_name"] == "customer_id")
    assert customer["suggestion_confidences"]["customer_external_id"] > 0


def test_per_sheet_mapping_is_applied(client: TestClient) -> None:
    headers, workspace_id = _auth(client)
    import_id = _upload_bytes(
        client,
        headers,
        workspace_id,
        "sheets.xlsx",
        _two_sheet_xlsx(),
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )
    assert client.post(
        f"/api/v1/imports/{import_id}/run",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).status_code == 200
    _confirm(
        client,
        headers,
        workspace_id,
        import_id,
        {"mappings": MAPPING, "sheet_mappings": {"SheetB": B_MAPPING}},
    )
    assert client.post(
        f"/api/v1/imports/{import_id}/validate",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).status_code == 200
    assert client.post(
        f"/api/v1/imports/{import_id}/quality",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).status_code == 200
    assert client.post(
        f"/api/v1/imports/{import_id}/clean",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).status_code == 200
    execution = _execution(client, headers, workspace_id, import_id)
    assert execution["artifacts"]["sheet_mappings"] == {"SheetB": B_MAPPING}
    assert execution["reports"]["load"]["customers"] == 2


def test_etl_execution_id_uses_postgres_uuid(client: TestClient) -> None:
    with SessionLocal() as db:
        data_type = db.execute(
            text(
                "SELECT data_type FROM information_schema.columns "
                "WHERE table_name = 'etl_executions' AND column_name = 'id'"
            )
        ).scalar()
    assert data_type == "uuid"


def test_legacy_xls_upload_returns_400(client: TestClient) -> None:
    headers, workspace_id = _auth(client)
    response = client.post(
        "/api/v1/imports",
        params={"workspace_id": workspace_id},
        headers=headers,
        files={"file": ("legacy.xls", b"legacy-bytes", "application/vnd.ms-excel")},
    )
    assert response.status_code == 400


def test_benchmark_script_is_committed() -> None:
    script = Path(__file__).parents[1] / "scripts" / "benchmark_etl.py"
    assert script.exists()


def test_state_status_and_legal_transition_contract() -> None:
    assert pipeline.STATE_TO_STATUS == {
        "PENDING": "UPLOADED",
        "EXTRACTING": "UPLOADED",
        "PROFILING": "PROFILING",
        "AWAITING_MAPPING": "MAPPING_REQUIRED",
        "VALIDATING": "VALIDATING",
        "TRANSFORMING": "CLEANING",
        "LOADING": "PERSISTING",
        "COMPLETED": "COMPLETED",
        "FAILED": "FAILED",
    }
    required = {
        ("PENDING", "EXTRACTING"),
        ("EXTRACTING", "PROFILING"),
        ("PROFILING", "AWAITING_MAPPING"),
        ("AWAITING_MAPPING", "VALIDATING"),
        ("VALIDATING", "TRANSFORMING"),
        ("VALIDATING", "FAILED"),
        ("TRANSFORMING", "LOADING"),
        ("TRANSFORMING", "FAILED"),
        ("LOADING", "COMPLETED"),
        ("LOADING", "FAILED"),
        ("FAILED", "VALIDATING"),
        ("COMPLETED", "VALIDATING"),
    }
    assert all(target in pipeline.LEGAL_TRANSITIONS.get(source, set()) for source, target in required)


def test_sequential_rerun_is_idempotent(client: TestClient) -> None:
    headers, workspace_id, import_id = _awaiting_import(client)
    _confirm(client, headers, workspace_id, import_id, {"mappings": MAPPING})
    first_response = client.post(
        f"/api/v1/imports/{import_id}/run",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert first_response.status_code == 200
    first = _execution(client, headers, workspace_id, import_id)
    first_counts = first["reports"]["load"]
    with SessionLocal() as db:
        first_customers = db.query(Customer).filter(Customer.workspace_id == workspace_id).count()
    assert first_customers == first_counts["customers"]

    second_response = client.post(
        f"/api/v1/imports/{import_id}/run",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert second_response.status_code == 200
    second = _execution(client, headers, workspace_id, import_id)
    assert second["state"] == "COMPLETED"
    count_keys = ("customers", "orders", "order_items", "products")
    assert {
        key: second["reports"]["load"][key] for key in count_keys
    } == {key: first_counts[key] for key in count_keys}
    assert second["reports"]["load"]["mapping_fingerprint"] == first_counts["mapping_fingerprint"]
    assert second["reports"]["load"]["attempt"] == second["reports"]["attempt"]
    assert second["reports"]["attempt"] == first["reports"]["attempt"] + 1
    assert second["reports"]["validation"]["attempt"] == second["reports"]["attempt"]
    with SessionLocal() as db:
        assert db.query(Customer).filter(Customer.workspace_id == workspace_id).count() == first_customers


def test_quality_report_exposes_classification_gate_and_row_refs(client: TestClient) -> None:
    headers, workspace_id = _auth(client)
    import_id = _upload_bytes(
        client, headers, workspace_id, "dup.csv", LOW_QUALITY_CSV.encode(), "text/csv"
    )
    assert client.post(
        f"/api/v1/imports/{import_id}/run",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).status_code == 200
    _confirm(client, headers, workspace_id, import_id, {"mappings": MAPPING})
    assert client.post(
        f"/api/v1/imports/{import_id}/validate",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).status_code == 200
    response = client.post(
        f"/api/v1/imports/{import_id}/quality",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert response.status_code == 200
    body = response.json()
    assert body["scope"] == "staged_mapped"
    assert body["rule_set_version"]
    assert body["classification"]["total_rows"] == 2
    assert body["classification"]["duplicate_already_processed"] == 2
    assert body["gate"]["can_proceed"] is True
    coded = [issue for issue in body["issues"] if issue.get("code")]
    assert coded
    assert all(issue["row_refs"] for issue in coded)


def test_quality_rejects_stale_source_signature(client: TestClient) -> None:
    headers, workspace_id, import_id = _awaiting_import(client)
    _confirm(client, headers, workspace_id, import_id, {"mappings": MAPPING})
    assert client.post(
        f"/api/v1/imports/{import_id}/validate",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).status_code == 200
    with SessionLocal() as db:
        execution = (
            db.query(ETLExecution)
            .filter(ETLExecution.import_batch_id == import_id)
            .first()
        )
        reports = dict(execution.reports or {})
        reports["validation"] = {
            **reports["validation"],
            "source_signature": {"source_id": "stale", "stored_path": "/tmp/stale"},
        }
        execution.reports = reports
        db.commit()
    response = client.post(
        f"/api/v1/imports/{import_id}/quality",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert response.status_code == 409


def test_prepared_quality_scope_is_available_after_clean(client: TestClient) -> None:
    headers, workspace_id, import_id = _awaiting_import(client)
    _confirm(client, headers, workspace_id, import_id, {"mappings": MAPPING})
    assert client.post(
        f"/api/v1/imports/{import_id}/validate",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).status_code == 200
    assert client.post(
        f"/api/v1/imports/{import_id}/quality",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).status_code == 200
    assert client.post(
        f"/api/v1/imports/{import_id}/clean",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).status_code == 200
    response = client.get(
        f"/api/v1/imports/{import_id}/quality",
        params={"workspace_id": workspace_id, "scope": "prepared"},
        headers=headers,
    )
    assert response.status_code == 200
    body = response.json()
    assert body["scope"] == "prepared"
    assert body["not_available"] is False
    assert body["classification"]["total_rows"] == 2
    assert "gate" in body
