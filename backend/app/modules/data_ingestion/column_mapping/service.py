"""Column mapping: suggestion ranking, mapping validation and the mapping fingerprint.

Two suggestion contracts live here:

- ``suggest_targets`` ranks **scoped** (``entity.attribute``) targets with an explainable
  basis and alternatives, and refuses to auto-select when the top candidates are ambiguous.
- ``suggest_mapping_with_confidence`` keeps the legacy flat (version-0) ranking that the
  profile response exposes. It is unchanged so existing profile shapes stay intact.
"""

import json
from hashlib import sha256

from app.etl.canonical import effective_mapping as _effective_mapping
from app.etl.canonical_schema import (
    ATTRIBUTES,
    LEGACY_ALLOWED_TARGETS,
    LEGACY_AMBIGUOUS_TARGETS,
    LEGACY_NUMERIC_TARGETS,
    LEGACY_TARGET_ALIASES,
    MAPPABLE_TARGETS,
)
from app.etl.schemas import ExtractionResult

__all__ = [
    "DEFAULT_ALLOWED_TARGETS",
    "allowed_targets",
    "effective_mapping",
    "mapping_fingerprint",
    "suggest_mapping",
    "suggest_mapping_with_confidence",
    "suggest_targets",
    "suggestions_for_columns",
    "validate_mapping",
    "validate_mappings",
]

# Suggested targets are accepted in either contract by default; callers that know the
# schema version pass a restricted set.
DEFAULT_ALLOWED_TARGETS = frozenset(LEGACY_ALLOWED_TARGETS) | frozenset(MAPPABLE_TARGETS)

BLOCKER_SCORE_EXACT = 0.95
SCORE_LEGACY_ALIAS = 1.0
SCORE_SEMANTIC_ALIAS = 0.75
SCORE_NUMERIC_FALLBACK = 0.35
SCORE_COMPATIBILITY_BONUS = 0.05
MAX_ALTERNATIVES = 3

BASIS_RANK = {
    "exact_name": 5,
    "legacy_alias": 4,
    "semantic_alias": 3,
    "type_compatibility": 2,
    "sample_value": 1,
    "fallback": 0,
}

# Column-name tokens -> scoped target. Order matters: earlier rules win on equal scores.
SEMANTIC_RULES: tuple[tuple[tuple[str, ...], str], ...] = (
    (("customer", "client"), "customer.external_id"),
    (("email", "mail"), "customer.email"),
    (("phone", "tel"), "customer.phone"),
    (("registration", "signup", "join"), "customer.registration_date"),
    (("date", "time"), "order.order_date"),
    (("amount", "revenue", "total", "sales"), "order.total_amount"),
    (("status", "state"), "order.status"),
    (("sku", "product code"), "product.sku"),
    (("product", "item"), "product.external_id"),
    (("quantity", "qty"), "order_item.quantity"),
    (("category", "segment"), "product.category"),
    (("price", "unit cost"), "product.unit_price"),
    (("name", "customer name"), "customer.name"),
)

LEGACY_ALIAS_RULES: tuple[tuple[tuple[str, ...], str], ...] = (
    (("customer", "client"), "customer_external_id"),
    (("email", "mail"), "email"),
    (("phone", "tel"), "phone"),
    (("registration", "signup", "join"), "registration_date"),
    (("order", "invoice"), "order_external_id"),
    (("date", "time"), "order_date"),
    (("amount", "revenue", "total", "sales"), "total_amount"),
    (("sku", "product code"), "sku"),
    (("product", "item"), "product_external_id"),
    (("quantity", "qty"), "quantity"),
    (("category", "segment"), "category"),
    (("price", "unit cost"), "unit_price"),
    (("name", "customer name"), "name"),
)

LEGACY_TARGET_ALIASES_BY_SOURCE = {
    "customer_id": "customer_external_id",
    "order_id": "order_external_id",
    "product_id": "product_external_id",
}

LEGACY_TYPE_COMPATIBLE = {
    "number": LEGACY_NUMERIC_TARGETS,
    "date": {"order_date", "registration_date"},
}
TYPE_COMPATIBLE_TARGETS = {
    "number": frozenset(
        attribute.id
        for attribute in ATTRIBUTES
        if attribute.mappable and attribute.type in ("decimal", "integer")
    ),
    "date": frozenset(
        attribute.id
        for attribute in ATTRIBUTES
        if attribute.mappable and attribute.type == "date"
    ),
}


def allowed_targets(schema_version: int) -> frozenset[str]:
    """Targets accepted for a mapping written under ``schema_version``."""
    if schema_version >= 1:
        return frozenset(MAPPABLE_TARGETS)
    return frozenset(LEGACY_ALLOWED_TARGETS)


def effective_mapping(
    sheet_name: str,
    mapping: dict[str, str],
    sheet_mappings: dict[str, dict[str, str]] | None,
) -> dict[str, str]:
    return _effective_mapping(sheet_name, mapping, sheet_mappings)


