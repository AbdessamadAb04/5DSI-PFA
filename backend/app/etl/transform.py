from pathlib import Path

import duckdb
import polars as pl

from app.core.config import get_settings
from app.etl.schemas import (
    ExtractionResult,
    ProfileColumn,
    ProfileResult,
    QualityIssue,
    QualityResult,
    StructureDetection,
    ValidationIssue,
    ValidationResult,
)

CANONICAL_FIELDS = {
    "customer": ["customer_id", "customer_external_id", "name", "email", "phone", "registration_date"],
    "order": ["order_id", "order_external_id", "customer_external_id", "order_date", "total_amount", "status"],
    "product": ["product_id", "product_external_id", "sku", "name", "category", "unit_price"],
    "order_item": ["quantity"],
}

ALLOWED_TARGETS = {target for targets in CANONICAL_FIELDS.values() for target in targets}
REQUIRED_TARGETS = {"customer_external_id", "order_external_id", "order_date"}
DATE_TARGETS = {"order_date", "registration_date"}
NUMERIC_TARGETS = {"total_amount", "quantity", "unit_price"}
BLOCKER = "BLOCKER"
WARNING = "WARNING"

QUALITY_FORMULA = (
    "completeness = 100 * (1 - null_cells / total_cells); "
    "uniqueness = min(100, 100 * sum(distinct_values_per_column) / total_cells); "
    "validity = 100 * (1 - invalid_mapped_cells / total_cells); "
    "consistency = 100 * (1 - duplicate_rows / rows); "
    "score = mean(completeness, uniqueness, validity, consistency)"
)


def _quote(identifier: str) -> str:
    return '"' + identifier.replace('"', '""') + '"'


def _literal(value: str) -> str:
    return "'" + value.replace("'", "''") + "'"


def _dataset_connection(extraction: ExtractionResult) -> duckdb.DuckDBPyConnection:
    paths = [sheet.parquet_path for sheet in extraction.sheets]
    if not paths:
        raise ValueError("Extraction produced no sheets")
    connection = duckdb.connect()
    path_list = ", ".join(_literal(path) for path in paths)
    connection.execute(
        f"CREATE VIEW dataset AS SELECT * FROM read_parquet([{path_list}], union_by_name = true)"
    )
    return connection


def _scalar(connection: duckdb.DuckDBPyConnection, sql: str) -> int:
    value = connection.execute(sql).fetchone()[0]
    return int(value or 0)


def _duplicate_rows(connection: duckdb.DuckDBPyConnection, columns: list[str]) -> int:
    if not columns:
        return 0
    grouping = ", ".join(_quote(column) for column in columns)
    return _scalar(
        connection,
        f"SELECT COALESCE(SUM(n - 1), 0) FROM "
        f"(SELECT count(*) AS n FROM dataset GROUP BY {grouping}) WHERE n > 1",
    )


def _infer_type(sql_type: str) -> str:
    upper = sql_type.upper()
    if any(token in upper for token in ("DATE", "TIMESTAMP")):
        return "date"
    if any(token in upper for token in ("INT", "DECIMAL", "DOUBLE", "FLOAT", "REAL", "NUMERIC", "HUGEINT")):
        return "number"
    return "string"


def suggest_mapping(column_name: str, inferred_type: str) -> list[str]:
    normalized = column_name.lower().replace("_", " ").replace("-", " ")
    rules = [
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
    ]
    matches = [target for aliases, target in rules if any(alias in normalized for alias in aliases)]
    if not matches and inferred_type == "number":
        matches.append("total_amount")
    return list(dict.fromkeys(matches))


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
    connection = _dataset_connection(extraction)
    try:
        rows = _scalar(connection, "SELECT count(*) FROM dataset")
        described = connection.execute("DESCRIBE SELECT * FROM dataset").fetchall()
        columns: list[ProfileColumn] = []
        for name, sql_type, *_ in described:
            quoted = _quote(name)
            inferred = _infer_type(sql_type)
            samples = [
                str(row[0])
                for row in connection.execute(
                    f"SELECT {quoted} FROM dataset WHERE {quoted} IS NOT NULL LIMIT 5"
                ).fetchall()
            ]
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
                    suggested_field=(suggestions[0] if (suggestions := suggest_mapping(name, inferred)) else None),
                    suggestions=suggestions,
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


