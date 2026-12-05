"""Polars-only key-based deduplication of one sheet, plus duplicate-customer flagging.

Pure function: no I/O, no DB. ``mapping`` is source column -> canonical target.

- Rows sharing the business key (``app.etl.canonical.business_key``: order id, plus
  product id or sku when mapped) collapse to one: the row with the most non-null cells,
  first occurrence on ties. Original row order is kept.
- Rows with a null key part are kept untouched and counted as ``unkeyed``.
- When a removed row disagrees with the kept row on quantity, unit_price or total_amount,
  the key group is counted in ``conflicts`` (up to 20 samples listed). The kept row is
  still chosen the same way: the report only makes the loss visible.
- Customers sharing one email under different customer_external_id values are only
  flagged, never merged (BUSINESS_LOGIC: no automatic customer merging).
"""

from dataclasses import asdict, dataclass, field
from typing import Any

import polars as pl

from app.etl.canonical import business_key, source_for

MAX_FLAGGED_GROUPS = 20
MAX_CONFLICT_SAMPLES = 20
# Values that matter for amounts: a removed row disagreeing on one of them is a conflict.
CONFLICT_TARGETS = ("quantity", "unit_price", "total_amount")
_ROW = "__nextlytics_row"
_FILLED = "__nextlytics_filled"
_KEPT = "__kept"
_DIFFERS = "__differs"


@dataclass(frozen=True)
class DuplicateCustomerGroup:
    email: str
    customer_external_ids: list[str]


@dataclass(frozen=True)
class ConflictGroup:
    """One business key whose removed rows disagree with the kept row."""

    key: list[str]
    fields: list[str]
    kept: dict[str, Any]
    removed: list[dict[str, Any]]


@dataclass(frozen=True)
class DeduplicationReport:
    key: list[str]
    rows_in: int
    kept: int
    removed: int
    unkeyed: int
    flagged: int
    flagged_groups: list[DuplicateCustomerGroup] = field(default_factory=list)
    conflicts: int = 0
    conflict_samples: list[ConflictGroup] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


def _json_value(value: Any) -> Any:
    return value if value is None or isinstance(value, (bool, int, float, str)) else str(value)


def _deduplicate_by_key(
    frame: pl.DataFrame, key_columns: list[str]
) -> tuple[pl.DataFrame, int, pl.DataFrame, pl.DataFrame]:
    """Return (result, unkeyed_count, kept_keyed_rows, removed_rows); the last two carry _ROW."""
    empty = pl.DataFrame()
    if not key_columns or frame.height == 0:
        return frame, 0, empty, empty
    indexed = frame.with_row_index(_ROW).with_columns(
        pl.sum_horizontal([pl.col(column).is_not_null() for column in frame.columns]).alias(_FILLED)
    )
    has_key = pl.all_horizontal([pl.col(column).is_not_null() for column in key_columns])
    keyed = indexed.filter(has_key)
    unkeyed = indexed.filter(~has_key)
    best = keyed.sort([_FILLED, _ROW], descending=[True, False]).unique(
        subset=key_columns, keep="first", maintain_order=True
    )
    removed = keyed.join(best.select(_ROW), on=_ROW, how="anti")
    result = pl.concat([best, unkeyed]).sort(_ROW).drop(_ROW, _FILLED)
    return result, unkeyed.height, best, removed