def validate_mapping(
    mapping: dict[str, str],
    available_columns: set[str],
    allowed_targets: frozenset[str] | set[str] | None = None,
) -> None:
    allowed = DEFAULT_ALLOWED_TARGETS if allowed_targets is None else allowed_targets
    seen_targets: dict[str, str] = {}
    for source, target in mapping.items():
        if source not in available_columns:
            raise ValueError(f"Invalid mapping: source column '{source}' does not exist")
        if target not in allowed:
            raise ValueError(f"Invalid mapping: unknown canonical field '{target}'")
        previous = seen_targets.get(target)
        if previous is not None:
            raise ValueError(
                f"Invalid mapping: canonical field '{target}' is mapped more than once ('{previous}', '{source}')"
            )
        seen_targets[target] = source


def validate_mappings(
    extraction: ExtractionResult,
    mapping: dict[str, str],
    sheet_mappings: dict[str, dict[str, str]] | None,
    allowed_targets: frozenset[str] | set[str] | None = None,
) -> None:
    if sheet_mappings:
        sheets_by_name = {sheet.name: sheet for sheet in extraction.sheets}
        for sheet_name, sheet_mapping in sheet_mappings.items():
            if sheet_name not in sheets_by_name:
                raise ValueError(f"Invalid mapping: sheet '{sheet_name}' does not exist")
            validate_mapping(
                sheet_mapping, set(sheets_by_name[sheet_name].columns), allowed_targets
            )
        for sheet in extraction.sheets:
            if sheet.name not in sheet_mappings:
                validate_mapping(mapping, set(sheet.columns), allowed_targets)
    else:
        available_columns = {column for sheet in extraction.sheets for column in sheet.columns}
        validate_mapping(mapping, available_columns, allowed_targets)


def mapping_fingerprint(
    mapping: dict[str, str],
    columns: list[str] | set[str],
    sheet_mappings: dict[str, dict[str, str]] | None = None,
    schema_version: int = 0,
) -> str:
    """Stable identity of "this mapping applied to these columns under this schema"."""
    normalized_sheet_mappings = {
        sheet: sorted(items.items())
        for sheet, items in sorted((sheet_mappings or {}).items())
    }
    payload = {
        "schema_version": int(schema_version or 0),
        "mapping": sorted(mapping.items()),
        "columns": sorted(set(columns)),
        "sheet_mappings": normalized_sheet_mappings,
    }
    encoded = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return sha256(encoded).hexdigest()


# ---------------------------------------------------------------------------
# Legacy (version-0) flat suggestions: unchanged behaviour for the profile response.
# ---------------------------------------------------------------------------


def _normalize_name(column_name: str) -> str:
    return column_name.lower().replace("_", " ").replace("-", " ").strip()


def _looks_like_date(value: str) -> bool:
    stripped = value.strip()
    return len(stripped) >= 8 and stripped[:4].isdigit() and ("-" in stripped or "/" in stripped)


def _looks_like_email(value: str) -> bool:
    stripped = value.strip()
    return "@" in stripped and "." in stripped.rsplit("@", 1)[-1]


def _ranked_targets(confidences: dict[str, float]) -> list[str]:
    return [target for target, _ in sorted(confidences.items(), key=lambda item: (-item[1], item[0]))]


def suggest_mapping_with_confidence(
    column_name: str,
    inferred_type: str,
    sample_values: list[str] | None = None,
) -> dict[str, float]:
    normalized = _normalize_name(column_name)
    exact = normalized.replace(" ", "_")
    scores: dict[str, float] = {}
    legacy = LEGACY_TARGET_ALIASES_BY_SOURCE.get(exact)
    if legacy:
        scores[legacy] = 1.0
    if exact in LEGACY_ALLOWED_TARGETS:
        scores[exact] = max(scores.get(exact, 0.0), BLOCKER_SCORE_EXACT)
    for aliases, target in LEGACY_ALIAS_RULES:
        if any(alias in normalized for alias in aliases):
            scores[target] = max(scores.get(target, 0.0), SCORE_SEMANTIC_ALIAS)
    if not scores and inferred_type == "number":
        scores["total_amount"] = SCORE_NUMERIC_FALLBACK

    compatible = LEGACY_TYPE_COMPATIBLE.get(inferred_type, set())
    for target in list(scores):
        if target in compatible:
            scores[target] += SCORE_COMPATIBILITY_BONUS

    samples = [value for value in (sample_values or []) if value]
    if samples:
        if "email" in scores and any(_looks_like_email(value) for value in samples):
            scores["email"] += SCORE_COMPATIBILITY_BONUS
        if any(target in LEGACY_TYPE_COMPATIBLE["date"] for target in scores) and any(
            _looks_like_date(value) for value in samples
        ):
            for target in scores:
                if target in LEGACY_TYPE_COMPATIBLE["date"]:
                    scores[target] += SCORE_COMPATIBILITY_BONUS

    return {target: round(min(score, 1.0), 2) for target, score in scores.items()}


