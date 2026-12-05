"""Polars-only cleaning of one staged sheet, with a per-sheet report.

This module deliberately imports nothing from ``app.etl`` so that
``app.etl.transform`` can depend on it without creating an import cycle.
The caller passes the canonical date and numeric targets.
"""

from collections.abc import Collection
from dataclasses import asdict, dataclass
from typing import Any

import polars as pl

DATE_FORMAT = "%Y-%m-%d"


@dataclass(frozen=True)
class SheetCleaningReport:
    rows_in: int
    rows_out: int
    duplicates_removed: int
    trimmed: int
    blank_to_null: int
    invalid_to_null: int

    def to_dict(self) -> dict[str, int]:
        return asdict(self)


REPORT_FIELDS = tuple(SheetCleaningReport.__dataclass_fields__)


def clean_sheet(
    frame: pl.DataFrame,
    mapping: dict[str, str],
    *,
    date_targets: Collection[str],
    numeric_targets: Collection[str],
) -> tuple[pl.DataFrame, SheetCleaningReport]:
    """Trim strings, turn blanks and unparseable typed values into nulls, drop exact duplicates.

    ``mapping`` is source column -> canonical target. Only String columns are touched;
    columns already typed by extraction (numbers, dates) pass through unchanged.

    Counters (cells unless stated otherwise):
    - trimmed: non-blank values whose surrounding whitespace was removed
    - blank_to_null: values that were empty or whitespace-only
    - invalid_to_null: non-blank values of a date/numeric target that failed conversion
    - duplicates_removed: rows dropped as exact duplicates after cleaning
    """
    rows_in = frame.height
    replacements: list[pl.Expr] = []
    counters: list[pl.Expr] = []

    for index, column in enumerate(frame.columns):
        if frame.schema[column] != pl.String:
            continue
        target = mapping.get(column)
        raw = pl.col(column)
        stripped = raw.str.strip_chars()
        normalized = pl.when(stripped == "").then(None).otherwise(stripped)

        if target in date_targets:
            converted = normalized.str.strptime(pl.Date, format=DATE_FORMAT, strict=False)
        elif target in numeric_targets:
            converted = normalized.cast(pl.Float64, strict=False)
        else:
            converted = None

        counters.append(
            ((stripped != raw) & (stripped != "")).sum().alias(f"trimmed:{index}")
        )
        counters.append((stripped == "").sum().alias(f"blank_to_null:{index}"))
        if converted is not None:
            counters.append(
                (normalized.is_not_null() & converted.is_null()).sum().alias(f"invalid_to_null:{index}")
            )
        replacements.append((converted if converted is not None else normalized).alias(column))

    totals = {"trimmed": 0, "blank_to_null": 0, "invalid_to_null": 0}
    if counters:
        for name, value in frame.select(counters).row(0, named=True).items():
            totals[name.split(":", 1)[0]] += int(value or 0)

    cleaned = frame.with_columns(replacements) if replacements else frame
    deduplicated = cleaned.unique(keep="first", maintain_order=True)
    report = SheetCleaningReport(
        rows_in=rows_in,
        rows_out=deduplicated.height,
        duplicates_removed=cleaned.height - deduplicated.height,
        **totals,
    )
    return deduplicated, report


def summarize(sheet_reports: dict[str, SheetCleaningReport]) -> dict[str, Any]:
    """Shape stored in ``execution.reports["cleaning"]``: per-sheet counters plus totals."""
    return {
        "sheets": {name: report.to_dict() for name, report in sheet_reports.items()},
        "totals": {
            field: sum(getattr(report, field) for report in sheet_reports.values())
            for field in REPORT_FIELDS
        },
    }