def _conflicts(
    best: pl.DataFrame,
    removed: pl.DataFrame,
    key_columns: list[str],
    compared: dict[str, str],
) -> tuple[int, list[ConflictGroup]]:
    """Count key groups where a removed row carries a value the kept row does not.

    ``compared`` is source column -> target. A null on the removed row is not a conflict
    (it adds nothing); a value on the removed row where the kept row is null or different is.
    """
    if removed.height == 0 or not compared:
        return 0, []
    sources = list(compared)
    kept = best.select(*key_columns, *[pl.col(source).alias(source + _KEPT) for source in sources])
    joined = removed.select(_ROW, *key_columns, *sources).join(kept, on=key_columns, how="left")
    differs = [
        (
            pl.col(source).is_not_null()
            & (pl.col(source + _KEPT).is_null() | (pl.col(source) != pl.col(source + _KEPT)))
        ).alias(source + _DIFFERS)
        for source in sources
    ]
    conflicting = (
        joined.with_columns(differs)
        .filter(pl.any_horizontal([pl.col(source + _DIFFERS) for source in sources]))
        .sort(_ROW)
    )
    if conflicting.height == 0:
        return 0, []
    sample_keys = conflicting.select(key_columns).unique(maintain_order=True)
    count = sample_keys.height
    rows = conflicting.join(sample_keys.head(MAX_CONFLICT_SAMPLES), on=key_columns, how="semi")

    samples: dict[tuple, ConflictGroup] = {}
    for row in rows.iter_rows(named=True):
        key = tuple(str(row[column]) for column in key_columns)
        group = samples.get(key)
        if group is None:
            group = samples[key] = ConflictGroup(
                key=list(key),
                fields=[],
                kept={compared[s]: _json_value(row[s + _KEPT]) for s in sources},
                removed=[],
            )
        group.removed.append({compared[s]: _json_value(row[s]) for s in sources})
        for source in sources:
            if row[source + _DIFFERS] and compared[source] not in group.fields:
                group.fields.append(compared[source])
    return count, list(samples.values())


def _customer_pairs(frame: pl.DataFrame, email: str, customer: str) -> pl.DataFrame:
    """Distinct (email, customer) pairs, emails compared trimmed and lowercased."""
    return (
        frame.select(
            pl.col(email).cast(pl.String).str.strip_chars().str.to_lowercase().alias("email"),
            pl.col(customer).cast(pl.String).alias("customer"),
        )
        .filter(pl.col("email").is_not_null() & (pl.col("email") != "") & pl.col("customer").is_not_null())
        .unique()
    )


def _duplicate_customers(
    frame: pl.DataFrame, mapping: dict[str, str]
) -> tuple[int, list[DuplicateCustomerGroup]]:
    email = source_for(mapping, "email")
    customer = source_for(mapping, "customer_external_id")
    if not email or not customer or email not in frame.columns or customer not in frame.columns:
        return 0, []
    pairs = _customer_pairs(frame, email, customer)
    groups = (
        pairs.group_by("email")
        .agg(pl.col("customer").sort())
        .filter(pl.col("customer").list.len() > 1)
        .sort("email")
    )
    flagged = int(groups["customer"].list.len().sum() or 0) if groups.height else 0
    sample = [
        DuplicateCustomerGroup(email=row["email"], customer_external_ids=row["customer"])
        for row in groups.head(MAX_FLAGGED_GROUPS).iter_rows(named=True)
    ]
    return flagged, sample


def deduplicate(frame: pl.DataFrame, mapping: dict[str, str]) -> tuple[pl.DataFrame, DeduplicationReport]:
    key = business_key(set(mapping.values()))
    key_columns = [source_for(mapping, target) for target in key]
    if any(column is None or column not in frame.columns for column in key_columns):
        key, key_columns = [], []
    result, unkeyed, best, removed = _deduplicate_by_key(frame, key_columns)
    compared = {
        source: target
        for target in CONFLICT_TARGETS
        if (source := source_for(mapping, target)) in frame.columns and source not in key_columns
    }
    conflicts, conflict_samples = _conflicts(best, removed, key_columns, compared)
    flagged, groups = _duplicate_customers(result, mapping)
    return result, DeduplicationReport(
        key=key,
        rows_in=frame.height,
        kept=result.height,
        removed=frame.height - result.height,
        unkeyed=unkeyed if key else 0,
        flagged=flagged,
        flagged_groups=groups,
        conflicts=conflicts,
        conflict_samples=conflict_samples,
    )


def summarize(sheet_reports: dict[str, DeduplicationReport]) -> dict[str, Any]:
    """Shape stored in ``execution.reports["deduplication"]``."""
    return {
        "sheets": {name: report.to_dict() for name, report in sheet_reports.items()},
        "totals": {
            counter: sum(getattr(report, counter) for report in sheet_reports.values())
            for counter in ("rows_in", "kept", "removed", "unkeyed", "flagged", "conflicts")
        },
    }


