from typing import Any

import pandas as pd


def detect_dataset_structure(frame: pd.DataFrame) -> dict[str, Any]:
    """Classify the likely row grain without modifying the uploaded data."""
    columns = {str(column).lower().replace("-", "_").replace(" ", "_") for column in frame.columns}
    signals: list[str] = []

    has_customer = any("customer" in column or "client" in column for column in columns)
    has_order = any(
        token in column
        for column in columns
        for token in ("order", "invoice", "transaction")
    )
    has_product = any("product" in column or column in {"sku", "item_id"} for column in columns)
    has_quantity = any(column in {"quantity", "qty"} for column in columns)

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

    duplicate_rows = int(frame.duplicated().sum())
    return {
        "grain": grain,
        "confidence": "HIGH" if len(signals) >= 2 else "MEDIUM" if signals else "LOW",
        "signals": signals,
        "potential_duplicate_rows": duplicate_rows,
    }
