"""Canonical load: prepared columns -> Customer / Order / Product / OrderItem.

Prepared columns come from the compiled mapping projection. Version-0 mappings keep their
historical prepared columns (including a single ``unit_price`` that fed both the product
and the order-item price); version-1 mappings use distinct ``product_unit_price`` and
``quantity``/``unit_price`` columns plus ``order_customer_external_id`` for multi-sheet
order rows.
"""

from datetime import date
from decimal import Decimal, InvalidOperation
from pathlib import Path

import polars as pl
from sqlalchemy import Connection
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.etl.canonical_schema import LEGACY_SCHEMA_VERSION
from app.etl.schemas import ExtractionResult
from app.etl.transform import prepare_dataset
from app.modules import Customer, Order, OrderItem, Product

CUSTOMER_CONFLICT = ["workspace_id", "external_id"]
PRODUCT_CONFLICT = ["workspace_id", "external_id"]
ORDER_CONFLICT = ["workspace_id", "external_id"]
ORDER_ITEM_CONFLICT = ["order_id", "product_id"]

CUSTOMER_KEY = "customer_external_id"
ORDER_KEY = "order_external_id"
ORDER_CUSTOMER_KEY = "order_customer_external_id"
ORDER_DATE = "order_date"
PRODUCT_KEY = "product_external_id"


def _text(value: object) -> str | None:
    if value is None:
        return None
    cleaned = " ".join(str(value).strip().split())
    return cleaned or None


def _date(value: object) -> date:
    text = _text(value)
    if not text:
        raise ValueError("Order date cannot be empty")
    try:
        return date.fromisoformat(text[:10])
    except ValueError as exc:
        raise ValueError(f"Invalid order date: {text}") from exc


def _optional_date(value: object) -> date | None:
    """Optional date: an unparseable value is a validation warning, not a load failure."""
    text = _text(value)
    if not text:
        return None
    try:
        return date.fromisoformat(text[:10])
    except ValueError:
        return None


def _decimal(value: object) -> Decimal:
    text = _text(value) or "0"
    try:
        return Decimal(text)
    except InvalidOperation as exc:
        raise ValueError(f"Invalid decimal value: {text}") from exc


def _integer(value: object) -> int:
    text = _text(value) or "1"
    try:
        return int(float(text))
    except ValueError as exc:
        raise ValueError(f"Invalid integer value: {text}") from exc


def _upsert(
    connection: Connection,
    model,
    rows: list[dict],
    conflict_columns: list[str],
    update_columns: list[str],
) -> list[str]:
    if not rows:
        return []
    statement = insert(model).values(rows)
    statement = statement.on_conflict_do_update(
        index_elements=conflict_columns,
        set_={column: getattr(statement.excluded, column) for column in update_columns},
    )
    return list(connection.execute(statement.returning(model.id)).scalars())


def _read_prepared(extraction: ExtractionResult, prepared_root: str) -> pl.DataFrame:
    root = Path(prepared_root)
    frames = [pl.read_parquet(root / Path(sheet.parquet_path).name) for sheet in extraction.sheets]
    if not frames:
        raise ValueError("No prepared dataset found")
    return pl.concat(frames, how="diagonal_relaxed")


def _merge_customer_rows(frame: pl.DataFrame, workspace_id: str) -> list[dict]:
    """Deduplicate customers by external_id while preserving non-null sheet attributes."""
    rows: dict[str, dict] = {}
    for row in frame.iter_rows(named=True):
        external_id = _text(row["external_id"])
        if not external_id:
            continue
        candidate = {
            "workspace_id": workspace_id,
            "external_id": external_id,
            "name": _text(row.get("name")),
            "email": _text(row.get("email")),
            "phone": _text(row.get("phone")),
            "registration_date": _optional_date(row.get("registration_date")),
        }
        existing = rows.get(external_id)
        if existing is None:
            rows[external_id] = candidate
            continue
        for field in ("name", "email", "phone", "registration_date"):
            if existing[field] is None and candidate[field] is not None:
                existing[field] = candidate[field]
    return list(rows.values())


