from datetime import date
from pathlib import Path
from types import SimpleNamespace

import polars as pl
import pytest
from fastapi.testclient import TestClient

from app.core.database import Base, SessionLocal, engine
from app.etl.extract import extract_to_staging
from app.etl.schemas import ExtractionResult, SheetExtraction
from app.etl.transform import prepare_dataset_with_report, validate_extraction
from app.main import app
from app.modules import Customer, Order, OrderItem
from app.modules.data_engineering.data_preparation.service import REPORT_KEYS, prepare, prepare_frame

MAPPING = {
    "customer_id": "customer_external_id",
    "name": "name",
    "email": "email",
    "order_id": "order_external_id",
    "order_date": "order_date",
    "status": "status",
    "sku": "sku",
    "quantity": "quantity",
    "unit_price": "unit_price",
}

# Row 2 repeats row 1 in other spellings (date format, email case, status, whitespace): it is
# not an exact duplicate for cleaning, but becomes the same (O1, SKU1) line after normalization.
DIRTY_CSV = """customer_id,name,email,order_id,order_date,status,sku,quantity,unit_price
C1,JOHN DOE,John.Doe@Example.COM,O1,2024-01-05,completed,SKU1,2,10
C1, john doe ,john.doe@example.com,O1,05/01/2024,COMPLETED,SKU1,2,10
C1,JOHN DOE,john.doe@example.com,O1,05/01/2024,Completed,SKU2,1,5
C2,mary ann,MARY@EXAMPLE.COM,O2,07-02-2024,Canceled,SKU1,1,10
C3,Bob,mary@example.com,O3,2024-03-01,shipped,SKU2,3,5
"""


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


def test_prepare_frame_chains_clean_normalize_deduplicate() -> None:
    frame = pl.read_csv(DIRTY_CSV.encode())

    result, cleaning, normalization, deduplication = prepare_frame(frame, MAPPING)

    assert cleaning.trimmed == 1
    assert cleaning.duplicates_removed == 0
    assert normalization.to_dict()["date"] == {"changed": 3, "failed": 0}
    assert normalization.to_dict()["email"]["changed"] == 2
    assert deduplication.removed == 1
    assert deduplication.flagged == 2
    assert result["order_id"].to_list() == ["O1", "O1", "O2", "O3"]
    assert result["name"].to_list() == ["John Doe", "John Doe", "Mary Ann", "Bob"]
    assert result["status"].to_list() == ["COMPLETED", "COMPLETED", "CANCELLED", "SHIPPED"]
    assert result["order_date"].to_list() == [
        date(2024, 1, 5), date(2024, 1, 5), date(2024, 2, 7), date(2024, 3, 1),
    ]


def test_prepare_writes_artifacts_and_merged_report(staging, tmp_path: Path) -> None:
    extraction = staging("prepare", DIRTY_CSV)

    artifacts, report = prepare(extraction, MAPPING, storage_root=tmp_path)

    assert tuple(report) == REPORT_KEYS
    assert report["deduplication"]["totals"] == {
        "rows_in": 5, "kept": 4, "removed": 1, "unkeyed": 0, "flagged": 2, "conflicts": 0,
    }
    assert report["cleaning"]["totals"]["rows_out"] == 5
    assert report["normalization"]["sheets"]["Sheet1"]["status"] == {"changed": 4, "failed": 0}
    assert Path(artifacts["validated"], "Sheet1.parquet").is_file()
    prepared = pl.read_parquet(Path(artifacts["prepared"], "Sheet1.parquet"))
    assert set(prepared.columns) == set(MAPPING.values())
    assert prepared.schema["order_date"] == pl.Date
    assert prepared["email"].to_list() == [
        "john.doe@example.com", "john.doe@example.com", "mary@example.com", "mary@example.com",
    ]


def test_transform_delegates_to_preparation(staging, tmp_path: Path) -> None:
    extraction = staging("delegate", DIRTY_CSV)

    via_transform = prepare_dataset_with_report(extraction, MAPPING)
    direct = prepare(extraction, MAPPING, storage_root=tmp_path)

    assert via_transform == direct


