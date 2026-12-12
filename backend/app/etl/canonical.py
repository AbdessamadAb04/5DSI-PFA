"""Canonical ingestion contract shared by validation, quality and data_engineering.

Compatibility facade: existing callers import the flat (version-0) constants from here.
The versioned catalog lives in :mod:`app.etl.canonical_schema`; this module translates a
stored mapping (either schema version) into the prepared-column projection every
downstream consumer already understands.

Leaf module: it imports nothing beyond the catalog, so both ``app.etl.transform`` and
``app.modules.data_engineering.*`` can depend on it without import cycles.
"""

from collections.abc import Collection
from dataclasses import dataclass, field

from app.etl.canonical_schema import (
    DATE_FORMATS,
    LEGACY_ALLOWED_TARGETS,
    LEGACY_AMBIGUOUS_TARGETS,
    LEGACY_DATE_TARGETS,
    LEGACY_FIELDS,
    LEGACY_NUMERIC_TARGETS,
    LEGACY_PREPARED_COLUMNS,
    LEGACY_REQUIRED_TARGETS,
    LEGACY_SCHEMA_VERSION,
    LEGACY_TARGET_ALIASES,
    SCHEMA_VERSION,
    attribute,
    is_mappable,
)

__all__ = [
    "ALLOWED_TARGETS",
    "AmbiguousTarget",
    "CANONICAL_FIELDS",
    "DATE_FORMATS",
    "DATE_TARGETS",
    "LEGACY_TARGET_ALIASES",
    "NUMERIC_TARGETS",
    "ORDER_KEY",
    "Projection",
    "REQUIRED_TARGETS",
    "business_key",
    "compile_projection",
    "effective_mapping",
    "source_for",
]

CANONICAL_FIELDS = {entity: list(targets) for entity, targets in LEGACY_FIELDS.items()}
ALLOWED_TARGETS = set(LEGACY_ALLOWED_TARGETS)
REQUIRED_TARGETS = set(LEGACY_REQUIRED_TARGETS)
DATE_TARGETS = set(LEGACY_DATE_TARGETS)
NUMERIC_TARGETS = set(LEGACY_NUMERIC_TARGETS)

ORDER_KEY = "order_external_id"
LINE_KEY_CANDIDATES = ("product_external_id", "sku")


@dataclass(frozen=True)
class AmbiguousTarget:
    """A legacy mapping that cannot be translated to one scoped target."""

    source: str
    target: str
    reason: str
    candidates: tuple[str, ...] = ()

    def to_payload(self) -> dict[str, object]:
        return {
            "source": self.source,
            "target": self.target,
            "reason": self.reason,
            "candidates": list(self.candidates),
        }


@dataclass(frozen=True)
class Projection:
    """A stored mapping compiled into scoped targets and prepared columns.

    ``scoped`` / ``sheet_scoped`` are ``source -> entity.attribute`` and are what the API
    and validation reports speak. ``prepared`` / ``sheet_prepared`` are
    ``source -> prepared column`` and are what preparation, quality and load consume.
    """

    schema_version: int
    scoped: dict[str, str] = field(default_factory=dict)
    prepared: dict[str, str] = field(default_factory=dict)
    sheet_scoped: dict[str, dict[str, str]] = field(default_factory=dict)
    sheet_prepared: dict[str, dict[str, str]] = field(default_factory=dict)
    ambiguous: tuple[AmbiguousTarget, ...] = ()

    @property
    def requires_review(self) -> bool:
        return bool(self.ambiguous)

    @property
    def scoped_targets(self) -> set[str]:
        targets = set(self.scoped.values())
        for mapping in self.sheet_scoped.values():
            targets.update(mapping.values())
        return targets

    @property
    def prepared_targets(self) -> set[str]:
        targets = set(self.prepared.values())
        for mapping in self.sheet_prepared.values():
            targets.update(mapping.values())
        return targets

    def sheet_scoped_mapping(self, sheet_name: str) -> dict[str, str]:
        return self.sheet_scoped.get(sheet_name, self.scoped)

    def sheet_prepared_mapping(self, sheet_name: str) -> dict[str, str]:
        return self.sheet_prepared.get(sheet_name, self.prepared)

    def compatibility_payload(self) -> dict[str, object]:
        return {
            "schema_version": self.schema_version,
            "legacy": self.schema_version == LEGACY_SCHEMA_VERSION,
            "requires_review": self.requires_review,
            "ambiguous": [item.to_payload() for item in self.ambiguous],
        }