def suggest_mapping(column_name: str, inferred_type: str) -> list[str]:
    return _ranked_targets(suggest_mapping_with_confidence(column_name, inferred_type))


# ---------------------------------------------------------------------------
# Scoped (version-1) suggestions
# ---------------------------------------------------------------------------


def _attribute_names() -> dict[str, list[str]]:
    names: dict[str, list[str]] = {}
    for attribute in ATTRIBUTES:
        if not attribute.mappable:
            continue
        spaced = attribute.attribute.replace("_", " ")
        names.setdefault(f"{attribute.entity} {spaced}", []).append(attribute.id)
        names.setdefault(spaced, []).append(attribute.id)
    return names


EXACT_NAMES = _attribute_names()


def _candidates(
    column_name: str,
    inferred_type: str,
    sample_values: list[str] | None,
) -> dict[str, tuple[float, str]]:
    normalized = _normalize_name(column_name)
    exact = normalized.replace(" ", "_")
    found: dict[str, tuple[float, str]] = {}

    def record(target: str, score: float, basis: str) -> None:
        current = found.get(target)
        if current is None:
            found[target] = (score, basis)
            return
        if score > current[0]:
            found[target] = (score, basis)
        elif score == current[0] and BASIS_RANK[basis] > BASIS_RANK[current[1]]:
            found[target] = (score, basis)

    def bonus(target: str, amount: float) -> None:
        """Type/sample evidence raises confidence without replacing the explainable basis."""
        current = found.get(target)
        if current is not None:
            found[target] = (round(min(current[0] + amount, 1.0), 2), current[1])

    for target in EXACT_NAMES.get(normalized, ()):
        record(target, BLOCKER_SCORE_EXACT, "exact_name")

    ambiguous_legacy = LEGACY_AMBIGUOUS_TARGETS.get(exact)
    if ambiguous_legacy:
        for target in ambiguous_legacy:
            record(target, SCORE_LEGACY_ALIAS, "legacy_alias")
    elif exact in LEGACY_TARGET_ALIASES:
        record(LEGACY_TARGET_ALIASES[exact], SCORE_LEGACY_ALIAS, "legacy_alias")

    for aliases, target in SEMANTIC_RULES:
        if any(alias in normalized for alias in aliases):
            record(target, SCORE_SEMANTIC_ALIAS, "semantic_alias")

    if not found and inferred_type == "number":
        record("order.total_amount", SCORE_NUMERIC_FALLBACK, "fallback")

    compatible = TYPE_COMPATIBLE_TARGETS.get(inferred_type, frozenset())
    for target in list(found):
        if target in compatible:
            bonus(target, SCORE_COMPATIBILITY_BONUS)

    samples = [value for value in (sample_values or []) if value]
    if samples:
        if "customer.email" in found and any(_looks_like_email(value) for value in samples):
            bonus("customer.email", SCORE_COMPATIBILITY_BONUS)
        date_targets = TYPE_COMPATIBLE_TARGETS["date"]
        if any(target in date_targets for target in found) and any(
            _looks_like_date(value) for value in samples
        ):
            for target in list(found):
                if target in date_targets:
                    bonus(target, SCORE_COMPATIBILITY_BONUS)

    return {target: (round(min(score, 1.0), 2), basis) for target, (score, basis) in found.items()}


def suggest_targets(
    column_name: str,
    inferred_type: str,
    sample_values: list[str] | None = None,
) -> dict[str, object]:
    """Ranked scoped suggestion for one source column.

    Returns ``{target, confidence, basis, alternatives}``. When the strongest candidates
    tie, ``target`` is ``None`` and ``basis`` is ``"ambiguous"``: the user must choose.
    """
    candidates = _candidates(column_name, inferred_type, sample_values)
    ranked = sorted(candidates.items(), key=lambda item: (-item[1][0], item[0]))
    if not ranked:
        return {"target": None, "confidence": 0.0, "basis": "ambiguous", "alternatives": []}
    alternatives = [
        {"target": target, "confidence": score, "basis": basis}
        for target, (score, basis) in ranked[:MAX_ALTERNATIVES]
    ]
    best_target, (best_score, best_basis) = ranked[0]
    if len(ranked) > 1 and ranked[1][1][0] == best_score:
        return {
            "target": None,
            "confidence": best_score,
            "basis": "ambiguous",
            "alternatives": alternatives,
        }
    return {
        "target": best_target,
        "confidence": best_score,
        "basis": best_basis,
        "alternatives": alternatives,
    }


def suggestions_for_columns(
    columns: list[dict[str, object]],
) -> dict[str, dict[str, object]]:
    """``{source column: suggestion}`` from profile columns (name, type, samples)."""
    return {
        str(column["original_name"]): suggest_targets(
            str(column["original_name"]),
            str(column.get("inferred_type") or "string"),
            list(column.get("sample_values") or []),  # type: ignore[arg-type]
        )
        for column in columns
    }