def test_per_sheet_mappings_produce_per_sheet_reports(tmp_path: Path) -> None:
    orders = tmp_path / "Orders.parquet"
    lines = tmp_path / "Lines.parquet"
    pl.DataFrame({"oid": ["O1", "O1"], "cid": ["C1", "C1"], "d": ["05/01/2024", "2024-01-05"]}).write_parquet(orders)
    pl.DataFrame({"order": ["O1", "O1"], "item": ["P1", "P2"]}).write_parquet(lines)
    extraction = ExtractionResult(
        import_id="multi",
        raw_path=str(tmp_path / "raw.xlsx"),
        sheets=[
            SheetExtraction(name="Orders", parquet_path=str(orders), rows=2, columns=["oid", "cid", "d"], inferred_types={}),
            SheetExtraction(name="Lines", parquet_path=str(lines), rows=2, columns=["order", "item"], inferred_types={}),
        ],
    )
    sheet_mappings = {
        "Orders": {"oid": "order_external_id", "cid": "customer_external_id", "d": "order_date"},
        "Lines": {"order": "order_external_id", "item": "product_external_id"},
    }

    _, report = prepare(extraction, {}, sheet_mappings, storage_root=tmp_path / "store")

    assert report["deduplication"]["sheets"]["Orders"]["removed"] == 1
    assert report["deduplication"]["sheets"]["Lines"]["removed"] == 0
    assert report["deduplication"]["sheets"]["Lines"]["key"] == ["order_external_id", "product_external_id"]
    assert report["normalization"]["sheets"]["Orders"]["date"] == {"changed": 1, "failed": 0}


def test_empty_sheet_is_prepared(staging, tmp_path: Path) -> None:
    extraction = staging("empty", "customer_id,order_id,order_date\n")

    artifacts, report = prepare(
        extraction,
        {"customer_id": "customer_external_id", "order_id": "order_external_id", "order_date": "order_date"},
        storage_root=tmp_path,
    )

    assert pl.read_parquet(Path(artifacts["prepared"], "Sheet1.parquet")).height == 0
    assert report["deduplication"]["totals"]["rows_in"] == 0


def test_validation_accepts_the_same_date_formats(staging) -> None:
    mapping = {"customer_id": "customer_external_id", "order_id": "order_external_id", "order_date": "order_date"}
    accepted = staging("dates_ok", "customer_id,order_id,order_date\nC1,O1,05/01/2024\nC2,O2,06-01-2024\nC3,O3,2024-01-07\n")
    rejected = staging("dates_bad", "customer_id,order_id,order_date\nC1,O1,31/02/2024\nC2,O2,01/13/2024\n")

    assert validate_extraction(accepted, mapping).valid is True
    issues = validate_extraction(rejected, mapping).issues
    assert [(issue.field, issue.severity, issue.count) for issue in issues] == [
        ("order.order_date", "BLOCKER", 2)
    ]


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


def test_pipeline_persists_normalized_data_and_reports(client: TestClient) -> None:
    credentials = {"email": "preparation@example.com", "password": "secure-password"}
    client.post("/api/v1/auth/register", json={**credentials, "name": "Preparation"})
    token = client.post("/api/v1/auth/login", json=credentials).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    workspace_id = client.get("/api/v1/workspaces", headers=headers).json()[0]["id"]
    params = {"workspace_id": workspace_id}
    import_id = client.post(
        "/api/v1/imports",
        params=params,
        headers=headers,
        files={"file": ("dirty.csv", DIRTY_CSV, "text/csv")},
    ).json()["id"]
    run = f"/api/v1/imports/{import_id}/run"

    assert client.post(run, params=params, headers=headers).status_code == 200
    assert client.put(
        f"/api/v1/imports/{import_id}/mapping", params=params, headers=headers, json={"mappings": MAPPING}
    ).status_code == 200
    result = client.post(run, params=params, headers=headers).json()

    assert result["state"] == "COMPLETED", result.get("error")
    assert set(REPORT_KEYS) <= set(result["reports"])
    assert result["reports"]["deduplication"]["totals"]["removed"] == 1
    assert result["reports"]["deduplication"]["totals"]["flagged"] == 2
    assert {
        key: result["reports"]["load"][key]
        for key in ("customers", "orders", "order_items", "products")
    } == {"customers": 3, "orders": 3, "order_items": 4, "products": 2}
    assert result["reports"]["load"]["mapping_fingerprint"]
    assert result["reports"]["load"]["attempt"] == result["reports"]["attempt"]

    with SessionLocal() as db:
        customers = {c.external_id: c for c in db.query(Customer).filter(Customer.workspace_id == workspace_id)}
        orders = {o.external_id: o for o in db.query(Order).filter(Order.workspace_id == workspace_id)}
        o1_item = (
            db.query(OrderItem)
            .filter(OrderItem.order_id == orders["O1"].id)
            .order_by(OrderItem.quantity.desc())
            .first()
        )
    assert customers["C1"].email == "john.doe@example.com"
    assert customers["C1"].name == "John Doe"
    assert {o.external_id: o.status for o in orders.values()} == {
        "O1": "COMPLETED", "O2": "CANCELLED", "O3": "SHIPPED",
    }
    assert orders["O2"].order_date == date(2024, 2, 7)
    # The duplicate (O1, SKU1) line was removed before load, so its quantity is not summed.
    assert o1_item.quantity == 2


