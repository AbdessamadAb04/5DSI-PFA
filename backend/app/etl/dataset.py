"""DuckDB access over staged/prepared parquet for profiling, validation and quality.

Leaf helpers: no database, no application state. The dataset view is either the raw
staging files (profiling) or the canonical projection of them (validation/quality).
"""

from typing import Any

import duckdb

from app.etl.canonical import Projection
from app.etl.canonical_schema import DATE_FORMATS, prepared_type
from app.etl.schemas import ExtractionResult

BLOCKER = "BLOCKER"
WARNING = "WARNING"


def quote(identifier: str) -> str:
    return '"' + identifier.replace('"', '""') + '"'


def literal(value: str) -> str:
    return "'" + value.replace("'", "''") + "'"


def dataset_connection(extraction: ExtractionResult) -> duckdb.DuckDBPyConnection:
    paths = [sheet.parquet_path for sheet in extraction.sheets]
    if not paths:
        raise ValueError("Extraction produced no sheets")
    connection = duckdb.connect()
    path_list = ", ".join(literal(path) for path in paths)
    connection.execute(
        f"CREATE VIEW dataset AS SELECT * FROM read_parquet([{path_list}], union_by_name = true)"
    )
    return connection


SHEET_MARKER = "__nextlytics_sheet"


def canonical_dataset_connection(
    extraction: ExtractionResult,
    projection: Projection,
    *,
    with_sheet_marker: bool = False,
) -> duckdb.DuckDBPyConnection:
    connection = duckdb.connect()
    parts: list[str] = []
    for sheet in extraction.sheets:
        effective = projection.sheet_prepared_mapping(sheet.name)
        available = set(sheet.columns)
        select_items = [
            f"{quote(source)} AS {quote(target)}"
            if source in available
            else f"NULL AS {quote(target)}"
            for source, target in effective.items()
        ]
        if with_sheet_marker:
            select_items.append(f"{literal(sheet.name)} AS {quote(SHEET_MARKER)}")
        projection_sql = ", ".join(select_items) if select_items else "*"
        parts.append(
            f"SELECT {projection_sql} FROM read_parquet({literal(sheet.parquet_path)})"
        )
    if not parts:
        raise ValueError("Extraction produced no sheets")
    if len(parts) == 1:
        connection.execute(f"CREATE VIEW dataset AS {parts[0]}")
    else:
        connection.execute("CREATE VIEW dataset AS " + " UNION ALL BY NAME ".join(parts))
    return connection


def scalar(connection: duckdb.DuckDBPyConnection, sql: str) -> int:
    value = connection.execute(sql).fetchone()[0]
    return int(value or 0)


def duplicate_rows(connection: duckdb.DuckDBPyConnection, columns: list[str]) -> int:
    if not columns:
        return 0
    grouping = ", ".join(quote(column) for column in columns)
    return scalar(
        connection,
        f"SELECT COALESCE(SUM(n - 1), 0) FROM "
        f"(SELECT count(*) AS n FROM dataset GROUP BY {grouping}) WHERE n > 1",
    )


def duplicate_keys(
    connection: duckdb.DuckDBPyConnection, key: list[str]
) -> tuple[int, int]:
    """Return (keyed_rows, duplicate_keys) for the business key, comparing trimmed text."""
    if not key:
        return 0, 0
    values = [f"trim(CAST({quote(column)} AS VARCHAR))" for column in key]
    present = " AND ".join(f"{value} <> ''" for value in values)
    keyed = f"SELECT {', '.join(f'{value} AS k{i}' for i, value in enumerate(values))} FROM dataset WHERE {present}"
    keyed_rows = scalar(connection, f"SELECT count(*) FROM ({keyed})")
    distinct_keys = scalar(connection, f"SELECT count(*) FROM (SELECT DISTINCT * FROM ({keyed}))")
    return keyed_rows, keyed_rows - distinct_keys


def infer_type(sql_type: str) -> str:
    upper = sql_type.upper()
    if any(token in upper for token in ("DATE", "TIMESTAMP")):
        return "date"
    if any(
        token in upper
        for token in ("INT", "DECIMAL", "DOUBLE", "FLOAT", "REAL", "NUMERIC", "HUGEINT")
    ):
        return "number"
    return "string"


def validity_condition(column: str) -> str:
    """SQL predicate that is true when a non-empty value cannot be converted."""
    quoted = quote(column)
    text = f"CAST({quoted} AS VARCHAR)"
    column_type = prepared_type(column)
    if column_type == "date":
        formats = ", ".join(literal(date_format) for date_format in DATE_FORMATS)
        return (
            f"(trim({text}) = '' OR (try_cast({text} AS DATE) IS NULL "
            f"AND try_strptime(trim({text}), [{formats}]) IS NULL))"
        )
    if column_type in ("decimal", "integer"):
        return f"(trim({text}) = '' OR try_cast({text} AS DECIMAL(18, 4)) IS NULL)"
    return f"trim({text}) = ''"


def non_integer_condition(column: str) -> str:
    """SQL predicate matching non-empty values that are not whole numbers."""
    text = f"CAST({quote(column)} AS VARCHAR)"
    return (
        f"(trim({text}) <> '' AND try_cast({text} AS DOUBLE) IS NOT NULL "
        f"AND try_cast({text} AS DOUBLE) <> floor(try_cast({text} AS DOUBLE)))"
    )


def columns(connection: duckdb.DuckDBPyConnection) -> list[str]:
    return [row[0] for row in connection.execute("DESCRIBE SELECT * FROM dataset").fetchall()]


def _scoped(where: str | None, condition: str) -> str:
    return f"({where}) AND ({condition})" if where else condition


def null_count(
    connection: duckdb.DuckDBPyConnection, column: str, where: str | None = None
) -> int:
    condition = (
        f"{quote(column)} IS NULL OR trim(CAST({quote(column)} AS VARCHAR)) = ''"
    )
    return scalar(
        connection,
        f"SELECT count(*) FROM dataset WHERE {_scoped(where, condition)}",
    )


def row_count(connection: duckdb.DuckDBPyConnection) -> int:
    return scalar(connection, "SELECT count(*) FROM dataset")


def invalid_count(
    connection: duckdb.DuckDBPyConnection, column: str, where: str | None = None
) -> int:
    condition = f"{quote(column)} IS NOT NULL AND {validity_condition(column)}"
    return scalar(
        connection,
        f"SELECT count(*) FROM dataset WHERE {_scoped(where, condition)}",
    )


def sample_values(
    connection: duckdb.DuckDBPyConnection, column: str, limit: int = 5
) -> list[str]:
    quoted = quote(column)
    return [
        str(row[0])
        for row in connection.execute(
            f"SELECT {quoted} FROM dataset WHERE {quoted} IS NOT NULL LIMIT {int(limit)}"
        ).fetchall()
    ]


def describe(connection: duckdb.DuckDBPyConnection) -> list[tuple[str, str]]:
    return [
        (row[0], row[1])
        for row in connection.execute("DESCRIBE SELECT * FROM dataset").fetchall()
    ]


def count_where(connection: duckdb.DuckDBPyConnection, condition: str) -> int:
    return scalar(connection, f"SELECT count(*) FROM dataset WHERE {condition}")


def fetch_scalar(connection: duckdb.DuckDBPyConnection, sql: str) -> Any:
    return connection.execute(sql).fetchone()[0]
