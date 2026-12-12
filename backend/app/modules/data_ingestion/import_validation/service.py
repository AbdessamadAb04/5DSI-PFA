"""Schema-driven validation of a confirmed mapping against staged source data.

Read-only: it projects the staged sheets through the compiled mapping and reports issues.
Nothing is cleaned, corrected, persisted or loaded here.

Issue contract (stable, machine-readable):

- ``code``: stable identifier (``REQUIRED_TARGET_MISSING`` and friends);
- ``category``: ``mapping_completeness`` | ``type_compatibility`` | ``structural`` |
  ``consistency``;
- ``severity``: ``BLOCKER`` or ``WARNING``;
- ``field``: scoped ``entity.attribute`` target (a legacy flat name only for the
  version-0 ambiguous ``unit_price`` projection);
- ``count``, ``description``, ``suggested_correction``.

No raw sample values are persisted or returned.
"""

from app.etl.canonical import Projection, compile_projection
from app.etl.canonical_schema import (
    CUSTOMER_KEY,
    LEGACY_SCHEMA_VERSION,
    ORDER_CUSTOMER_KEY,
    ORDER_KEY,
    PRODUCT_DEPENDENT_TARGETS,
    PRODUCT_IDENTITY_TARGETS,
    QUANTITY,
    REQUIRED_TARGETS as SCOPED_REQUIRED_TARGETS,
)
from app.etl.dataset import (
    BLOCKER,
    SHEET_MARKER,
    WARNING,
    canonical_dataset_connection,
    columns as dataset_columns,
    count_where,
    invalid_count,
    non_integer_condition,
    null_count,
    quote,
    scalar,
)
from app.etl.schemas import ExtractionResult, ValidationIssue, ValidationResult
from app.modules.data_ingestion.column_mapping.service import (
    allowed_targets,
    validate_mappings,
)

CATEGORY_MAPPING = "mapping_completeness"
CATEGORY_TYPE = "type_compatibility"
CATEGORY_STRUCTURAL = "structural"
CATEGORY_CONSISTENCY = "consistency"

REQUIRED_TARGET_SET = frozenset(SCOPED_REQUIRED_TARGETS)
ORDER_CUSTOMER_TARGET = "order.customer_external_id"
ORDER_TARGET = "order.external_id"
QUANTITY_TARGET = "order_item.quantity"
PRODUCT_IDENTITY_REQUIRED = "product.external_id"
ORDER_TOTAL_TARGET = "order.total_amount"


def _labels(projection: Projection) -> dict[str, str]:
    """Prepared column -> reported field; unmapped legacy projections keep their name."""
    pairs: list[tuple[dict[str, str], dict[str, str]]] = [
        (projection.scoped, projection.prepared)
    ]
    for name, sheet_prepared in projection.sheet_prepared.items():
        pairs.append((projection.sheet_scoped.get(name, {}), sheet_prepared))
    labels: dict[str, str] = {}
    for scoped, prepared in pairs:
        for source, column in prepared.items():
            labels.setdefault(column, scoped.get(source, column))
    return labels


def _sheet_scope(
    projection: Projection, prepared_column: str, sheet_names: list[str]
) -> str | None:
    """Rows of the sheets that mapped this column (all sheets for a flat mapping)."""
    if not projection.sheet_prepared:
        return None
    owners = [
        name
        for name, mapping in projection.sheet_prepared.items()
        if prepared_column in mapping.values()
    ]
    if not owners or set(owners) == set(sheet_names):
        return None
    values = ", ".join("'" + name.replace("'", "''") + "'" for name in sorted(owners))
    return f'{quote(SHEET_MARKER)} IN ({values})'


def _issue(
    code: str,
    category: str,
    field: str,
    severity: str,
    count: int,
    description: str,
    suggested_correction: str,
) -> ValidationIssue:
    return ValidationIssue(
        code=code,
        category=category,
        field=field,
        severity=severity,
        count=count,
        description=description,
        suggested_correction=suggested_correction,
    )