def load_canonical(
    db: Session,
    workspace_id: str,
    extraction: ExtractionResult,
    mapping: dict[str, str],
    prepared_root: str,
    sheet_mappings: dict[str, dict[str, str]] | None = None,
    schema_version: int = LEGACY_SCHEMA_VERSION,
) -> dict[str, int]:
    del schema_version  # the prepared dataset already carries the projected columns
    frame = _read_prepared(extraction, prepared_root)
    present = set(frame.columns)

    def column(*candidates: str) -> str | None:
        return next((name for name in candidates if name in present), None)

    customer_key = column(CUSTOMER_KEY)
    order_key = column(ORDER_KEY)
    order_date = column(ORDER_DATE)
    order_customer_key = column(ORDER_CUSTOMER_KEY)
    if not customer_key and not order_customer_key:
        raise ValueError(
            "customer_external_id or order_customer_external_id must be mapped"
        )
    if not order_key or not order_date:
        raise ValueError("order_external_id and order_date must be mapped")

    counts = {
        "customers": 0,
        "orders": 0,
        "order_items": 0,
        "products": 0,
        "orders_skipped": 0,
        "order_items_skipped": 0,
    }
    try:
        identity_columns = [name for name in (customer_key, order_customer_key) if name]
        customer_source = frame.select(
            pl.coalesce([pl.col(name) for name in identity_columns]).alias("external_id"),
            *[
                pl.col(target).alias(target)
                for target in ("name", "email", "phone", "registration_date")
                if column(target)
            ],
        )
        customer_rows = _merge_customer_rows(customer_source, workspace_id)
        customer_ids = _upsert(
            db.connection(),
            Customer,
            customer_rows,
            CUSTOMER_CONFLICT,
            ["name", "email", "phone", "registration_date"],
        )
        counts["customers"] = len(customer_ids)
        customer_by_key = {
            row["external_id"]: customer_id for row, customer_id in zip(customer_rows, customer_ids)
        }

        order_customer_column = order_customer_key or customer_key
        order_source = frame.select(
            pl.col(order_key).alias("external_id"),
            pl.col(order_customer_column).alias("customer_external_id"),
            pl.col(order_date).alias("order_date"),
            *([pl.col("total_amount").alias("total_amount")] if column("total_amount") else []),
            *([pl.col("status").alias("status")] if column("status") else []),
        )
        order_rows = []
        for row in order_source.iter_rows(named=True):
            external_id = _text(row["external_id"])
            customer_external = _text(row["customer_external_id"])
            if not external_id or not customer_external:
                counts["orders_skipped"] += 1
                continue
            if customer_external not in customer_by_key:
                counts["orders_skipped"] += 1
                continue
            if any(order["external_id"] == external_id for order in order_rows):
                continue
            order_rows.append(
                {
                    "workspace_id": workspace_id,
                    "customer_id": customer_by_key[customer_external],
                    "external_id": external_id,
                    "order_date": _date(row["order_date"]),
                    "total_amount": _decimal(row.get("total_amount")),
                    "status": _text(row.get("status")) or "COMPLETED",
                }
            )
        order_ids = _upsert(
            db.connection(),
            Order,
            order_rows,
            ORDER_CONFLICT,
            ["customer_id", "order_date", "total_amount", "status"],
        )
        counts["orders"] = len(order_ids)
        order_by_key = {row["external_id"]: order_id for row, order_id in zip(order_rows, order_ids)}

        product_key = column(PRODUCT_KEY) or column("sku")
        product_price_column = column("product_unit_price", "unit_price")
        product_by_key: dict[str, str] = {}
        if product_key and product_key in frame.columns:
            product_source = frame.select(
                pl.col(product_key).alias("external_id"),
                *[
                    pl.col(target).alias(target)
                    for target in ("sku", "product_name", "category")
                    if column(target)
                ],
            )
            product_rows = []
            for row in product_source.iter_rows(named=True):
                external_id = _text(row["external_id"])
                if not external_id or any(item["external_id"] == external_id for item in product_rows):
                    continue
                product_rows.append(
                    {
                        "workspace_id": workspace_id,
                        "external_id": external_id,
                        "sku": _text(row.get("sku")),
                        "name": _text(row.get("product_name")),
                        "category": _text(row.get("category")),
                        "unit_price": None,
                    }
                )
            # Prices are read per row: the first non-empty value for a product wins.
            if product_price_column:
                prices: dict[str, Decimal] = {}
                for row in frame.select(
                    pl.col(product_key).alias("external_id"),
                    pl.col(product_price_column).alias("price"),
                ).iter_rows(named=True):
                    external_id = _text(row["external_id"])
                    if not external_id or external_id in prices:
                        continue
                    if row.get("price") is None:
                        continue
                    prices[external_id] = _decimal(row["price"])
                for product_row in product_rows:
                    product_row["unit_price"] = prices.get(product_row["external_id"])
            product_ids = _upsert(
                db.connection(),
                Product,
                product_rows,
                PRODUCT_CONFLICT,
                ["sku", "name", "category", "unit_price"],
            )
            counts["products"] = len(product_ids)
            product_by_key = {
                row["external_id"]: product_id for row, product_id in zip(product_rows, product_ids)
            }

        if product_by_key:
            quantity_column = column("quantity")
            unit_price_column = column("unit_price")
            item_rows: dict[tuple[str, str], dict] = {}
            for row in frame.iter_rows(named=True):
                order_external = _text(row.get(order_key))
                product_external = _text(row.get(product_key))
                if not order_external or not product_external:
                    counts["order_items_skipped"] += 1
                    continue
                order_id = order_by_key.get(order_external)
                product_id = product_by_key.get(product_external)
                if not order_id or not product_id:
                    counts["order_items_skipped"] += 1
                    continue
                quantity = (
                    _integer(row[quantity_column])
                    if quantity_column and row.get(quantity_column) is not None
                    else 1
                )
                unit_price = (
                    _decimal(row[unit_price_column])
                    if unit_price_column and row.get(unit_price_column) is not None
                    else Decimal("0")
                )
                key = (order_id, product_id)
                existing = item_rows.setdefault(
                    key,
                    {
                        "workspace_id": workspace_id,
                        "order_id": order_id,
                        "product_id": product_id,
                        "quantity": 0,
                        "unit_price": unit_price,
                        "line_total": Decimal("0"),
                    },
                )
                existing["quantity"] += quantity
                existing["line_total"] += unit_price * quantity
            _upsert(
                db.connection(),
                OrderItem,
                list(item_rows.values()),
                ORDER_ITEM_CONFLICT,
                ["quantity", "unit_price", "line_total"],
            )
            counts["order_items"] = len(item_rows)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return counts


def load_from_source(
    db: Session,
    workspace_id: str,
    extraction: ExtractionResult,
    mapping: dict[str, str],
    sheet_mappings: dict[str, dict[str, str]] | None = None,
    schema_version: int = LEGACY_SCHEMA_VERSION,
) -> dict[str, int]:
    artifacts = prepare_dataset(extraction, mapping, sheet_mappings, schema_version)
    return load_canonical(
        db,
        workspace_id,
        extraction,
        mapping,
        artifacts["prepared"],
        sheet_mappings,
        schema_version,
    )