def _validity_condition(column: str, target: str) -> str:
    quoted = _quote(column)
    text = f"CAST({quoted} AS VARCHAR)"
    if target in DATE_TARGETS:
        return f"(trim({text}) = '' OR try_cast({text} AS DATE) IS NULL)"
    if target in NUMERIC_TARGETS:
        return f"(trim({text}) = '' OR try_cast({text} AS DECIMAL(18, 4)) IS NULL)"
    return f"trim({text}) = ''"


def validate_mapping(mapping: dict[str, str], available_columns: set[str]) -> None:
    for source, target in mapping.items():
        if source not in available_columns:
            raise ValueError(f"Invalid mapping: source column '{source}' does not exist")
        if target not in ALLOWED_TARGETS:
            raise ValueError(f"Invalid mapping: unknown canonical field '{target}'")


def validate_extraction(extraction: ExtractionResult, mapping: dict[str, str]) -> ValidationResult:
    available_columns = {column for sheet in extraction.sheets for column in sheet.columns}
    validate_mapping(mapping, available_columns)
    reverse = {target: source for source, target in mapping.items()}
    issues: list[ValidationIssue] = []
    connection = _dataset_connection(extraction)
    try:
        for target in sorted(REQUIRED_TARGETS):
            if target not in reverse:
                issues.append(
                    ValidationIssue(
                        field=target,
                        severity=BLOCKER,
                        count=1,
                        description=f"Required canonical field '{target}' is not mapped",
                        suggested_correction=f"Map a source column to {target}",
                    )
                )

        for source, target in mapping.items():
            quoted = _quote(source)
            empty = _scalar(
                connection,
                f"SELECT count(*) FROM dataset WHERE {quoted} IS NULL OR trim(CAST({quoted} AS VARCHAR)) = ''",
            )
            if empty:
                issues.append(
                    ValidationIssue(
                        field=target,
                        severity=BLOCKER if target in REQUIRED_TARGETS else WARNING,
                        count=empty,
                        description=f"{empty} value(s) missing for '{target}'",
                        suggested_correction=f"Fill or clean missing values in column '{source}'",
                    )
                )
            invalid = _scalar(
                connection,
                f"SELECT count(*) FROM dataset WHERE {quoted} IS NOT NULL AND {_validity_condition(source, target)}",
            )
            if invalid:
                severity = BLOCKER if target in REQUIRED_TARGETS or target == "total_amount" else WARNING
                issues.append(
                    ValidationIssue(
                        field=target,
                        severity=severity,
                        count=invalid,
                        description=f"{invalid} value(s) cannot be converted to the expected type for '{target}'",
                        suggested_correction=f"Correct values in column '{source}' before loading",
                    )
                )

        customer_source = reverse.get("customer_external_id")
        order_source = reverse.get("order_external_id")
        if customer_source and order_source:
            customer = _quote(customer_source)
            order = _quote(order_source)
            orphaned = _scalar(
                connection,
                f"SELECT count(*) FROM dataset WHERE {order} IS NOT NULL "
                f"AND ({customer} IS NULL OR trim(CAST({customer} AS VARCHAR)) = '')",
            )
            if orphaned:
                issues.append(
                    ValidationIssue(
                        field="customer_external_id",
                        severity=BLOCKER,
                        count=orphaned,
                        description=f"{orphaned} order row(s) have no customer identifier",
                        suggested_correction="Map or fill customer_external_id for these rows",
                    )
                )
            duplicate_orders = _scalar(
                connection,
                f"SELECT count(*) - count(DISTINCT {order}) FROM dataset WHERE {order} IS NOT NULL",
            )
            if duplicate_orders:
                issues.append(
                    ValidationIssue(
                        field="order_external_id",
                        severity=WARNING,
                        count=duplicate_orders,
                        description=f"{duplicate_orders} duplicate order identifier(s) detected",
                        suggested_correction="Review source rows; load will upsert on order_external_id",
                    )
                )
        return ValidationResult(
            valid=all(issue.severity != BLOCKER for issue in issues), issues=issues
        )
    finally:
        connection.close()


