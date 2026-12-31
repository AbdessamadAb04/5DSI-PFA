"""Row-level integrity checks over a canonical DuckDB dataset.

The helpers work on the view built by ``canonical_dataset_connection``. They classify
each source row into the v0 quality categories and produce issues with source-row
references. No ORM access.
"""

from pathlib import Path

import polars as pl

from app.etl.canonical_schema import (
    CUSTOMER_KEY,
    ORDER_CUSTOMER_KEY,
    ORDER_KEY,
    PREPARED_REQUIRED_COLUMNS,
    QUANTITY,
    prepared_type,
    DATE_FORMATS,
)
from app.etl.dataset import BLOCKER, SHEET_MARKER, WARNING, literal, quote, validity_condition
from app.etl.schemas import QualityClassification, QualityGate, QualityIssue, QualityRowRef

RULE_SET_VERSION = "v0.1"

REQUIRED_MISSING = "REQUIRED_ATTRIBUTE_MISSING"
INVALID_REQUIRED = "REQUIRED_ATTRIBUTE_INVALID"
INVALID_OPTIONAL = "OPTIONAL_ATTRIBUTE_INVALID"
IDENTIFIER_MISSING = "IDENTIFIER_MISSING"
IDENTIFIER_DUPLICATE = "DUPLICATE_BUSINESS_IDENTIFIER"
ORPHAN_CUSTOMER = "ORPHAN_ORDER_CUSTOMER"
ORPHAN_ORDER = "ORPHAN_ITEM_ORDER"
ORPHAN_PRODUCT = "ORPHAN_ITEM_PRODUCT"
DUPLICATE_ROW = "DUPLICATE_SOURCE_ROW"

BLOCKING_CODES = frozenset(
    {
        REQUIRED_MISSING,
        INVALID_REQUIRED,
        IDENTIFIER_MISSING,
        ORPHAN_CUSTOMER,
        ORPHAN_ORDER,
        ORPHAN_PRODUCT,
    }
)
DUPLICATE_CODES = frozenset({IDENTIFIER_DUPLICATE, DUPLICATE_ROW})

_FIELD_LABELS = {
    REQUIRED_MISSING: "dataset.required",
    INVALID_REQUIRED: "dataset.required",
    INVALID_OPTIONAL: "dataset.optional",
    IDENTIFIER_MISSING: "dataset.identifier",
    IDENTIFIER_DUPLICATE: "dataset.identifier",
    ORPHAN_CUSTOMER: "order.customer_external_id",
    ORPHAN_ORDER: "order_item.order_external_id",
    ORPHAN_PRODUCT: "order_item.product_external_id",
    DUPLICATE_ROW: "dataset.row",
}

_DESCRIPTIONS = {
    REQUIRED_MISSING: "Required attribute is missing.",
    INVALID_REQUIRED: "Required attribute has an unusable value.",
    INVALID_OPTIONAL: "Optional attribute has an unusable value.",
    IDENTIFIER_MISSING: "A required identifier is missing.",
    IDENTIFIER_DUPLICATE: "Business identifier is repeated in the source.",
    ORPHAN_CUSTOMER: "Order references no customer.",
    ORPHAN_ORDER: "Order item references no order.",
    ORPHAN_PRODUCT: "Order item references no product.",
    DUPLICATE_ROW: "Source row is duplicated.",
}

_CORRECTIONS = {
    REQUIRED_MISSING: "Fill the required value in the source file or remap the column.",
    INVALID_REQUIRED: "Correct the unusable value before integration.",
    INVALID_OPTIONAL: "Review the value; it can be persisted as missing if allowed.",
    IDENTIFIER_MISSING: "Fill the identifier; it cannot be invented during integration.",
    IDENTIFIER_DUPLICATE: "Review repeated identifiers; load will upsert on them.",
    ORPHAN_CUSTOMER: "Add the customer or correct the customer identifier.",
    ORPHAN_ORDER: "Add the order or correct the order identifier.",
    ORPHAN_PRODUCT: "Add the product or correct the product identifier.",
    DUPLICATE_ROW: "Review duplicate source rows; load will deduplicate by canonical key.",
}


def _blank(column: str) -> str:
    q = quote(column)
    return f"({q} IS NULL OR trim(CAST({q} AS VARCHAR)) = '')"


def _not_blank(column: str) -> str:
    return f"NOT {_blank(column)}"


def _available_columns(connection) -> set[str]:
    return {row[0] for row in connection.execute("DESCRIBE SELECT * FROM dataset").fetchall()}


