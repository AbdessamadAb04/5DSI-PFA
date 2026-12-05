from pathlib import Path

import polars as pl

from app.etl.canonical import ALLOWED_TARGETS
from app.etl.schemas import ExtractionResult, QualityResult, SheetExtraction
from app.etl.transform import QUALITY_FORMULA, compute_quality

FORMULA = QUALITY_FORMULA


def compute(
    import_id: str,
    extraction: ExtractionResult,
    mapping: dict[str, str],
    sheet_mappings: dict[str, dict[str, str]] | None = None,
) -> QualityResult:
    """Quality scores over the mapped dataset; uniqueness is measured on the business key."""
    return compute_quality(import_id, extraction, mapping, sheet_mappings)


def compute_prepared(import_id: str, extraction: ExtractionResult, prepared_root: str) -> QualityResult:
    """Same scores, computed on the prepared dataset (after cleaning, normalization, deduplication).

    Prepared files already use canonical column names, so each sheet is mapped to itself.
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
        sheet_mappings[sheet.name] = {column: column for column in columns if column in ALLOWED_TARGETS}
    prepared = ExtractionResult(import_id=import_id, raw_path=extraction.raw_path, sheets=sheets)
    return compute_quality(import_id, prepared, {}, sheet_mappings)
