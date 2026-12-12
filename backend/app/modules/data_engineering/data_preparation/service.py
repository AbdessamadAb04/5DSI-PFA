"""Preparation: clean -> normalize -> deduplicate every staged sheet.

The only part of data_engineering that touches files: it reads staging parquet and writes
the ``validated`` copy and the ``prepared`` load input. Each step stays a pure polars
function returning (frame, report). No DB access.

Date parsing is owned by normalization (several accepted formats), so cleaning is run with
no date targets; cleaning still trims, blanks to null and converts numeric targets.
"""

from pathlib import Path
from typing import Any

import polars as pl

from app.core.config import get_settings
from app.etl.canonical import LINE_KEY_CANDIDATES, ORDER_KEY, effective_mapping
from app.etl.canonical_schema import PREPARED_NUMERIC_COLUMNS
from app.etl.schemas import ExtractionResult
from app.modules.data_engineering.data_cleaning.service import (
    SheetCleaningReport,
    clean_sheet,
    summarize as summarize_cleaning,
)
from app.modules.data_engineering.data_deduplication.service import (
    DeduplicationReport,
    check_workbook,
    deduplicate,
    summarize as summarize_deduplication,
)
from app.modules.data_engineering.data_normalization.service import (
    DEFAULT_CONFIG,
    NormalizationConfig,
    NormalizationReport,
    normalize_frame,
    summarize as summarize_normalization,
)

REPORT_KEYS = ("cleaning", "normalization", "deduplication")
# Columns kept per sheet for the workbook-level checks (keys and customer identity only).
WORKBOOK_CHECK_COLUMNS = {ORDER_KEY, *LINE_KEY_CANDIDATES, "email", "customer_external_id"}


def prepare_frame(
    frame: pl.DataFrame,
    mapping: dict[str, str],
    config: NormalizationConfig = DEFAULT_CONFIG,
) -> tuple[pl.DataFrame, SheetCleaningReport, NormalizationReport, DeduplicationReport]:
    """Run the three steps on one sheet (source column names kept)."""
    cleaned, cleaning = clean_sheet(
        frame, mapping, date_targets=(), numeric_targets=PREPARED_NUMERIC_COLUMNS
    )
    normalized, normalization = normalize_frame(cleaned, mapping, config)
    deduplicated, deduplication = deduplicate(normalized, mapping)
    return deduplicated, cleaning, normalization, deduplication


def prepare(
    extraction: ExtractionResult,
    mapping: dict[str, str],
    sheet_mappings: dict[str, dict[str, str]] | None = None,
    *,
    storage_root: str | Path | None = None,
    config: NormalizationConfig = DEFAULT_CONFIG,
) -> tuple[dict[str, str], dict[str, Any]]:
    """Write validated + prepared parquet per sheet.

    Returns (artifacts, report) with report = {"cleaning", "normalization", "deduplication"},
    each holding {"sheets": {sheet: counters}, "totals": counters}. The deduplication report
    also holds "workbook": cross-sheet duplicate keys and customers sharing an email across
    sheets (reported only; nothing is removed or merged).
    """
    root = Path(storage_root if storage_root is not None else get_settings().storage_root)
    workspace_path = [extraction.workspace_id] if extraction.workspace_id else []
    validated_root = root.joinpath("validated", *workspace_path, extraction.import_id)
    prepared_root = root.joinpath("prepared", *workspace_path, extraction.import_id)
    validated_root.mkdir(parents=True, exist_ok=True)
    prepared_root.mkdir(parents=True, exist_ok=True)

    cleaning: dict[str, SheetCleaningReport] = {}
    normalization: dict[str, NormalizationReport] = {}
    deduplication: dict[str, DeduplicationReport] = {}
    workbook_columns: dict[str, pl.DataFrame] = {}
    for sheet in extraction.sheets:
        filename = Path(sheet.parquet_path).name
        frame = pl.read_parquet(sheet.parquet_path)
        frame.write_parquet(validated_root / filename)
        effective = effective_mapping(sheet.name, mapping, sheet_mappings)
        prepared, cleaning[sheet.name], normalization[sheet.name], deduplication[sheet.name] = (
            prepare_frame(frame, effective, config)
        )
        rename = {source: target for source, target in effective.items() if source in prepared.columns}
        prepared = prepared.rename(rename) if rename else prepared
        prepared.write_parquet(prepared_root / filename)
        workbook_columns[sheet.name] = prepared.select(
            [column for column in prepared.columns if column in WORKBOOK_CHECK_COLUMNS]
        )

    artifacts = {"validated": str(validated_root), "prepared": str(prepared_root)}
    deduplication_report = summarize_deduplication(deduplication)
    deduplication_report["workbook"] = check_workbook(workbook_columns).to_dict()
    return artifacts, {
        "cleaning": summarize_cleaning(cleaning),
        "normalization": summarize_normalization(normalization),
        "deduplication": deduplication_report,
    }
