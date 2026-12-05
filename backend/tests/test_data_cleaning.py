import subprocess
import sys
from datetime import date
from pathlib import Path
from types import SimpleNamespace

import polars as pl
import pytest
from fastapi.testclient import TestClient

from app.core.database import Base, engine
from app.etl.extract import extract_to_staging
from app.etl.transform import (
    DATE_TARGETS,
    NUMERIC_TARGETS,
    compute_quality,
    prepare_dataset,
    prepare_dataset_with_report,
)
from app.main import app
from app.modules.data_engineering.data_cleaning.service import clean_sheet
from app.modules.data_engineering.data_quality.service import compute

BACKEND_ROOT = Path(__file__).resolve().parents[1]

ORDER_MAPPING = {
    "customer_id": "customer_external_id",
    "order_id": "order_external_id",
    "order_date": "order_date",
    "total_amount": "total_amount",
    "quantity": "quantity",
}
LINE_MAPPING = {**ORDER_MAPPING, "sku": "sku"}

# Same customer and same date on every row: repeated values that are not duplicates.
REPEATED_VALUES_CSV = """customer_id,order_id,order_date,total_amount,quantity
C1,O1,2024-01-05,10,1
C1,O2,2024-01-05,10,1
C1,O3,2024-01-05,10,1
"""

DUPLICATE_ORDER_CSV = """customer_id,order_id,order_date,total_amount,quantity
C1,O1,2024-01-05,10,1
C2,O1,2024-01-06,20,2
C3,O2,2024-01-07,30,3
C4,O3,2024-01-08,40,4
"""

ORDER_ITEM_CSV = """customer_id,order_id,order_date,total_amount,sku,quantity
C1,O1,2024-01-05,30,SKU1,1
C1,O1,2024-01-05,30,SKU2,2
C2,O2,2024-01-06,20,SKU1,1
"""

DIRTY_CSV = """customer_id,order_id,order_date,total_amount,quantity
 C1 ,O1,2024-01-05, 100.50,2
C1,O1,2024-01-05,100.50,2
C2,O2,not-a-date,abc,1
C3,O3,2024-03-01,   ,1
"""


def _clean(frame: pl.DataFrame, mapping: dict[str, str]):
    return clean_sheet(frame, mapping, date_targets=DATE_TARGETS, numeric_targets=NUMERIC_TARGETS)


@pytest.fixture
def staging(tmp_path: Path, monkeypatch):
    settings = lambda: SimpleNamespace(storage_root=str(tmp_path))  # noqa: E731
    monkeypatch.setattr("app.etl.extract.get_settings", settings)
    monkeypatch.setattr("app.etl.transform.get_settings", settings)

    def build(import_id: str, content: str):
        path = tmp_path / f"{import_id}.csv"
        path.write_text(content, encoding="utf-8")
        return extract_to_staging(import_id, path)

    return build


def test_clean_sheet_counts_every_correction() -> None:
    frame = pl.DataFrame(
        {
            "customer_id": [" C1 ", "C1", "C2", "C3", None],
            "order_id": ["O1", "O1", "O2", "  ", "O4"],
            "order_date": ["2024-01-05", "2024-01-05", "not-a-date", "2024-03-01", ""],
            "total_amount": ["10.5", " 10.5", "abc", "7", "1"],
            "quantity": [1, 1, 2, 3, 4],
        }
    )

    cleaned, report = _clean(frame, ORDER_MAPPING)

    assert report.to_dict() == {
        "rows_in": 5,
        "rows_out": 4,
        "duplicates_removed": 1,
        "trimmed": 2,
        "blank_to_null": 2,
        "invalid_to_null": 2,
    }
    assert cleaned.schema["order_date"] == pl.Date
    assert cleaned.schema["total_amount"] == pl.Float64
    assert cleaned.schema["quantity"] == pl.Int64
    assert cleaned["customer_id"].to_list() == ["C1", "C2", "C3", None]
    assert cleaned["order_id"].to_list() == ["O1", "O2", None, "O4"]
    assert cleaned["order_date"].to_list() == [date(2024, 1, 5), None, date(2024, 3, 1), None]
    assert cleaned["total_amount"].to_list() == [10.5, None, 7.0, 1.0]


def test_clean_sheet_leaves_clean_and_non_string_data_untouched() -> None:
    frame = pl.DataFrame({"order_id": ["O1", "O2"], "quantity": [1, 2], "name": [None, "x"]})

    cleaned, report = _clean(frame, {"order_id": "order_external_id", "quantity": "quantity"})

    assert cleaned.equals(frame)
    assert report.to_dict() == {
        "rows_in": 2,
        "rows_out": 2,
        "duplicates_removed": 0,
        "trimmed": 0,
        "blank_to_null": 0,
        "invalid_to_null": 0,
    }


def test_clean_sheet_handles_empty_frame() -> None:
    frame = pl.DataFrame({"order_id": pl.Series([], dtype=pl.String)})

    cleaned, report = _clean(frame, {"order_id": "order_external_id"})

    assert cleaned.height == 0
    assert report.rows_in == report.rows_out == report.duplicates_removed == 0