def _classification_query(connection, projection) -> tuple[str, list[str]]:
    present = set(projection.prepared_targets) & _available_columns(connection)
    required = sorted(PREPARED_REQUIRED_COLUMNS & present)
    optional = sorted(present - PREPARED_REQUIRED_COLUMNS)

    def combined(columns: list[str], *, invalid: bool) -> str:
        if not columns:
            return "false"
        parts = [
            f"({quote(column)} IS NOT NULL AND {validity_condition(column)})"
            if invalid
            else _blank(column)
            for column in columns
        ]
        return " OR ".join(parts)

    key_columns = [column for column in (ORDER_KEY, CUSTOMER_KEY) if column in present]
    if not key_columns:
        key_columns = [column for column in (ORDER_CUSTOMER_KEY,) if column in present]
    key_sql = " || '|' || ".join(
        f"trim(CAST({quote(column)} AS VARCHAR))" for column in key_columns
    ) if key_columns else "''"

    all_columns = sorted(present)
    partition = ", ".join(quote(column) for column in all_columns) if all_columns else "1"
    sheet = quote(SHEET_MARKER) if SHEET_MARKER in _available_columns(connection) else "NULL"

    customer_key = ORDER_CUSTOMER_KEY if ORDER_CUSTOMER_KEY in present else CUSTOMER_KEY
    product_key = "product_external_id"
    orphan_customer = (
        f"({_not_blank(ORDER_KEY)} AND {_blank(customer_key)})"
        if ORDER_KEY in present and customer_key in present
        else "false"
    )
    orphan_order = (
        f"({_not_blank(product_key)} AND {_blank(ORDER_KEY)})"
        if ORDER_KEY in present and product_key in present
        else "false"
    )
    orphan_product = (
        f"({_not_blank(product_key)} AND {_blank(customer_key)})"
        if customer_key in present and product_key in present
        else "false"
    )

    flags: list[tuple[str, str]] = [
        (REQUIRED_MISSING, combined(required, invalid=False)),
        (INVALID_REQUIRED, combined(required, invalid=True)),
        (INVALID_OPTIONAL, combined(optional, invalid=True)),
        (IDENTIFIER_MISSING, " OR ".join(_blank(c) for c in key_columns) if key_columns else "true"),
        (IDENTIFIER_DUPLICATE, f"count(*) OVER (PARTITION BY {key_sql}) > 1 AND {key_sql} <> ''"),
        (ORPHAN_CUSTOMER, orphan_customer),
        (ORPHAN_ORDER, orphan_order),
        (ORPHAN_PRODUCT, orphan_product),
        (DUPLICATE_ROW, f"count(*) OVER (PARTITION BY {partition}) > 1"),
    ]
    flag_sql = ", ".join(
        f"CASE WHEN ({condition}) THEN TRUE ELSE FALSE END AS {quote(code)}"
        for code, condition in flags
    )
    sql = (
        "WITH base AS ("
        f"SELECT row_number() OVER () AS __dq_row, {sheet} AS __dq_sheet, "
        f"{key_sql} AS __dq_key, * FROM dataset"
        ") SELECT __dq_row, __dq_sheet, __dq_key, " + flag_sql + " FROM base"
    )
    return sql, [code for code, _ in flags]


def assess_rows(
    connection,
    projection,
    *,
    storage_root: str | Path | None = None,
    workspace_id: str | None = None,
    import_id: str | None = None,
    attempt: int = 0,
) -> tuple[QualityClassification, list[QualityIssue], QualityGate, str | None]:
    """Classify rows, build issue details and write rejected rows to Parquet."""
    sql, codes = _classification_query(connection, projection)
    rows = connection.execute(f"SELECT * FROM ({sql}) ORDER BY __dq_row").fetchall()
    names = [description[0] for description in connection.description]
    records = [dict(zip(names, row)) for row in rows]

    classification = QualityClassification(total_rows=len(records))
    references: dict[str, list[QualityRowRef]] = {code: [] for code in codes}
    for record in records:
        active = [code for code in codes if record.get(code)]
        blocking = [code for code in active if code in BLOCKING_CODES]
        if blocking:
            classification.rejected += 1
        elif any(code in DUPLICATE_CODES for code in active):
            classification.duplicate_already_processed += 1
        elif active:
            classification.warning += 1
        else:
            classification.valid += 1
        for code in active:
            if len(references[code]) < 3:
                references[code].append(
                    QualityRowRef(
                        sheet=record.get("__dq_sheet"),
                        row_number=int(record["__dq_row"]) if record.get("__dq_row") else None,
                        external_id=record.get("__dq_key") or None,
                    )
                )

    issues: list[QualityIssue] = []
    for code in codes:
        count = sum(1 for record in records if record.get(code))
        if not count:
            continue
        issues.append(
            QualityIssue(
                dimension="integrity",
                severity=BLOCKER if code in BLOCKING_CODES else WARNING,
                count=count,
                description=_DESCRIPTIONS[code],
                suggested_correction=_CORRECTIONS[code],
                code=code,
                entity="dataset",
                field=_FIELD_LABELS.get(code),
                row_refs=references[code],
            )
        )

    usable = classification.valid + classification.warning + classification.duplicate_already_processed
    gate = QualityGate(
        can_proceed=bool(usable),
        blocking_codes=sorted(
            {code for code in codes if any(record.get(code) for record in records)} & BLOCKING_CODES
        ),
    )

    rejected_path: str | None = None
    rejected = [record for record in records if any(record.get(code) for code in BLOCKING_CODES)]
    if rejected and import_id and workspace_id:
        root = Path(storage_root) if storage_root else Path("storage")
        target = root / "rejected" / workspace_id / import_id / f"attempt-{int(attempt)}.parquet"
        target.parent.mkdir(parents=True, exist_ok=True)
        payload = [
            {
                "__dq_row": int(record["__dq_row"]),
                "__dq_sheet": record.get("__dq_sheet") or "",
                "__dq_key": record.get("__dq_key") or "",
                **{code: int(bool(record.get(code))) for code in codes},
            }
            for record in rejected
        ]
        pl.DataFrame(payload).write_parquet(target)
        rejected_path = str(target)
    return classification, issues, gate, rejected_path