def compute_quality(import_id: str, extraction: ExtractionResult, mapping: dict[str, str]) -> QualityResult:
    available_columns = {column for sheet in extraction.sheets for column in sheet.columns}
    validate_mapping(mapping, available_columns)
    connection = _dataset_connection(extraction)
    try:
        rows = _scalar(connection, "SELECT count(*) FROM dataset")
        described = connection.execute("DESCRIBE SELECT * FROM dataset").fetchall()
        total_cells = rows * len(described)
        null_cells = sum(
            _scalar(connection, f"SELECT count(*) - count({_quote(name)}) FROM dataset")
            for name, *_ in described
        )
        distinct_cells = sum(
            _scalar(connection, f"SELECT count(DISTINCT {_quote(name)}) FROM dataset")
            for name, *_ in described
        )
        invalid_cells = sum(
            _scalar(
                connection,
                f"SELECT count(*) FROM dataset WHERE {_quote(source)} IS NOT NULL "
                f"AND {_validity_condition(source, target)}",
            )
            for source, target in mapping.items()
            if source in {name for name, *_ in described}
        )
        duplicates = _duplicate_rows(connection, [name for name, *_ in described])
        completeness = round(100 * (1 - null_cells / max(total_cells, 1)), 2)
        uniqueness = round(min(100, 100 * distinct_cells / max(total_cells, 1)), 2)
        validity = round(100 * (1 - invalid_cells / max(total_cells, 1)), 2)
        consistency = round(100 * (1 - duplicates / max(rows, 1)), 2)
        score = round((completeness + uniqueness + validity + consistency) / 4, 2)
        issues: list[QualityIssue] = []
        if completeness < 90:
            issues.append(QualityIssue(dimension="completeness", severity=WARNING, count=null_cells, description="Missing values detected", suggested_correction="Fill missing cells in the source file or map a different column"))
        if uniqueness < 95:
            issues.append(QualityIssue(dimension="uniqueness", severity=WARNING, count=max(total_cells - distinct_cells, 0), description="Repeated values detected", suggested_correction="Review repeated values before persistence"))
        if validity < 90:
            issues.append(QualityIssue(dimension="validity", severity=WARNING, count=invalid_cells, description="Invalid values detected in mapped columns", suggested_correction="Correct invalid values before persistence"))
        if consistency < 95:
            issues.append(QualityIssue(dimension="consistency", severity=WARNING, count=duplicates, description="Duplicate rows detected", suggested_correction="Review duplicate rows; load will deduplicate by canonical key"))
        for target in sorted(REQUIRED_TARGETS):
            if target not in mapping.values():
                issues.append(QualityIssue(dimension="validity", severity=BLOCKER, count=1, description=f"Required field '{target}' is not mapped", suggested_correction=f"Map a source column to {target}"))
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


def _clean_frame(frame: pl.DataFrame, mapping: dict[str, str]) -> pl.DataFrame:
    expressions = []
    for column in frame.columns:
        target = mapping.get(column)
        dtype = frame.schema[column]
        if target in DATE_TARGETS and dtype == pl.String:
            expressions.append(
                pl.col(column).str.strptime(pl.Date, format="%Y-%m-%d", strict=False).alias(column)
            )
        elif target in NUMERIC_TARGETS and dtype == pl.String:
            expressions.append(pl.col(column).cast(pl.Float64, strict=False).alias(column))
        elif dtype == pl.String:
            expressions.append(
                pl.col(column).cast(pl.Utf8).str.strip_chars().replace("", None).alias(column)
            )
        else:
            expressions.append(pl.col(column))
    return frame.with_columns(expressions).unique()


def prepare_dataset(extraction: ExtractionResult, mapping: dict[str, str]) -> dict[str, str]:
    root = Path(get_settings().storage_root)
    validated_root = root / "validated" / extraction.import_id
    prepared_root = root / "prepared" / extraction.import_id
    validated_root.mkdir(parents=True, exist_ok=True)
    prepared_root.mkdir(parents=True, exist_ok=True)
    for sheet in extraction.sheets:
        filename = Path(sheet.parquet_path).name
        frame = pl.read_parquet(sheet.parquet_path)
        frame.write_parquet(validated_root / filename)
        _clean_frame(frame, mapping).write_parquet(prepared_root / filename)
    return {"validated": str(validated_root), "prepared": str(prepared_root)}
