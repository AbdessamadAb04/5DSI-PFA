from datetime import datetime
from decimal import Decimal, InvalidOperation
from sqlalchemy.orm import Session
import pandas as pd
from app.modules.data_ingestion.data_profiling.column_profiling.profiling import read_tabular
from app.modules import (
    ImportBatch, SourceFile, MappingConfig, Customer, Order, Product, OrderItem,
)
from app.shared.enums.import_status import ImportStatus


def clean_value(value):
    if pd.isna(value):
        return None
    if isinstance(value, str):
        cleaned = " ".join(value.strip().split())
        return cleaned or None
    return value


def persist_canonical(db: Session, batch: ImportBatch, workspace_id: str) -> dict:
    source = db.query(SourceFile).filter(SourceFile.import_batch_id == batch.id).first()
    config = db.query(MappingConfig).filter(
        MappingConfig.import_batch_id == batch.id,
        MappingConfig.confirmed == True,
    ).order_by(MappingConfig.created_at.desc()).first()
    if not source or not config:
        raise ValueError("Mapping must be confirmed before persistence")
    batch.status = ImportStatus.CLEANING.value
    db.commit()
    frame, _ = read_tabular(source.stored_path)
    reverse_mapping = {target: source_name for source_name, target in config.mapping.items()}

    customer_external = reverse_mapping.get("customer_external_id")
    customer_name = reverse_mapping.get("name")
    customer_email = reverse_mapping.get("email")
    order_external = reverse_mapping.get("order_external_id")
    order_date = reverse_mapping.get("order_date")
    total_amount = reverse_mapping.get("total_amount")
    product_external = reverse_mapping.get("product_external_id") or reverse_mapping.get("sku")

    if not customer_external:
        raise ValueError("customer_external_id must be mapped")
    if not order_external or not order_date:
        raise ValueError("order_external_id and order_date must be mapped")

    counts = {"customers": 0, "orders": 0, "order_items": 0, "products": 0}
    customer_cache = {}
    product_cache = {}

    try:
        for _, row in frame.iterrows():
            customer_key = clean_value(row.get(customer_external)) if customer_external in row else None
            if not customer_key:
                continue
            customer_key = str(customer_key)
            customer = customer_cache.get(customer_key)
            if customer is None:
                customer = db.query(Customer).filter(
                    Customer.workspace_id == workspace_id,
                    Customer.external_id == customer_key,
                ).first()
                if customer is None:
                    customer = Customer(
                        workspace_id=workspace_id,
                        external_id=customer_key,
                        name=clean_value(row.get(customer_name)) if customer_name else None,
                        email=clean_value(row.get(customer_email)) if customer_email else None,
                    )
                    db.add(customer)
                    db.flush()
                    counts["customers"] += 1
                customer_cache[customer_key] = customer

            order_key = clean_value(row.get(order_external)) if order_external in row else None
            if not order_key:
                continue
            order_key = str(order_key)
            order = db.query(Order).filter(
                Order.workspace_id == workspace_id,
                Order.external_id == order_key,
            ).first()
            try:
                raw_date = row.get(order_date)
                parsed_date = pd.to_datetime(raw_date).date()
            except Exception as exc:
                raise ValueError(f"Invalid order date for order {order_key}") from exc
            try:
                amount = Decimal(str(row.get(total_amount))) if total_amount and pd.notna(row.get(total_amount)) else Decimal("0")
            except (InvalidOperation, TypeError) as exc:
                raise ValueError(f"Invalid total amount for order {order_key}") from exc
            if order is None:
                order = Order(
                    workspace_id=workspace_id,
                    customer_id=customer.id,
                    external_id=order_key,
                    order_date=parsed_date,
                    total_amount=amount,
                )
                db.add(order)
                db.flush()
                counts["orders"] += 1

            if product_external and product_external in row:
                product_key = clean_value(row.get(product_external))
                if product_key:
                    product_key = str(product_key)
                    product = product_cache.get(product_key)
                    if product is None:
                        product = db.query(Product).filter(
                            Product.workspace_id == workspace_id,
                            Product.external_id == product_key,
                        ).first()
                        if product is None:
                            product = Product(
                                workspace_id=workspace_id,
                                external_id=product_key,
                                sku=clean_value(row.get(reverse_mapping.get("sku"))) if reverse_mapping.get("sku") else None,
                                name=clean_value(row.get(reverse_mapping.get("name"))) if reverse_mapping.get("name") else None,
                                category=clean_value(row.get(reverse_mapping.get("category"))) if reverse_mapping.get("category") else None,
                            )
                            db.add(product)
                            db.flush()
                            counts["products"] += 1
                        product_cache[product_key] = product
                    quantity_raw = row.get(reverse_mapping.get("quantity")) if reverse_mapping.get("quantity") else 1
                    try:
                        quantity = int(quantity_raw)
                    except (TypeError, ValueError):
                        quantity = 1
                    unit_raw = row.get(reverse_mapping.get("unit_price")) if reverse_mapping.get("unit_price") else 0
                    try:
                        unit_price = Decimal(str(unit_raw))
                    except (InvalidOperation, TypeError):
                        unit_price = Decimal("0")
                    db.add(OrderItem(
                        workspace_id=workspace_id,
                        order_id=order.id,
                        product_id=product.id,
                        quantity=quantity,
                        unit_price=unit_price,
                        line_total=unit_price * quantity,
                    ))
                    counts["order_items"] += 1
        batch.status = ImportStatus.PERSISTING.value
        db.flush()
        batch.status = ImportStatus.COMPLETED.value
        db.commit()
        return counts
    except Exception:
        db.rollback()
        batch.status = ImportStatus.FAILED.value
        db.commit()
        raise