# ---------------------------------------------------------------------------
# Workbook-level checks (across sheets). Report only: nothing is removed or merged.
# Frames here already use canonical column names (after the per-sheet rename).
# ---------------------------------------------------------------------------

_SHEET = "__nextlytics_sheet"


@dataclass(frozen=True)
class CrossSheetDuplicate:
    key: list[str]
    values: list[str]
    sheets: list[str]


@dataclass(frozen=True)
class WorkbookCustomerGroup:
    email: str
    customer_external_ids: list[str]
    sheets: list[str]


@dataclass(frozen=True)
class WorkbookReport:
    sheets_compared: int
    cross_sheet_duplicates: int
    cross_sheet_samples: list[CrossSheetDuplicate]
    flagged: int
    flagged_groups: list[WorkbookCustomerGroup]

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


def _cross_sheet_duplicates(frames: dict[str, pl.DataFrame]) -> tuple[int, list[CrossSheetDuplicate]]:
    """Business keys present in more than one sheet that share the same key definition.

    Sheets with different keys (an Orders sheet keyed by order and a Lines sheet keyed by
    order + product) are not compared: repeating an order id there is expected.
    """
    by_key: dict[tuple[str, ...], list[tuple[str, pl.DataFrame]]] = {}
    for sheet, frame in frames.items():
        key = tuple(business_key(set(frame.columns)))
        if key:
            by_key.setdefault(key, []).append((sheet, frame))

    count = 0
    samples: list[CrossSheetDuplicate] = []
    for key, members in by_key.items():
        if len(members) < 2:
            continue
        stacked = pl.concat(
            [
                frame.select([pl.col(column).cast(pl.String) for column in key])
                .drop_nulls()
                .unique(maintain_order=True)
                .with_columns(pl.lit(sheet).alias(_SHEET))
                for sheet, frame in members
            ]
        )
        groups = (
            stacked.group_by(list(key), maintain_order=True)
            .agg(pl.col(_SHEET).unique(maintain_order=True))
            .filter(pl.col(_SHEET).list.len() > 1)
        )
        count += groups.height
        for row in groups.iter_rows(named=True):
            if len(samples) >= MAX_CONFLICT_SAMPLES:
                break
            samples.append(
                CrossSheetDuplicate(key=list(key), values=[row[column] for column in key], sheets=row[_SHEET])
            )
    return count, samples


def _workbook_customers(frames: dict[str, pl.DataFrame]) -> tuple[int, list[WorkbookCustomerGroup]]:
    pairs = [
        _customer_pairs(frame, "email", "customer_external_id").with_columns(pl.lit(sheet).alias(_SHEET))
        for sheet, frame in frames.items()
        if {"email", "customer_external_id"} <= set(frame.columns)
    ]
    if not pairs:
        return 0, []
    groups = (
        pl.concat(pairs)
        .group_by("email", maintain_order=True)
        .agg(
            pl.col("customer").unique().sort(),
            pl.col(_SHEET).unique(maintain_order=True),
        )
        .filter(pl.col("customer").list.len() > 1)
        .sort("email")
    )
    flagged = int(groups["customer"].list.len().sum() or 0) if groups.height else 0
    sample = [
        WorkbookCustomerGroup(email=row["email"], customer_external_ids=row["customer"], sheets=row[_SHEET])
        for row in groups.head(MAX_FLAGGED_GROUPS).iter_rows(named=True)
    ]
    return flagged, sample


def check_workbook(frames: dict[str, pl.DataFrame]) -> WorkbookReport:
    """Cross-sheet duplicate keys and customers sharing an email anywhere in the workbook."""
    duplicates, duplicate_samples = _cross_sheet_duplicates(frames)
    flagged, groups = _workbook_customers(frames)
    return WorkbookReport(
        sheets_compared=len(frames),
        cross_sheet_duplicates=duplicates,
        cross_sheet_samples=duplicate_samples,
        flagged=flagged,
        flagged_groups=groups,
    )
