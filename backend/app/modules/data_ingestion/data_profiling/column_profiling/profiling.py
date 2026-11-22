from pathlib import Path
from typing import Any
import pandas as pd


CANONICAL_FIELDS = {
    "customer": ["customer_id", "customer_external_id", "name", "email", "phone", "registration_date"],
    "order": ["order_id", "order_external_id", "customer_external_id", "order_date", "total_amount", "status"],
    "product": ["product_id", "product_external_id", "sku", "name", "category", "unit_price"],
}


def infer_type(series: pd.Series) -> str:
    if pd.api.types.is_datetime64_any_dtype(series):
        return "date"
    if pd.api.types.is_numeric_dtype(series):
        return "number"
    return "string"


def read_tabular(path: str) -> tuple[pd.DataFrame, list[str]]:
    suffix = Path(path).suffix.lower()
    if suffix == ".csv":
        frame = pd.read_csv(path)
        return frame, ["Sheet1"]
    if suffix in {".xlsx", ".xls"}:
        frames = pd.read_excel(path, sheet_name=None)
        combined = pd.concat(frames.values(), ignore_index=True, sort=False) if frames else pd.DataFrame()
        return combined, list(frames)
    raise ValueError("Unsupported file format")


def profile_frame(frame: pd.DataFrame) -> list[dict[str, Any]]:
    profile = []
    for column in frame.columns:
        series = frame[column]
        missing = float(series.isna().mean() * 100)
        suggestions = suggest_mapping(str(column), series)
        profile.append({
            "original_name": str(column),
            "inferred_type": infer_type(series),
            "null_percentage": round(missing, 2),
            "unique_count": int(series.nunique(dropna=True)),
            "sample_values": [str(value) for value in series.dropna().head(5).tolist()],
            "suggested_field": suggestions[0] if suggestions else None,
            "suggestions": suggestions,
        })
    return profile


def suggest_mapping(column_name: str, series: pd.Series) -> list[str]:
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
    matches = []
    for aliases, target in rules:
        if any(alias in normalized for alias in aliases):
            matches.append(target)
    if not matches and infer_type(series) == "number":
        matches.append("total_amount")
    return list(dict.fromkeys(matches))