def validate(
    extraction: ExtractionResult,
    mapping: dict[str, str],
    sheet_mappings: dict[str, dict[str, str]] | None = None,
    schema_version: int = LEGACY_SCHEMA_VERSION,
) -> ValidationResult:
    """Validate mapping completeness, values, structure and relationships."""
    validate_mappings(
        extraction, mapping, sheet_mappings, allowed_targets(schema_version)
    )
    projection = compile_projection(mapping, sheet_mappings, schema_version)
    targets = projection.scoped_targets
    labels = _labels(projection)
    # Version-0 imports keep their historical execution path: the stricter conditional and
    # integer rules only apply to the version-1 contract, never to existing imports.
    strict = schema_version >= 1

    issues: list[ValidationIssue] = []
    for target in sorted(REQUIRED_TARGET_SET):
        if target not in targets:
            issues.append(
                _issue(
                    code="REQUIRED_TARGET_MISSING",
                    category=CATEGORY_MAPPING,
                    field=target,
                    severity=BLOCKER,
                    count=1,
                    description=f"Required target '{target}' is not mapped.",
                    suggested_correction=f"Map a source column to {target}.",
                )
            )

    if strict and not set(PRODUCT_IDENTITY_TARGETS) & targets:
        dependent = sorted(targets & set(PRODUCT_DEPENDENT_TARGETS))
        if dependent:
            issues.append(
                _issue(
                    code="CONDITIONAL_TARGET_MISSING",
                    category=CATEGORY_MAPPING,
                    field=PRODUCT_IDENTITY_REQUIRED,
                    severity=BLOCKER,
                    count=1,
                    description=(
                        "A product identity is required when loading "
                        f"{', '.join(dependent)}."
                    ),
                    suggested_correction=(
                        f"Map a source column to {PRODUCT_IDENTITY_TARGETS[0]} or "
                        f"{PRODUCT_IDENTITY_TARGETS[1]}."
                    ),
                )
            )

    connection = canonical_dataset_connection(
        extraction, projection, with_sheet_marker=True
    )
    sheet_names = [sheet.name for sheet in extraction.sheets]
    try:
        present = set(dataset_columns(connection))

        for prepared_column in sorted(projection.prepared_targets):
            if prepared_column not in present:
                continue
            field = labels.get(prepared_column, prepared_column)
            required = field in REQUIRED_TARGET_SET
            scope = _sheet_scope(projection, prepared_column, sheet_names)
            empty = null_count(connection, prepared_column, scope)
            if empty:
                issues.append(
                    _issue(
                        code="NULL_VALUES",
                        category=CATEGORY_STRUCTURAL,
                        field=field,
                        severity=BLOCKER if required else WARNING,
                        count=empty,
                        description=f"{empty} value(s) missing for '{field}'.",
                        suggested_correction=f"Fill or clean missing values for '{field}'.",
                    )
                )
            invalid = invalid_count(connection, prepared_column, scope)
            if invalid:
                severity = BLOCKER if required or field == ORDER_TOTAL_TARGET else WARNING
                issues.append(
                    _issue(
                        code="INVALID_TYPE_VALUE",
                        category=CATEGORY_TYPE,
                        field=field,
                        severity=severity,
                        count=invalid,
                        description=(
                            f"{invalid} value(s) cannot be converted to the expected type "
                            f"for '{field}'."
                        ),
                        suggested_correction=f"Correct values for '{field}' before loading.",
                    )
                )

        if strict and QUANTITY in present:
            fractional = count_where(connection, non_integer_condition(QUANTITY))
            if fractional:
                issues.append(
                    _issue(
                        code="INVALID_INTEGER_VALUE",
                        category=CATEGORY_TYPE,
                        field=QUANTITY_TARGET,
                        severity=BLOCKER,
                        count=fractional,
                        description=(
                            f"{fractional} quantity value(s) are not whole numbers; "
                            "quantities must be integers."
                        ),
                        suggested_correction=(
                            "Round or correct fractional quantities before loading."
                        ),
                    )
                )

        if ORDER_KEY in present:
            order_expression = f"trim(CAST({quote(ORDER_KEY)} AS VARCHAR))"
            if ORDER_CUSTOMER_KEY in present:
                customer_expression = f"trim(CAST({quote(ORDER_CUSTOMER_KEY)} AS VARCHAR))"
            elif CUSTOMER_KEY in present:
                customer_expression = f"trim(CAST({quote(CUSTOMER_KEY)} AS VARCHAR))"
            else:
                customer_expression = "''"
            orphaned = scalar(
                connection,
                f"SELECT count(*) FROM dataset WHERE {order_expression} <> '' "
                f"AND ({customer_expression} = '' OR {customer_expression} IS NULL)",
            )
            if orphaned:
                issues.append(
                    _issue(
                        code="ORPHAN_ORDER_CUSTOMER",
                        category=CATEGORY_CONSISTENCY,
                        field=ORDER_CUSTOMER_TARGET,
                        severity=BLOCKER,
                        count=orphaned,
                        description=f"{orphaned} order row(s) have no customer identifier.",
                        suggested_correction=(
                            f"Map or fill {ORDER_CUSTOMER_TARGET} for these rows."
                        ),
                    )
                )
            duplicate_orders = scalar(
                connection,
                f"SELECT count(*) - count(DISTINCT {quote(ORDER_KEY)}) FROM dataset "
                f"WHERE {quote(ORDER_KEY)} IS NOT NULL",
            )
            if duplicate_orders:
                issues.append(
                    _issue(
                        code="DUPLICATE_ORDER_IDENTIFIERS",
                        category=CATEGORY_CONSISTENCY,
                        field=ORDER_TARGET,
                        severity=WARNING,
                        count=duplicate_orders,
                        description=f"{duplicate_orders} duplicate order identifier(s) detected.",
                        suggested_correction=(
                            "Review source rows; load will upsert on order.external_id."
                        ),
                    )
                )

            missing_customers = _missing_customer_references(connection, present)
            if missing_customers:
                issues.append(
                    _issue(
                        code="CUSTOMER_REFERENCE_NOT_FOUND",
                        category=CATEGORY_CONSISTENCY,
                        field=ORDER_CUSTOMER_TARGET,
                        severity=WARNING,
                        count=missing_customers,
                        description=(
                            f"{missing_customers} order row(s) reference a customer that "
                            "is not present in the customer sheet."
                        ),
                        suggested_correction=(
                            "Add the missing customers or correct the customer identifier."
                        ),
                    )
                )
    finally:
        connection.close()

    return ValidationResult(
        valid=all(issue.severity != BLOCKER for issue in issues), issues=issues
    )


def _missing_customer_references(connection, present: set[str]) -> int:
    """Multi-sheet referential check; only runs when order rows carry their own key."""
    if ORDER_CUSTOMER_KEY not in present or CUSTOMER_KEY not in present:
        return 0
    order = quote(ORDER_KEY)
    key = quote(ORDER_CUSTOMER_KEY)
    customer = quote(CUSTOMER_KEY)
    return scalar(
        connection,
        "SELECT count(*) FROM dataset AS o WHERE "
        f"o.{order} IS NOT NULL AND trim(CAST(o.{order} AS VARCHAR)) <> '' "
        f"AND o.{key} IS NOT NULL AND trim(CAST(o.{key} AS VARCHAR)) <> '' "
        f"AND trim(CAST(o.{key} AS VARCHAR)) NOT IN ("
        f"SELECT DISTINCT trim(CAST(c.{customer} AS VARCHAR)) FROM dataset AS c "
        f"WHERE c.{customer} IS NOT NULL "
        f"AND (c.{order} IS NULL OR trim(CAST(c.{order} AS VARCHAR)) = '')"
        ")",
    )
