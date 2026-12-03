"""Generate deterministic clean and dirty CRM ingestion fixtures."""

from __future__ import annotations

from datetime import date, timedelta
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[2] / "samples"
ROW_COUNT = 60
DIRTY_ROW_COUNT = 45
SHEET_NAME = "CRM_Sales"

PRODUCTS = [
    ("PROD-0001", "SKU-0001", "Electronics", 49.00),
    ("PROD-0002", "SKU-0002", "Apparel", 129.00),
    ("PROD-0003", "SKU-0003", "Home", 19.50),
    ("PROD-0004", "SKU-0004", "Beauty", 249.00),
    ("PROD-0005", "SKU-0005", "Sports", 89.00),
    ("PROD-0006", "SKU-0006", "Electronics", 15.00),
    ("PROD-0007", "SKU-0007", "Apparel", 399.00),
    ("PROD-0008", "SKU-0008", "Home", 59.50),
    ("PROD-0009", "SKU-0009", "Beauty", 74.25),
    ("PROD-0010", "SKU-0010", "Sports", 115.00),
    ("PROD-0011", "SKU-0011", "Electronics", 199.99),
    ("PROD-0012", "SKU-0012", "Apparel", 35.50),
    ("PROD-0013", "SKU-0013", "Home", 280.00),
    ("PROD-0014", "SKU-0014", "Beauty", 12.75),
    ("PROD-0015", "SKU-0015", "Sports", 499.99),
]
REGIONS = ["North America", "Europe", "APAC", "LATAM"]
STATUSES = ["COMPLETED"] * 7 + ["PENDING"] * 2 + ["CANCELLED"]
COLUMNS = [
    "customer_id",
    "customer_name",
    "email",
    "phone",
    "registration_date",
    "order_id",
    "order_date",
    "status",
    "total_amount",
    "product_id",
    "sku",
    "category",
    "unit_price",
    "quantity",
    "region",
]


def clean_rows() -> list[dict[str, object]]:
    rows: list[dict[str, object]] = []
    start = date(2024, 1, 1)
    for index in range(ROW_COUNT):
        customer_number = index % 24 + 1
        product_id, sku, category, unit_price = PRODUCTS[index % len(PRODUCTS)]
        quantity = index % 8 + 1
        rows.append(
            {
                "customer_id": f"CUST-{customer_number:04d}",
                "customer_name": f"Customer {customer_number:02d}",
                "email": f"customer{customer_number:02d}@example.com",
                "phone": f"+1-555-{100 + customer_number:04d}",
                "registration_date": (date(2023, 1, 1) + timedelta(days=customer_number)).isoformat(),
                "order_id": f"ORD-{1001 + index:04d}",
                "order_date": (start + timedelta(days=index)).isoformat(),
                "status": STATUSES[index % len(STATUSES)],
                "total_amount": round(unit_price * quantity, 2),
                "product_id": product_id,
                "sku": sku,
                "category": category,
                "unit_price": unit_price,
                "quantity": quantity,
                "region": REGIONS[customer_number % len(REGIONS)],
            }
        )
    return rows


def dirty_rows(clean: list[dict[str, object]]) -> list[dict[str, object]]:
    rows = [dict(row) for row in clean[:DIRTY_ROW_COUNT]]
    edits: list[tuple[int, str, object]] = [
        (3, "customer_id", ""),
        (10, "customer_id", None),
        (17, "customer_id", ""),
        (5, "order_date", ""),
        (22, "order_date", None),
        (7, "order_date", "not-a-date"),
        (13, "order_date", "2024-13-40"),
        (35, "order_date", "31/02/2024"),
        (9, "order_id", ""),
        (11, "total_amount", "abc"),
        (19, "total_amount", "N/A"),
        (21, "order_id", rows[1]["order_id"]),
        (27, "order_id", rows[2]["order_id"]),
        (15, "status", " completed "),
        (23, "category", " electronics "),
        (25, "status", "pEnDiNg"),
        (32, "category", "SPORTS"),
        (38, "status", "Cancelled "),
        (12, "email", "not-an-email"),
        (24, "email", "customer24.example.com"),
        (31, "email", "customer31@"),
        (40, "email", "missing-domain@"),
    ]
    for row_index, column, value in edits:
        rows[row_index][column] = value

    for row_index, duplicate_source in zip(range(41, 45), (0, 1, 2, 4)):
        rows[row_index] = dict(rows[duplicate_source])
    return rows


def main() -> None:
    ROOT.mkdir(parents=True, exist_ok=True)
    clean = pd.DataFrame(clean_rows(), columns=COLUMNS)
    dirty = pd.DataFrame(dirty_rows(clean_rows()), columns=COLUMNS)

    clean.to_csv(ROOT / "crm_clean.csv", index=False, float_format="%.2f")
    dirty.to_csv(ROOT / "crm_dirty.csv", index=False, float_format="%.2f")
    with pd.ExcelWriter(ROOT / "crm_clean.xlsx", engine="openpyxl") as writer:
        clean.to_excel(writer, index=False, sheet_name=SHEET_NAME)
    with pd.ExcelWriter(ROOT / "crm_dirty.xlsx", engine="openpyxl") as writer:
        dirty.to_excel(writer, index=False, sheet_name=SHEET_NAME)
    print(
        f"Wrote clean ({len(clean)}) and dirty ({len(dirty)}) CRM samples to {ROOT}"
    )


if __name__ == "__main__":
    main()