def test_quality_is_also_computed_on_prepared_data(staging, tmp_path: Path) -> None:
    from app.modules.data_engineering.data_quality.service import compute, compute_prepared

    extraction = staging("quality_prepared", DIRTY_CSV)
    artifacts, _ = prepare(extraction, MAPPING, storage_root=tmp_path)

    raw = compute("quality_prepared", extraction, MAPPING)
    prepared = compute_prepared("quality_prepared", extraction, artifacts["prepared"])

    # The duplicate (O1, SKU1) line is in the raw data only.
    assert raw.uniqueness == 80.0
    assert prepared.uniqueness == 100.0
    assert prepared.validity == 100.0
    assert not [issue for issue in prepared.issues if issue.severity == "BLOCKER"]


def test_workbook_report_is_part_of_the_deduplication_report(tmp_path: Path) -> None:
    january = tmp_path / "January.parquet"
    february = tmp_path / "February.parquet"
    pl.DataFrame({"oid": ["O1", "O2"], "cid": ["C1", "C2"], "mail": ["a@x.co", "b@x.co"]}).write_parquet(january)
    pl.DataFrame({"oid": ["O1"], "cid": ["C9"], "mail": ["A@X.CO"]}).write_parquet(february)
    extraction = ExtractionResult(
        import_id="workbook",
        raw_path=str(tmp_path / "raw.xlsx"),
        sheets=[
            SheetExtraction(name="January", parquet_path=str(january), rows=2, columns=["oid", "cid", "mail"], inferred_types={}),
            SheetExtraction(name="February", parquet_path=str(february), rows=1, columns=["oid", "cid", "mail"], inferred_types={}),
        ],
    )
    mapping = {"oid": "order_external_id", "cid": "customer_external_id", "mail": "email"}

    _, report = prepare(extraction, mapping, storage_root=tmp_path / "store")

    workbook = report["deduplication"]["workbook"]
    assert workbook["cross_sheet_duplicates"] == 1
    assert workbook["cross_sheet_samples"][0]["sheets"] == ["January", "February"]
    assert workbook["flagged"] == 2
    assert workbook["flagged_groups"][0]["customer_external_ids"] == ["C1", "C9"]
    # Report only: each sheet keeps its rows.
    assert report["deduplication"]["totals"]["removed"] == 0


def test_transform_passes_workspace_settings(staging, tmp_path: Path) -> None:
    extraction = staging(
        "settings", "customer_id,order_id,order_date,phone\nC1,O1,2024-01-05,0612345678\n"
    )
    mapping = {
        "customer_id": "customer_external_id",
        "order_id": "order_external_id",
        "order_date": "order_date",
        "phone": "phone",
    }

    default_artifacts, _ = prepare_dataset_with_report(extraction, mapping)
    default_phone = pl.read_parquet(Path(default_artifacts["prepared"], "Sheet1.parquet"))["phone"].to_list()
    artifacts, report = prepare_dataset_with_report(
        extraction, mapping, preparation_settings={"phone_country_code": "212"}
    )

    assert default_phone == ["0612345678"]
    assert pl.read_parquet(Path(artifacts["prepared"], "Sheet1.parquet"))["phone"].to_list() == ["+212612345678"]
    assert report["normalization"]["totals"]["phone"] == {"changed": 1, "failed": 0}
