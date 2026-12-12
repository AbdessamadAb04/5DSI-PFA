from datetime import datetime
from pathlib import Path

import openpyxl
import pandas as pd
import pytest

from app.etl.extract import UNSUPPORTED_FORMAT_MESSAGE, extract_to_staging, read_source
from app.modules.data_ingestion.data_profiling.column_profiling.profiling import profile_frame, read_tabular
from app.modules.data_ingestion.data_import.service import create_import


CSV_CONTENT = """customer_id,customer_name,email,order_date,total_amount,quantity
C1,Alice Smith,alice@example.com,2024-01-05,120.5,2
C2,Bob Jones,,2024-02-07,80.25,1
C3,Carol Lee,carol@example.com,2024-03-09,45.75,3
"""


@pytest.fixture
def csv_path(tmp_path: Path) -> Path:
    path = tmp_path / "customers.csv"
    path.write_text(CSV_CONTENT, encoding="utf-8")
    return path


@pytest.fixture
def xlsx_path(tmp_path: Path) -> Path:
    path = tmp_path / "customers.xlsx"
    workbook = openpyxl.Workbook()
    first = workbook.active
    first.title = "January"
    first.append(["customer_id", "order_date", "total_amount"])
    first.append(["C1", datetime(2024, 1, 5), 120.5])
    second = workbook.create_sheet("February")
    second.append(["customer_id", "order_date", "total_amount"])
    second.append(["C2", datetime(2024, 2, 7), 80.25])
    workbook.save(path)
    return path


def types_by_column(path: Path) -> dict[str, str]:
    frame, _ = read_tabular(str(path))
    return {item["original_name"]: item["inferred_type"] for item in profile_frame(frame)}


def test_csv_extraction_matches_pandas(csv_path: Path) -> None:
    legacy = pd.read_csv(csv_path)
    frame, sheets = read_tabular(str(csv_path))

    assert sheets == ["Sheet1"]
    assert list(frame.columns) == list(legacy.columns)
    assert len(frame) == len(legacy)
    assert frame["total_amount"].dtype.kind == "f"
    assert types_by_column(csv_path) == {
        "customer_id": "string",
        "customer_name": "string",
        "email": "string",
        "order_date": "string",
        "total_amount": "number",
        "quantity": "number",
    }


def test_xlsx_multi_sheet_extraction_matches_pandas(xlsx_path: Path) -> None:
    legacy = pd.read_excel(xlsx_path, sheet_name=None)
    legacy_combined = pd.concat(legacy.values(), ignore_index=True, sort=False)
    frame, sheets = read_tabular(str(xlsx_path))

    assert sheets == ["January", "February"]
    assert list(frame.columns) == list(legacy_combined.columns)
    assert len(frame) == len(legacy_combined)
    assert types_by_column(xlsx_path)["order_date"] == "date"


def test_staging_writes_one_parquet_per_sheet(tmp_path: Path, monkeypatch, xlsx_path: Path) -> None:
    monkeypatch.setattr("app.etl.extract.get_settings", lambda: type("Settings", (), {"storage_root": str(tmp_path)}))
    original_bytes = xlsx_path.read_bytes()

    result = extract_to_staging("import-1", xlsx_path)

    assert [sheet.name for sheet in result.sheets] == ["January", "February"]
    assert all(Path(sheet.parquet_path).is_file() for sheet in result.sheets)
    assert [sheet.rows for sheet in result.sheets] == [1, 1]
    assert xlsx_path.read_bytes() == original_bytes


def test_staging_artifacts_are_namespaced_by_workspace(
    tmp_path: Path,
    monkeypatch,
    xlsx_path: Path,
) -> None:
    monkeypatch.setattr(
        "app.etl.extract.get_settings",
        lambda: type("Settings", (), {"storage_root": str(tmp_path)}),
    )

    result = extract_to_staging("import-1", xlsx_path, "workspace-1")

    assert result.workspace_id == "workspace-1"
    assert all(
        Path(sheet.parquet_path).parent == tmp_path / "staging" / "workspace-1" / "import-1"
        for sheet in result.sheets
    )


def test_legacy_xls_is_rejected(tmp_path: Path) -> None:
    legacy_path = tmp_path / "customers.xls"
    legacy_path.write_bytes(b"legacy")

    with pytest.raises(ValueError, match=r"\.xls is not supported"):
        read_source(legacy_path)
    with pytest.raises(ValueError, match=r"\.xls is not supported"):
        extract_to_staging("import-1", legacy_path)

    class Upload:
        filename = "customers.xls"
        file = None
        content_type = "application/vnd.ms-excel"

    with pytest.raises(ValueError, match=UNSUPPORTED_FORMAT_MESSAGE):
        create_import(object(), "workspace-1", Upload())


PHONE_CSV = """customer_id,phone,total_amount,quantity
C1,0612345678,120.5,2
C2,0798765432,80.25,1
C3,,45.75,3
"""


def _profile_types(import_id: str, path: Path, tmp_path: Path, monkeypatch) -> dict[str, str]:
    from app.etl.transform import profile_extraction

    monkeypatch.setattr("app.etl.extract.get_settings", lambda: type("Settings", (), {"storage_root": str(tmp_path)}))
    extraction = extract_to_staging(import_id, path)
    assert extraction.sheets[0].inferred_types == {
        column.original_name: column.inferred_type
        for column in profile_extraction(import_id, extraction).columns
    }
    return extraction.sheets[0].inferred_types


def test_csv_phone_column_keeps_leading_zeros(tmp_path: Path, monkeypatch) -> None:
    path = tmp_path / "phones.csv"
    path.write_text(PHONE_CSV, encoding="utf-8")

    frame = read_source(path)["Sheet1"]

    assert frame["phone"].to_list() == ["0612345678", "0798765432", None]
    # Only the zero-padded column changes type; every other column keeps its inferred type.
    assert _profile_types("phones-csv", path, tmp_path, monkeypatch) == {
        "customer_id": "string",
        "phone": "string",
        "total_amount": "number",
        "quantity": "number",
    }


def test_csv_integer_columns_without_leading_zeros_stay_numeric(tmp_path: Path) -> None:
    path = tmp_path / "numbers.csv"
    path.write_text("order_id,quantity,zip\n10,0,75001\n20,5,1000\n", encoding="utf-8")

    frame = read_source(path)["Sheet1"]

    assert frame["order_id"].to_list() == [10, 20]
    assert frame["quantity"].to_list() == [0, 5]
    assert frame["zip"].to_list() == [75001, 1000]


def test_xlsx_phone_text_cells_keep_leading_zeros(tmp_path: Path, monkeypatch) -> None:
    path = tmp_path / "phones.xlsx"
    workbook = openpyxl.Workbook()
    sheet = workbook.active
    sheet.title = "Customers"
    sheet.append(["customer_id", "phone", "total_amount", "quantity"])
    sheet.append(["C1", "0612345678", 120.5, 2])
    sheet.append(["C2", "0798765432", 80.25, 1])
    workbook.save(path)

    frame = read_source(path)["Customers"]

    assert frame["phone"].to_list() == ["0612345678", "0798765432"]
    assert _profile_types("phones-xlsx", path, tmp_path, monkeypatch) == {
        "customer_id": "string",
        "phone": "string",
        "total_amount": "number",
        "quantity": "number",
    }
