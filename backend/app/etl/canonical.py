"""Canonical model rules shared by validation, quality and the data_engineering services.

Leaf module: it imports nothing from the application, so both ``app.etl.transform`` and
``app.modules.data_engineering.*`` can depend on it without import cycles.
"""

from collections.abc import Collection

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

# Accepted source date formats, canonical (ISO) first. Day-first only: no MM/DD/YYYY.
DATE_FORMATS = ("%Y-%m-%d", "%d/%m/%Y", "%d-%m-%Y")

ORDER_KEY = "order_external_id"
LINE_KEY_CANDIDATES = ("product_external_id", "sku")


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
