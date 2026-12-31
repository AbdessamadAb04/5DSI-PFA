"""Row-level integrity rules for the Data Quality Assessment step (v0)."""

from pathlib import Path
from types import SimpleNamespace

import polars as pl
import pytest

from app.etl.canonical import compile_projection
from app.etl.canonical_schema import LEGACY_SCHEMA_VERSION
from app.etl.dataset import canonical_dataset_connection
from app.etl.extract import extract_to_staging
from app.etl.integrity_rules import (
    DUPLICATE_ROW,
    IDENTIFIER_DUPLICATE,
    INVALID_REQUIRED,
    ORPHAN_CUSTOMER,
    ORPHAN_ORDER,
    ORPHAN_PRODUCT,
    REQUIRED_MISSING,
    assess_rows,
)
from app.modules.data_engineering.data_quality import service as quality_service

PARTIAL_CSV = """customer_id,order_id,order_date,total_amount
C1,O1,2024-01-05,100.50
C2,O2,not-a-date,80.25
"""

ALL_REJECTED_CSV = """customer_id,order_id,order_date,total_amount
,O1,2024-01-05,100.50
C2,,2024-02-06,80.25
"""

DUPLICATE_CSV = """customer_id,order_id,order_date,total_amount
C1,O1,2024-01-05,100.50
C1,O1,2024-01-05,100.50
"""

ORPHAN_CSV = """customer_id,order_id,order_date,total_amount
C1,O1,2024-01-05,10.00
,OX,2024-01-06,20.00
"""

ITEM_CSV = """customer_id,order_id,sku,quantity
C1,O1,SKU1,2
C2,,SKU2,1
,O4,SKU3,1
"""

ORDER_MAPPING = {
    "customer_id": "customer_external_id",
    "order_id": "order_external_id",
    "order_date": "order_date",
    "total_amount": "total_amount",
}

ITEM_MAPPING = {
    "customer_id": "customer_external_id",
    "order_id": "order_external_id",
    "sku": "product_external_id",
    "quantity": "quantity",
}


@pytest.fixture
def staging(tmp_path: Path, monkeypatch):
    settings = SimpleNamespace(storage_root=str(tmp_path))
    monkeypatch.setattr("app.etl.extract.get_settings", lambda: settings)

    def build(import_id: str, content: str):
        path = tmp_path / f"{import_id}.csv"
        path.write_text(content, encoding="utf-8")
        return extract_to_staging(import_id, path)

    return build


def _assess(extraction, mapping: dict, tmp_path: Path):
    projection = compile_projection(mapping, None, LEGACY_SCHEMA_VERSION)
    connection = canonical_dataset_connection(extraction, projection, with_sheet_marker=True)
    try:
        return assess_rows(
            connection,
            projection,
            storage_root=tmp_path / "storage",
            workspace_id="ws-test",
            import_id=extraction.import_id,
            attempt=3,
        )
    finally:
        connection.close()


def _codes(issues) -> set[str]:
    return {issue.code for issue in issues}


def test_partial_acceptance_classifies_rows_and_writes_rejections(staging, tmp_path: Path) -> None:
    extraction = staging("partial", PARTIAL_CSV)
    classification, issues, gate, artifact = _assess(extraction, ORDER_MAPPING, tmp_path)

    assert classification.total_rows == 2
    assert classification.valid == 1
    assert classification.rejected == 1
    assert classification.warning == 0
    assert gate.can_proceed is True
    assert INVALID_REQUIRED in _codes(issues)

    invalid = next(issue for issue in issues if issue.code == INVALID_REQUIRED)
    assert invalid.severity == "BLOCKER"
    assert invalid.entity == "dataset"
    assert invalid.field
    assert invalid.row_refs and invalid.row_refs[0].row_number == 2
    assert invalid.suggested_correction

    assert artifact is not None
    rejected = pl.read_parquet(artifact)
    assert rejected.height == 1
    assert rejected["__dq_key"].to_list() == ["O2|C2"]


def test_all_rejected_blocks_the_gate(staging, tmp_path: Path) -> None:
    extraction = staging("all-rejected", ALL_REJECTED_CSV)
    classification, issues, gate, artifact = _assess(extraction, ORDER_MAPPING, tmp_path)

    assert classification.rejected == 2
    assert classification.valid == 0
    assert gate.can_proceed is False
    assert set(gate.blocking_codes) & {REQUIRED_MISSING, "IDENTIFIER_MISSING"}
    assert artifact is not None


def test_duplicate_source_rows_are_not_blocking(staging, tmp_path: Path) -> None:
    extraction = staging("duplicates", DUPLICATE_CSV)
    classification, issues, gate, artifact = _assess(extraction, ORDER_MAPPING, tmp_path)

    assert classification.duplicate_already_processed == 2
    assert classification.rejected == 0
    assert gate.can_proceed is True
    assert {DUPLICATE_ROW, IDENTIFIER_DUPLICATE} <= _codes(issues)
    assert all(issue.severity != "BLOCKER" for issue in issues)
    assert artifact is None


def test_orphan_customer_reference_is_blocking(staging, tmp_path: Path) -> None:
    extraction = staging("orphans", ORPHAN_CSV)
    classification, issues, gate, _ = _assess(extraction, ORDER_MAPPING, tmp_path)

    assert classification.rejected == 1
    assert classification.valid == 1
    assert ORPHAN_CUSTOMER in _codes(issues)
    assert gate.can_proceed is True


def test_item_rows_without_order_or_product_are_rejected(staging, tmp_path: Path) -> None:
    extraction = staging("items", ITEM_CSV)
    classification, issues, gate, _ = _assess(extraction, ITEM_MAPPING, tmp_path)

    assert classification.rejected == 2
    assert classification.valid == 1
    assert ORPHAN_ORDER in _codes(issues)
    assert ORPHAN_PRODUCT in _codes(issues)
    assert gate.can_proceed is True


def test_clean_dataset_passes_without_artifact(staging, tmp_path: Path) -> None:
    extraction = staging("clean", "customer_id,order_id,order_date,total_amount\nC1,O1,2024-01-05,10.00\n")
    classification, issues, gate, artifact = _assess(extraction, ORDER_MAPPING, tmp_path)

    assert classification.valid == 1
    assert classification.rejected == 0
    assert issues == []
    assert gate.can_proceed is True
    assert artifact is None


def test_service_compute_returns_enriched_contract(staging, tmp_path: Path) -> None:
    extraction = staging("service", PARTIAL_CSV)
    result = quality_service.compute(
        "service",
        extraction,
        ORDER_MAPPING,
        storage_root=str(tmp_path / "storage"),
        workspace_id="ws-test",
        attempt=1,
        dataset_version="sig-1",
        mapping_fingerprint="fp-1",
    )

    assert result.scope == "staged_mapped"
    assert result.rule_set_version
    assert result.attempt == 1
    assert result.dataset_version == "sig-1"
    assert result.mapping_fingerprint == "fp-1"
    assert result.classification is not None
    assert result.classification.rejected == 1
    assert result.gate is not None and result.gate.can_proceed is True
    assert result.rejection_artifact
    integrity = [issue for issue in result.issues if issue.code]
    assert integrity and all(issue.row_refs for issue in integrity)
