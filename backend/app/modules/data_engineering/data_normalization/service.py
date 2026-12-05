"""Polars-only value normalization of one sheet, with per-rule counts.

Pure function: no I/O, no DB. ``mapping`` is source column -> canonical target, as in
``data_cleaning``; only String columns mapped to a rule's targets are touched.

Per rule the report counts:
- changed: values rewritten into canonical form;
- failed: non-empty values the rule could not normalize. Dates that fail become null
  (the column becomes a Date column); every other rule leaves a failed value unchanged.
"""

import re
from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import Any

import polars as pl

from app.etl.canonical import DATE_FORMATS, DATE_TARGETS

RULES = ("email", "phone", "status", "name", "date")
EMAIL_PATTERN = r"^[^@\s]+@[^@\s]+\.[^@\s]+$"

CANONICAL_STATUSES = ("PENDING", "PROCESSING", "SHIPPED", "COMPLETED", "CANCELLED", "REFUNDED", "RETURNED")

# Keys are lowercase with runs of space/underscore/hyphen collapsed to one space.
STATUS_SYNONYMS: dict[str, str] = {
    **{status.lower(): status for status in CANONICAL_STATUSES},
    **dict.fromkeys(("new", "open", "on hold", "awaiting payment", "en attente"), "PENDING"),
    **dict.fromkeys(("in progress", "confirmed", "en cours", "confirmée", "confirmé"), "PROCESSING"),
    **dict.fromkeys(("in transit", "dispatched", "sent", "expédiée", "expédié", "envoyée"), "SHIPPED"),
    **dict.fromkeys(
        ("complete", "delivered", "done", "fulfilled", "closed", "paid",
         "livrée", "livré", "terminée", "terminé", "payée", "payé"),
        "COMPLETED",
    ),
    **dict.fromkeys(("canceled", "cancel", "void", "annulée", "annulé", "annule"), "CANCELLED"),
    **dict.fromkeys(("refund", "remboursée", "remboursé"), "REFUNDED"),
    **dict.fromkeys(("return", "retournée", "retourné"), "RETURNED"),
}


@dataclass(frozen=True)
class NormalizationConfig:
    """The configurable part of normalization (BUSINESS_LOGIC: rules configurable and traceable)."""

    date_formats: tuple[str, ...] = DATE_FORMATS
    status_synonyms: Mapping[str, str] = field(default_factory=lambda: dict(STATUS_SYNONYMS))
    min_phone_digits: int = 6
    # False: only names written entirely in upper or lower case are title-cased, so
    # "McDonald" or "iPhone" keep their casing. True: title-case every name.
    title_case_mixed_case_names: bool = False
    # Country calling code (digits, e.g. "212" for Morocco) used to write phones in
    # international form: "0612345678" -> "+212612345678", "00212..." -> "+212...".
    # None keeps national numbers as they are.
    phone_country_code: str | None = None


DEFAULT_CONFIG = NormalizationConfig()

# Workspace settings (``workspaces.preparation_settings``) that may change the defaults.
# Date formats are deliberately not configurable: validation and quality use the same list.
CONFIGURABLE_SETTINGS = (
    "status_synonyms",
    "min_phone_digits",
    "title_case_mixed_case_names",
    "phone_country_code",
)


def status_lookup_key(value: str) -> str:
    """Key used to look a status up: lowercase, separators collapsed to one space."""
    return re.sub(r"[\s_\-]+", " ", value.strip().lower())


def config_from_settings(settings: Mapping[str, Any] | None) -> NormalizationConfig:
    """Build a config from stored workspace settings; unknown or missing keys keep defaults.

    ``status_synonyms`` are added on top of the built-in synonyms, not instead of them.
    """
    settings = settings or {}
    synonyms = dict(STATUS_SYNONYMS)
    for source, status in (settings.get("status_synonyms") or {}).items():
        if status in CANONICAL_STATUSES:
            synonyms[status_lookup_key(str(source))] = status
    return NormalizationConfig(
        status_synonyms=synonyms,
        min_phone_digits=int(settings.get("min_phone_digits") or DEFAULT_CONFIG.min_phone_digits),
        title_case_mixed_case_names=bool(settings.get("title_case_mixed_case_names", False)),
        phone_country_code=settings.get("phone_country_code") or None,
    )

RULE_TARGETS: dict[str, frozenset[str]] = {
    "email": frozenset({"email"}),
    "phone": frozenset({"phone"}),
    "status": frozenset({"status"}),
    "name": frozenset({"name"}),
    "date": frozenset(DATE_TARGETS),
}


@dataclass(frozen=True)
class RuleCounts:
    changed: int = 0
    failed: int = 0


@dataclass(frozen=True)
class NormalizationReport:
    rules: dict[str, RuleCounts]

    def to_dict(self) -> dict[str, dict[str, int]]:
        return {rule: {"changed": c.changed, "failed": c.failed} for rule, c in self.rules.items()}


def _rule_for(target: str | None) -> str | None:
    return next((rule for rule, targets in RULE_TARGETS.items() if target in targets), None)


