from pathlib import Path

import polars as pl

from app.etl.canonical import projection_from_prepared
from app.etl.canonical_schema import LEGACY_SCHEMA_VERSION, PREPARED_COLUMNS
from app.etl.schemas import ExtractionResult, QualityResult, SheetExtraction
from app.etl.transform import QUALITY_FORMULA, compute_quality, compute_quality_for_projection

FORMULA = QUALITY_FORMULA


def compute(
    import_id: str,
    extraction: ExtractionResult,
    mapping: dict[str, str],
    sheet_mappings: dict[str, dict[str, str]] | None = None,
    schema_version: int = LEGACY_SCHEMA_VERSION,
) -> QualityResult:
    """Quality scores over the mapped dataset; uniqueness is measured on the business key."""
    return compute_quality(import_id, extraction, mapping, sheet_mappings, schema_version)


def compute_prepared(import_id: str, extraction: ExtractionResult, prepared_root: str) -> QualityResult:
    """Same scores, computed on the prepared dataset (after cleaning, normalization, deduplication).

    Prepared files already use prepared column names, so each sheet is mapped to itself.
    Unmapped source columns that were carried through are ignored.
    """
    sheets: list[SheetExtraction] = []
    sheet_mappings: dict[str, dict[str, str]] = {}
    for sheet in extraction.sheets:
        path = Path(prepared_root) / Path(sheet.parquet_path).name
        columns = list(pl.read_parquet_schema(path))
        sheets.append(
            SheetExtraction(name=sheet.name, parquet_path=str(path), rows=0, columns=columns, inferred_types={})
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
    return compute_quality_for_projection(
        import_id, prepared, projection_from_prepared({}, sheet_mappings)
    )