def test_prepare_dataset_with_report_writes_cleaned_parquet(staging) -> None:
    extraction = staging("dirty", DIRTY_CSV)

    artifacts, report = prepare_dataset_with_report(extraction, ORDER_MAPPING)

    # In the preparation chain, date parsing belongs to normalization: "not-a-date" is
    # counted there (date.failed), while cleaning still counts the invalid amount "abc".
    cleaning = report["cleaning"]
    assert cleaning["sheets"] == {
        "Sheet1": {
            "rows_in": 4,
            "rows_out": 3,
            "duplicates_removed": 1,
            "trimmed": 2,
            "blank_to_null": 1,
            "invalid_to_null": 1,
        }
    }
    assert cleaning["totals"] == cleaning["sheets"]["Sheet1"]
    assert report["normalization"]["totals"]["date"] == {"changed": 0, "failed": 1}
    prepared = pl.read_parquet(Path(artifacts["prepared"], "Sheet1.parquet"))
    assert set(prepared.columns) == set(ORDER_MAPPING.values())
    assert prepared["customer_external_id"].to_list() == ["C1", "C2", "C3"]
    assert prepared["total_amount"].to_list() == [100.5, None, None]
    assert prepared["order_date"].to_list() == [date(2024, 1, 5), None, date(2024, 3, 1)]
    assert Path(artifacts["validated"], "Sheet1.parquet").is_file()
    assert prepare_dataset(extraction, ORDER_MAPPING) == artifacts


def test_repeated_non_key_values_do_not_lower_uniqueness(staging) -> None:
    result = compute_quality("repeated", staging("repeated", REPEATED_VALUES_CSV), ORDER_MAPPING)

    assert result.uniqueness == 100.0
    assert result.score == 100.0
    assert result.issues == []


def test_duplicate_order_keys_lower_uniqueness(staging) -> None:
    result = compute_quality("dup", staging("dup", DUPLICATE_ORDER_CSV), ORDER_MAPPING)

    assert result.uniqueness == 75.0
    uniqueness = [issue for issue in result.issues if issue.dimension == "uniqueness"]
    assert len(uniqueness) == 1
    assert uniqueness[0].count == 1
    assert "order_external_id" in uniqueness[0].description


def test_line_key_uses_sku_when_mapped(staging) -> None:
    extraction = staging("items", ORDER_ITEM_CSV)

    assert compute_quality("items", extraction, LINE_MAPPING).uniqueness == 100.0
    assert compute_quality("items", extraction, ORDER_MAPPING).uniqueness == pytest.approx(66.67)


def test_product_external_id_takes_precedence_over_sku(staging) -> None:
    csv = "customer_id,order_id,order_date,total_amount,product_id,sku,quantity\n" \
          "C1,O1,2024-01-05,30,P1,SAME,1\n" \
          "C1,O1,2024-01-05,30,P2,SAME,2\n"
    mapping = {**ORDER_MAPPING, "product_id": "product_external_id", "sku": "sku"}

    assert compute("both", staging("both", csv), mapping).uniqueness == 100.0


def test_modules_import_without_cycles() -> None:
    for module in (
        "app.modules.data_engineering.data_cleaning.service",
        "app.modules.data_engineering.data_quality.service",
        "app.etl.transform",
        "app.etl.pipeline",
    ):
        completed = subprocess.run(
            [sys.executable, "-c", f"import {module}"],
            cwd=BACKEND_ROOT,
            capture_output=True,
            text=True,
        )
        assert completed.returncode == 0, completed.stderr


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


def test_pipeline_stores_cleaning_report(client: TestClient) -> None:
    credentials = {"email": "cleaning@example.com", "password": "secure-password"}
    client.post("/api/v1/auth/register", json={**credentials, "name": "Cleaning"})
    token = client.post("/api/v1/auth/login", json=credentials).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    params = {"workspace_id": client.get("/api/v1/workspaces", headers=headers).json()[0]["id"]}
    # Passes validation (only whitespace + an exact duplicate once trimmed); cleaning fixes the rest.
    csv = (
        "customer_id,order_id,order_date,total_amount,quantity\n"
        " C1 ,O1,2024-01-05,100.50,2\n"
        "C1,O1,2024-01-05,100.50,2\n"
        "C2,O2,2024-02-02,80,1\n"
        "C3,O3,2024-03-01,30,1\n"
    )
    import_id = client.post(
        "/api/v1/imports",
        params=params,
        headers=headers,
        files={"file": ("dirty.csv", csv, "text/csv")},
    ).json()["id"]
    run = f"/api/v1/imports/{import_id}/run"

    assert client.post(run, params=params, headers=headers).status_code == 200
    assert client.put(
        f"/api/v1/imports/{import_id}/mapping",
        params=params,
        headers=headers,
        json={"mappings": ORDER_MAPPING},
    ).status_code == 200
    result = client.post(run, params=params, headers=headers).json()

    assert result["state"] == "COMPLETED"
    cleaning = result["reports"]["cleaning"]
    assert cleaning["sheets"]["Sheet1"]["duplicates_removed"] == 1
    assert cleaning["sheets"]["Sheet1"]["trimmed"] == 1
    assert cleaning["totals"]["rows_out"] == 3
    assert result["reports"]["load"]["customers"] == 3
    assert result["reports"]["load"]["orders"] == 3
