from datetime import date
from decimal import Decimal, InvalidOperation
from pathlib import Path

import polars as pl
from sqlalchemy import Connection
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.etl.schemas import ExtractionResult
from app.etl.transform import prepare_dataset
from app.modules import Customer, Order, OrderItem, Product

CUSTOMER_CONFLICT = ["workspace_id", "external_id"]
PRODUCT_CONFLICT = ["workspace_id", "external_id"]
ORDER_CONFLICT = ["workspace_id", "external_id"]
ORDER_ITEM_CONFLICT = ["order_id", "product_id"]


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


def _unique_rows(frame: pl.DataFrame, columns: list[str], builder) -> list[dict]:
    rows: dict[str, dict] = {}
    for row in frame.select(columns).iter_rows(named=True):
        key = str(builder(row)[columns[0]])
        if key not in rows:
            rows[key] = builder(row)
    return list(rows.values())


def load_canonical(
    db: Session,
    workspace_id: str,
    extraction: ExtractionResult,
    mapping: dict[str, str],
    prepared_root: str,
) -> dict[str, int]:
    frame = _read_prepared(extraction, prepared_root)
    reverse = {target: source for source, target in mapping.items()}

    def column(target: str) -> str | None:
        return reverse.get(target)

    customer_key = column("customer_external_id")
    order_key = column("order_external_id")
    order_date = column("order_date")
    if not customer_key or not order_key or not order_date:
        raise ValueError("customer_external_id, order_external_id and order_date must be mapped")

    counts = {"customers": 0, "orders": 0, "order_items": 0, "products": 0}
    try:
        customer_source = frame.select(
            pl.col(customer_key).alias("external_id"),
            *[
                pl.col(column(target)).alias(target)
                for target in ("name", "email", "phone", "registration_date")
                if column(target) and column(target) in frame.columns
            ],
        )
        customer_rows = _unique_rows(
            customer_source,
            customer_source.columns,
            lambda row: {
                "workspace_id": workspace_id,
                "external_id": _text(row["external_id"]),
                "name": _text(row.get("name")),
                "email": _text(row.get("email")),
                "phone": _text(row.get("phone")),
                "registration_date": None,
            },
        )
        customer_rows = [row for row in customer_rows if row["external_id"]]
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

        order_columns = ["external_id", "customer_external_id", "order_date", "total_amount"]
        order_source = frame.select(
            pl.col(order_key).alias("external_id"),
            pl.col(customer_key).alias("customer_external_id"),
            pl.col(order_date).alias("order_date"),
            *([pl.col(column("total_amount")).alias("total_amount")] if column("total_amount") else []),
            *([pl.col(column("status")).alias("status")] if column("status") else []),
        )
        order_rows = []
        for row in order_source.iter_rows(named=True):
            external_id = _text(row["external_id"])
            customer_external = _text(row["customer_external_id"])
            if not external_id or not customer_external:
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

        product_key = column("product_external_id") or column("sku")
        product_by_key: dict[str, str] = {}
        if product_key and product_key in frame.columns:
            product_source = frame.select(
                pl.col(product_key).alias("external_id"),
                *[
                    pl.col(column(target)).alias(target)
                    for target in ("sku", "name", "category", "unit_price")
                    if column(target) and column(target) in frame.columns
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
                        "name": _text(row.get("name")),
                        "category": _text(row.get("category")),
                        "unit_price": _decimal(row["unit_price"]) if row.get("unit_price") is not None else None,
                    }
                )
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
                    continue
                order_id = order_by_key.get(order_external)
                product_id = product_by_key.get(product_external)
                if not order_id or not product_id:
                    continue
                quantity = _integer(row[quantity_column]) if quantity_column and row.get(quantity_column) is not None else 1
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
) -> dict[str, int]:
    artifacts = prepare_dataset(extraction, mapping)
    return load_canonical(db, workspace_id, extraction, mapping, artifacts["prepared"])