def business_key(targets: Collection[str]) -> list[str]:
    """Row key of the dataset: order id, plus the first mapped product identifier."""
    if ORDER_KEY not in targets:
        return []
    line_key = next((target for target in LINE_KEY_CANDIDATES if target in targets), None)
    return [ORDER_KEY, line_key] if line_key else [ORDER_KEY]


def effective_mapping(
    sheet_name: str,
    mapping: dict[str, str],
    sheet_mappings: dict[str, dict[str, str]] | None,
) -> dict[str, str]:
    if sheet_mappings and sheet_name in sheet_mappings:
        return sheet_mappings[sheet_name]
    return mapping


def source_for(mapping: dict[str, str], target: str) -> str | None:
    """First source column mapped to ``target`` (mapping is source -> target)."""
    return next((source for source, mapped in mapping.items() if mapped == target), None)


def _compile_one(
    mapping: dict[str, str],
    schema_version: int,
) -> tuple[dict[str, str], dict[str, str], list[AmbiguousTarget]]:
    scoped: dict[str, str] = {}
    prepared: dict[str, str] = {}
    ambiguous: list[AmbiguousTarget] = []
    for source, target in mapping.items():
        if schema_version >= SCHEMA_VERSION:
            if not is_mappable(target):
                raise ValueError(
                    f"Invalid mapping: '{target}' is not a mappable {SCHEMA_VERSION} target"
                )
            scoped[source] = target
            prepared[source] = attribute(target).prepared_column
            continue
        candidates = LEGACY_AMBIGUOUS_TARGETS.get(target)
        if candidates:
            # Historical behaviour: the legacy projection is kept as-is and expanded at
            # the load boundary. The mapping is flagged for explicit review.
            prepared[source] = LEGACY_PREPARED_COLUMNS[target]
            ambiguous.append(
                AmbiguousTarget(
                    source=source,
                    target=target,
                    reason=(
                        "Legacy 'unit_price' fed both product and order-item prices; "
                        f"select {candidates[0]} or {candidates[1]}."
                    ),
                    candidates=candidates,
                )
            )
            continue
        scoped_target = LEGACY_TARGET_ALIASES.get(target)
        if scoped_target is None:
            raise ValueError(f"Invalid mapping: unknown canonical field '{target}'")
        scoped[source] = scoped_target
        prepared[source] = LEGACY_PREPARED_COLUMNS[target]
    return scoped, prepared, ambiguous


def compile_projection(
    mapping: dict[str, str],
    sheet_mappings: dict[str, dict[str, str]] | None = None,
    schema_version: int = LEGACY_SCHEMA_VERSION,
) -> Projection:
    """Compile a stored mapping into scoped targets and prepared columns.

    Raises ``ValueError`` for targets that are unknown for the requested schema version
    (422 at the API boundary).
    """
    version = LEGACY_SCHEMA_VERSION if schema_version in (None, 0) else int(schema_version)
    scoped, prepared, ambiguous = _compile_one(mapping or {}, version)
    sheet_scoped: dict[str, dict[str, str]] = {}
    sheet_prepared: dict[str, dict[str, str]] = {}
    for sheet_name, sheet_mapping in (sheet_mappings or {}).items():
        compiled_scoped, compiled_prepared, compiled_ambiguous = _compile_one(
            sheet_mapping or {}, version
        )
        sheet_scoped[sheet_name] = compiled_scoped
        sheet_prepared[sheet_name] = compiled_prepared
        for item in compiled_ambiguous:
            if item not in ambiguous:
                ambiguous.append(item)
    return Projection(
        schema_version=version,
        scoped=scoped,
        prepared=prepared,
        sheet_scoped=sheet_scoped,
        sheet_prepared=sheet_prepared,
        ambiguous=tuple(ambiguous),
    )


def projection_from_prepared(
    prepared: dict[str, str],
    sheet_prepared: dict[str, dict[str, str]] | None = None,
    schema_version: int = SCHEMA_VERSION,
) -> Projection:
    """Projection for data that already carries prepared column names."""
    return Projection(
        schema_version=schema_version,
        prepared=dict(prepared),
        sheet_prepared={name: dict(items) for name, items in (sheet_prepared or {}).items()},
    )