def _email(raw: pl.Expr, _: NormalizationConfig) -> tuple[pl.Expr, pl.Expr, pl.Expr]:
    candidate = raw.str.strip_chars().str.to_lowercase()
    ok = candidate.str.contains(EMAIL_PATTERN)
    return pl.when(ok).then(candidate).otherwise(raw), ok & (candidate != raw), ~ok


def _phone(raw: pl.Expr, config: NormalizationConfig) -> tuple[pl.Expr, pl.Expr, pl.Expr]:
    stripped = raw.str.strip_chars()
    digits = stripped.str.replace_all(r"\D", "")
    plus = stripped.str.starts_with("+")
    if config.phone_country_code:
        # International form: keep "+..."; "00..." -> "+..."; one leading "0" -> "+<code>...".
        international = (
            pl.when(plus)
            .then(digits)
            .when(digits.str.starts_with("00"))
            .then(digits.str.slice(2))
            .when(digits.str.starts_with("0"))
            .then(pl.concat_str([pl.lit(config.phone_country_code), digits.str.slice(1)]))
            .otherwise(None)
        )
        candidate = (
            pl.when(international.is_not_null())
            .then(pl.concat_str([pl.lit("+"), international]))
            .otherwise(digits)
        )
    else:
        prefix = pl.when(plus).then(pl.lit("+")).otherwise(pl.lit(""))
        candidate = pl.concat_str([prefix, digits])
    ok = digits.str.len_chars() >= config.min_phone_digits
    return pl.when(ok).then(candidate).otherwise(raw), ok & (candidate != raw), ~ok


def _status(raw: pl.Expr, config: NormalizationConfig) -> tuple[pl.Expr, pl.Expr, pl.Expr]:
    lookup = raw.str.strip_chars().str.to_lowercase().str.replace_all(r"[\s_\-]+", " ")
    candidate = lookup.replace_strict(dict(config.status_synonyms), default=None, return_dtype=pl.String)
    ok = candidate.is_not_null()
    return pl.when(ok).then(candidate).otherwise(raw), ok & (candidate != raw), ~ok


def _name(raw: pl.Expr, config: NormalizationConfig) -> tuple[pl.Expr, pl.Expr, pl.Expr]:
    collapsed = raw.str.strip_chars().str.replace_all(r"\s+", " ")
    uniform = (collapsed == collapsed.str.to_uppercase()) | (collapsed == collapsed.str.to_lowercase())
    titled = collapsed.str.to_titlecase()
    if config.title_case_mixed_case_names:
        candidate = titled
    else:
        candidate = pl.when(uniform).then(titled).otherwise(collapsed)
    return candidate, candidate != raw, pl.lit(False)


def _date(raw: pl.Expr, config: NormalizationConfig) -> tuple[pl.Expr, pl.Expr, pl.Expr]:
    stripped = raw.str.strip_chars()
    parsed = [stripped.str.strptime(pl.Date, date_format, strict=False) for date_format in config.date_formats]
    candidate = pl.coalesce(parsed)
    blank = stripped == ""
    # "changed" = parsed from a non-canonical format (the first format is the canonical one).
    return candidate, candidate.is_not_null() & parsed[0].is_null(), ~blank & candidate.is_null()


RULE_EXPRESSIONS = {"email": _email, "phone": _phone, "status": _status, "name": _name, "date": _date}


def normalize_frame(
    frame: pl.DataFrame,
    mapping: dict[str, str],
    config: NormalizationConfig = DEFAULT_CONFIG,
) -> tuple[pl.DataFrame, NormalizationReport]:
    replacements: list[pl.Expr] = []
    counters: list[pl.Expr] = []
    for index, column in enumerate(frame.columns):
        rule = _rule_for(mapping.get(column))
        if rule is None or frame.schema[column] != pl.String:
            continue
        raw = pl.col(column)
        value, changed, failed = RULE_EXPRESSIONS[rule](raw, config)
        present = raw.is_not_null()
        replacements.append(value.alias(column))
        counters.append((present & changed).sum().alias(f"{rule}:changed:{index}"))
        counters.append((present & failed).sum().alias(f"{rule}:failed:{index}"))

    totals = {rule: {"changed": 0, "failed": 0} for rule in RULES}
    if counters:
        for name, count in frame.select(counters).row(0, named=True).items():
            rule, kind, _ = name.split(":")
            totals[rule][kind] += int(count or 0)

    normalized = frame.with_columns(replacements) if replacements else frame
    return normalized, NormalizationReport({rule: RuleCounts(**counts) for rule, counts in totals.items()})


def summarize(sheet_reports: dict[str, NormalizationReport]) -> dict[str, Any]:
    """Shape stored in ``execution.reports["normalization"]``."""
    return {
        "sheets": {name: report.to_dict() for name, report in sheet_reports.items()},
        "totals": {
            rule: {
                kind: sum(getattr(report.rules[rule], kind) for report in sheet_reports.values())
                for kind in ("changed", "failed")
            }
            for rule in RULES
        },
    }
