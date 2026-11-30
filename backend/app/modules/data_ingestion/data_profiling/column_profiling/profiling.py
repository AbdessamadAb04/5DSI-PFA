from typing import Any
import pandas as pd
import polars as pl

from app.etl.extract import read_source
from app.etl.transform import suggest_mapping as suggest_mapping_for_type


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
    frames = read_source(path)
    if not frames:
        return pd.DataFrame(), []
    combined = pl.concat(frames.values(), how="diagonal_relaxed")
    return combined.to_pandas(), list(frames)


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
    return suggest_mapping_for_type(column_name, infer_type(series))
