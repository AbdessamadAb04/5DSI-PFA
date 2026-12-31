"""Data Engineering quality boundary: aggregate scores plus v0 row-level integrity."""

from pathlib import Path

import polars as pl

from app.etl.canonical import compile_projection, projection_from_prepared
from app.etl.canonical_schema import LEGACY_SCHEMA_VERSION, PREPARED_COLUMNS
from app.etl.dataset import canonical_dataset_connection
from app.etl.integrity_rules import RULE_SET_VERSION, assess_rows
from app.etl.schemas import ExtractionResult, QualityResult, SheetExtraction
from app.etl.transform import QUALITY_FORMULA, compute_quality, compute_quality_for_projection

FORMULA = QUALITY_FORMULA


def _enrich(
    result: QualityResult,
    extraction: ExtractionResult,
    projection,
    *,
    scope: str,
    storage_root: str | Path | None,
    workspace_id: str | None,
    attempt: int,
    dataset_version: str | None,
    mapping_fingerprint: str | None,
) -> QualityResult:
    connection = canonical_dataset_connection(extraction, projection, with_sheet_marker=True)
    try:
        classification, issues, gate, rejection_artifact = assess_rows(
            connection,
            projection,
            storage_root=storage_root,
            workspace_id=workspace_id or extraction.workspace_id,
            import_id=extraction.import_id,
            attempt=attempt,
        )
    finally:
        connection.close()
    result.scope = scope
    result.rule_set_version = RULE_SET_VERSION
    result.attempt = attempt
    result.dataset_version = dataset_version
    result.mapping_fingerprint = mapping_fingerprint
    result.classification = classification
    result.gate = gate
    result.rejection_artifact = rejection_artifact
    result.issues.extend(issues)
    return result


def compute(
    import_id: str,
    extraction: ExtractionResult,
    mapping: dict[str, str],
    sheet_mappings: dict[str, dict[str, str]] | None = None,
    schema_version: int = LEGACY_SCHEMA_VERSION,
    *,
    storage_root: str | Path | None = None,
    workspace_id: str | None = None,
    attempt: int = 0,
    dataset_version: str | None = None,
    mapping_fingerprint: str | None = None,
) -> QualityResult:
    """Quality scores and row-level integrity over the mapped dataset."""
    result = compute_quality(import_id, extraction, mapping, sheet_mappings, schema_version)
    projection = compile_projection(mapping, sheet_mappings, schema_version)
    return _enrich(
        result,
        extraction,
        projection,
        scope="staged_mapped",
        storage_root=storage_root,
        workspace_id=workspace_id,
        attempt=attempt,
        dataset_version=dataset_version,
        mapping_fingerprint=mapping_fingerprint,
    )


def compute_prepared(
    import_id: str,
    extraction: ExtractionResult,
    prepared_root: str,
    *,
    storage_root: str | Path | None = None,
    workspace_id: str | None = None,
    attempt: int = 0,
    dataset_version: str | None = None,
    mapping_fingerprint: str | None = None,
) -> QualityResult:
    """Same scores, computed on the prepared dataset (after cleaning/normalization/dedup).

    Prepared files already use prepared column names, so each sheet is mapped to itself.
    Unmapped source columns that were carried through are ignored.
    """
    sheets: list[SheetExtraction] = []
    sheet_mappings: dict[str, dict[str, str]] = {}
    for sheet in extraction.sheets:
        path = Path(prepared_root) / Path(sheet.parquet_path).name
        columns = list(pl.read_parquet_schema(path))
        sheets.append(
            SheetExtraction(
                name=sheet.name,
                parquet_path=str(path),
                rows=0,
                columns=columns,
                inferred_types={},
            )
        )
        sheet_mappings[sheet.name] = {
            column: column for column in columns if column in PREPARED_COLUMNS
        }
    prepared = ExtractionResult(
        import_id=import_id,
        raw_path=extraction.raw_path,
        sheets=sheets,
        workspace_id=extraction.workspace_id,
    )
    projection = projection_from_prepared({}, sheet_mappings)
    result = compute_quality_for_projection(import_id, prepared, projection)
    return _enrich(
        result,
        prepared,
        projection,
        scope="prepared",
        storage_root=storage_root,
        workspace_id=workspace_id,
        attempt=attempt,
        dataset_version=dataset_version,
        mapping_fingerprint=mapping_fingerprint,
    )
