from pathlib import Path

import pytest

from app.etl.extract import extract_to_staging
from app.etl.transform import (
    compute_quality,
    detect_dataset_structure,
    prepare_dataset,
    profile_extraction,
    suggest_mapping_with_confidence,
    validate_extraction,
    validate_mapping,
)

CLEAN_CSV = """customer_id,order_id,order_date,total_amount,quantity
C1,O1,2024-01-05,100.50,2
C2,O2,2024-02-06,80.25,1
"""

DIRTY_CSV = """customer_id,order_id,order_date,total_amount,quantity
C1,O1,2024-01-05,100.50,2
C2,O2,not-a-date,abc,1
,O3,2024-02-01,50,1
"""

CLEAN_MAPPING = {
    "customer_id": "customer_external_id",
    "order_id": "order_external_id",
    "order_date": "order_date",
    "total_amount": "total_amount",
    "quantity": "quantity",
}


@pytest.fixture
def staging(tmp_path: Path, monkeypatch):
    monkeypatch.setattr("app.etl.extract.get_settings", lambda: type("Settings", (), {"storage_root": str(tmp_path)}))
    monkeypatch.setattr("app.etl.transform.get_settings", lambda: type("Settings", (), {"storage_root": str(tmp_path)}))

    def build(import_id: str, content: str):
        path = tmp_path / f"{import_id}.csv"
        path.write_text(content, encoding="utf-8")
        return extract_to_staging(import_id, path)

    return build


def test_profile_uses_duckdb_over_staging_parquet(staging) -> None:
    extraction = staging("profile", CLEAN_CSV)
    profile = profile_extraction("profile", extraction)

    assert profile.rows == 2
    assert [column.original_name for column in profile.columns] == [
        "customer_id", "order_id", "order_date", "total_amount", "quantity"
    ]
    assert profile.columns[0].suggested_field == "customer_external_id"
    assert profile.columns[3].inferred_type == "number"
    assert profile.dataset_structure.grain == "order"


def test_structure_detection_ports_existing_rules() -> None:
    result = detect_dataset_structure(
        ["order_id", "product_id", "quantity"], 2
    )
    assert result.grain == "order_item"
    assert result.confidence == "HIGH"
    assert result.potential_duplicate_rows == 2


def test_quality_score_is_reproducible_and_issues_are_named(staging) -> None:
    extraction = staging("quality", CLEAN_CSV)
    result = compute_quality("quality", extraction, CLEAN_MAPPING)

    assert (result.completeness, result.uniqueness, result.validity, result.consistency) == (100.0, 100.0, 100.0, 100.0)
    assert result.score == 100.0
    assert result.issues == []


def test_validation_reports_concrete_blockers(staging) -> None:
    extraction = staging("validate", DIRTY_CSV)
    result = validate_extraction(extraction, CLEAN_MAPPING)

    assert result.valid is False
    fields = {(issue.field, issue.severity) for issue in result.issues}
    # Validation reports scoped target ids, not the legacy flat column names.
    assert ("order.order_date", "BLOCKER") in fields
    assert ("order.total_amount", "BLOCKER") in fields
    assert ("customer.external_id", "BLOCKER") in fields
    assert all(issue.count > 0 and issue.suggested_correction for issue in result.issues)


def test_validation_accepts_clean_data(staging) -> None:
    extraction = staging("valid", CLEAN_CSV)
    result = validate_extraction(extraction, CLEAN_MAPPING)
    assert result.valid is True
    assert result.issues == []


def test_invalid_mapping_is_rejected(staging) -> None:
    extraction = staging("mapping", CLEAN_CSV)
    columns = {column for sheet in extraction.sheets for column in sheet.columns}

    with pytest.raises(ValueError, match="unknown canonical field"):
        validate_mapping({"customer_id": "not_a_field"}, columns)
    with pytest.raises(ValueError, match="does not exist"):
        validate_mapping({"missing_column": "name"}, columns)


def test_exact_suggestion_scores_higher_than_alias() -> None:
    exact = suggest_mapping_with_confidence("total_amount", "number")
    alias = suggest_mapping_with_confidence("amount", "string")

    assert exact["total_amount"] >= 0.95
    assert alias["total_amount"] == 0.75
    assert exact["total_amount"] > alias["total_amount"]


def test_prepare_dataset_writes_validated_and_prepared_parquet(staging, tmp_path: Path) -> None:
    extraction = staging("prepare", CLEAN_CSV)
    result = prepare_dataset(extraction, CLEAN_MAPPING)

    assert Path(result["validated"], "Sheet1.parquet").is_file()
    assert Path(result["prepared"], "Sheet1.parquet").is_file()
