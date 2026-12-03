# CRM sample datasets

Deterministic CSV/XLSX fixtures for exercising the documented ingestion contract.

| File | Rows | Purpose |
|---|---:|---|
| `crm_clean.csv` | 60 | Clean ingestion and idempotent retry |
| `crm_clean.xlsx` | 60 | Same clean data through the XLSX extractor |
| `crm_dirty.csv` | 45 | Blocker, warning and persistence-gate checks |
| `crm_dirty.xlsx` | 45 | Same dirty cases through the XLSX extractor |

Regenerate from `backend/`:

```powershell
python scripts/generate_crm_samples.py
```

## Columns and mapping

The clean and dirty fixtures use the same columns and ordering. The XLSX files
contain one sheet named `CRM_Sales`.

| Source column | Canonical field |
|---|---|
| `customer_id` | `customer_external_id` |
| `customer_name` | `name` |
| `email` | `email` |
| `phone` | `phone` |
| `registration_date` | `registration_date` |
| `order_id` | `order_external_id` |
| `order_date` | `order_date` |
| `status` | `status` |
| `total_amount` | `total_amount` |
| `product_id` | `product_external_id` |
| `sku` | `sku` |
| `category` | `category` |
| `unit_price` | `unit_price` |
| `quantity` | `quantity` |
| `region` | Leave unmapped |

## Expected results

The clean fixtures contain 60 orders and order items, 24 customers and 15
products. All required identifiers and dates are present and numeric values are
valid. Retrying persistence must not increase canonical row counts.

The dirty fixtures include missing customer/order identifiers and order dates,
unparseable dates, non-numeric amounts, duplicate rows, duplicate order IDs on
different products, inconsistent category/status formatting and invalid emails.
Validation must return blockers for `customer_external_id`, `order_external_id`,
`order_date` and `total_amount`; persistence must remain blocked.
