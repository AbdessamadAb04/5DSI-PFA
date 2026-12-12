"""Profiling, quality and preparation over staged sheets.

Mapping-dependent work goes through the compiled projection (``app.etl.canonical``):
callers pass the stored mapping plus its ``schema_version`` and this module translates it
into prepared columns before touching data. Version-0 (legacy) mappings keep their
historical prepared columns, so existing imports behave exactly as before.
"""

from typing import Any

from app.core.config import get_settings
from app.etl.canonical import (  # noqa: F401  (re-exported: existing callers import these from here)
    ALLOWED_TARGETS,
    CANONICAL_FIELDS,
    DATE_FORMATS,
    DATE_TARGETS,
    LEGACY_TARGET_ALIASES,
    NUMERIC_TARGETS,
    REQUIRED_TARGETS,
    business_key,
    compile_projection,
    effective_mapping as _effective_mapping,
)
from app.etl.canonical_schema import (
    LEGACY_SCHEMA_VERSION,
    PREPARED_REQUIRED_COLUMNS,
)
from app.etl.dataset import (
    BLOCKER,
    WARNING,
    canonical_dataset_connection,
    dataset_connection,
    describe,
    duplicate_keys as _duplicate_keys,
    duplicate_rows as _duplicate_rows,
    infer_type as _infer_type,
    quote as _quote,
    row_count,
    scalar as _scalar,
    validity_condition as _validity_condition,
)
from app.etl.schemas import (
    ExtractionResult,
    ProfileColumn,
    ProfileResult,
    QualityIssue,
    QualityResult,
    StructureDetection,
    ValidationResult,
)
from app.modules.data_engineering.data_normalization.service import config_from_settings
from app.modules.data_engineering.data_preparation.service import prepare as _prepare
from app.modules.data_ingestion.column_mapping.service import (
    allowed_targets,
    suggest_mapping as _suggest_mapping,
    suggest_mapping_with_confidence as _suggest_mapping_with_confidence,
    validate_mapping,
    validate_mappings as _validate_mappings,
)
from app.modules.data_ingestion.import_validation.service import (
    validate as validate_extraction,
)

QUALITY_FORMULA = (
    "completeness = 100 * (1 - null_cells / total_cells); "
    "uniqueness = 100 * (1 - duplicate_keys / keyed_rows), key = order_external_id "
    "+ first mapped of (product_external_id, sku), rows with a null/blank key part excluded, "
    "100 when order_external_id is not mapped; "
    "validity = 100 * (1 - invalid_mapped_cells / total_cells); "
    "consistency = 100 * (1 - duplicate_rows / rows); "
    "score = mean(completeness, uniqueness, validity, consistency)"
)


def suggest_mapping_with_confidence(
    column_name: str,
    inferred_type: str,
    sample_values: list[str] | None = None,
) -> dict[str, float]:
    """Compatibility wrapper: legacy flat (version-0) confidences for the profile response."""
    return _suggest_mapping_with_confidence(column_name, inferred_type, sample_values)


def suggest_mapping(column_name: str, inferred_type: str) -> list[str]:
    return _suggest_mapping(column_name, inferred_type)


def detect_dataset_structure(columns: list[str], duplicate_rows: int) -> StructureDetection:
    normalized = {str(column).lower().replace("-", "_").replace(" ", "_") for column in columns}
    signals: list[str] = []
    has_customer = any("customer" in column or "client" in column for column in normalized)
    has_order = any(
        token in column for column in normalized for token in ("order", "invoice", "transaction")
    )
    has_product = any("product" in column or column in {"sku", "item_id"} for column in normalized)
    has_quantity = any(column in {"quantity", "qty"} for column in normalized)

    if has_order and has_product and has_quantity:
        grain = "order_item"
        signals.extend(["order identifier", "product identifier", "quantity"])
    elif has_order:
        grain = "order"
        signals.append("order or transaction identifier")
    elif has_customer:
        grain = "customer"
        signals.append("customer identifier")
    else:
        grain = "unknown"

    confidence = "HIGH" if len(signals) >= 2 else "MEDIUM" if signals else "LOW"
    return StructureDetection(
        grain=grain,
        confidence=confidence,
        signals=signals,
        potential_duplicate_rows=duplicate_rows,
    )


def profile_extraction(import_id: str, extraction: ExtractionResult) -> ProfileResult:
    connection = dataset_connection(extraction)
    try:
        rows = row_count(connection)
        columns: list[ProfileColumn] = []
        for name, sql_type in describe(connection):
            quoted = _quote(name)
            inferred = _infer_type(sql_type)
            samples = [
                str(row[0])
                for row in connection.execute(
                    f"SELECT {quoted} FROM dataset WHERE {quoted} IS NOT NULL LIMIT 5"
                ).fetchall()
            ]
            confidences = _suggest_mapping_with_confidence(name, inferred, samples)
            suggestions = _suggest_mapping(name, inferred)
            columns.append(
                ProfileColumn(
                    original_name=name,
                    inferred_type=inferred,
                    null_percentage=round(
                        100 * _scalar(connection, f"SELECT count(*) - count({quoted}) FROM dataset")
                        / max(rows, 1),
                        2,
                    ),
                    unique_count=_scalar(connection, f"SELECT count(DISTINCT {quoted}) FROM dataset"),
                    sample_values=samples,
                    suggested_field=(suggestions[0] if suggestions else None),
                    suggestions=suggestions,
                    suggestion_confidences=confidences,
                )
            )
        duplicates = _duplicate_rows(connection, [column.original_name for column in columns])
        return ProfileResult(
            import_id=import_id,
            rows=rows,
            columns=columns,
            sheets=[sheet.name for sheet in extraction.sheets],
            dataset_structure=detect_dataset_structure(
                [column.original_name for column in columns], duplicates
            ),
        )
    finally:
        connection.close()


def compute_quality(
    import_id: str,
    extraction: ExtractionResult,
    mapping: dict[str, str],
    sheet_mappings: dict[str, dict[str, str]] | None = None,
    schema_version: int = LEGACY_SCHEMA_VERSION,
) -> QualityResult:
    _validate_mappings(extraction, mapping, sheet_mappings, allowed_targets(schema_version))
    return compute_quality_for_projection(
        import_id, extraction, compile_projection(mapping, sheet_mappings, schema_version)
    )


def compute_quality_for_projection(
    import_id: str,
    extraction: ExtractionResult,
    projection,
) -> QualityResult:
    """Quality scores for an already-compiled projection (incl. prepared datasets)."""
    targets = projection.prepared_targets
    connection = canonical_dataset_connection(extraction, projection)
    try:
        rows = _scalar(connection, "SELECT count(*) FROM dataset")
        columns = describe(connection)
        described_names = {name for name, *_ in columns}
        total_cells = rows * len(described_names)
        null_cells = sum(
            _scalar(connection, f"SELECT count(*) - count({_quote(name)}) FROM dataset")
            for name in described_names
        )
        key = business_key(targets & described_names)
        keyed_rows, duplicate_keys = _duplicate_keys(connection, key)
        invalid_cells = sum(
            _scalar(
                connection,
                f"SELECT count(*) FROM dataset WHERE {_quote(target)} IS NOT NULL "
                f"AND {_validity_condition(target)}",
            )
            for target in sorted(targets)
            if target in described_names
        )
        duplicates = _duplicate_rows(connection, [name for name, *_ in columns])
        completeness = round(100 * (1 - null_cells / max(total_cells, 1)), 2)
        uniqueness = round(100 * (1 - duplicate_keys / max(keyed_rows, 1)), 2)
        validity = round(100 * (1 - invalid_cells / max(total_cells, 1)), 2)
        consistency = round(100 * (1 - duplicates / max(rows, 1)), 2)
        score = round((completeness + uniqueness + validity + consistency) / 4, 2)
        issues: list[QualityIssue] = []
        if completeness < 90:
            issues.append(QualityIssue(dimension="completeness", severity=WARNING, count=null_cells, description="Missing values detected", suggested_correction="Fill missing cells in the source file or map a different column"))
        if uniqueness < 95:
            issues.append(QualityIssue(dimension="uniqueness", severity=WARNING, count=duplicate_keys, description=f"Duplicate business keys detected ({' + '.join(key)})", suggested_correction="Review rows sharing the same key; load will upsert on it"))
        if validity < 90:
            issues.append(QualityIssue(dimension="validity", severity=WARNING, count=invalid_cells, description="Invalid values detected in mapped columns", suggested_correction="Correct invalid values before persistence"))
        if consistency < 95:
            issues.append(QualityIssue(dimension="consistency", severity=WARNING, count=duplicates, description="Duplicate rows detected", suggested_correction="Review duplicate rows; load will deduplicate by canonical key"))
        for column in sorted(PREPARED_REQUIRED_COLUMNS):
            if column not in targets:
                issues.append(QualityIssue(dimension="validity", severity=BLOCKER, count=1, description=f"Required field '{column}' is not mapped", suggested_correction=f"Map a source column to {column}"))
        return QualityResult(
            import_id=import_id,
            score=score,
            completeness=completeness,
            uniqueness=uniqueness,
            validity=validity,
            consistency=consistency,
            issues=issues,
        )
    finally:
        connection.close()


def prepare_dataset_with_report(
    extraction: ExtractionResult,
    mapping: dict[str, str],
    sheet_mappings: dict[str, dict[str, str]] | None = None,
    *,
    preparation_settings: dict[str, Any] | None = None,
    schema_version: int = LEGACY_SCHEMA_VERSION,
) -> tuple[dict[str, str], dict[str, Any]]:
    """Clean -> normalize -> deduplicate every sheet (see data_preparation.service.prepare).

    ``preparation_settings`` are the workspace's stored normalization settings (None: defaults).
    Returns (artifacts, report) where report = {"cleaning", "normalization", "deduplication"}.
    """
    projection = compile_projection(mapping, sheet_mappings, schema_version)
    return _prepare(
        extraction,
        projection.prepared,
        projection.sheet_prepared or None,
        storage_root=get_settings().storage_root,
        config=config_from_settings(preparation_settings),
    )


def prepare_dataset(
    extraction: ExtractionResult,
    mapping: dict[str, str],
    sheet_mappings: dict[str, dict[str, str]] | None = None,
    schema_version: int = LEGACY_SCHEMA_VERSION,
) -> dict[str, str]:
    artifacts, _ = prepare_dataset_with_report(
        extraction, mapping, sheet_mappings, schema_version=schema_version
    )
    return artifacts
