from typing import Any

from app.etl.transform import _infer_type
from app.modules.data_ingestion.data_profiling.column_profiling.profiling import (
    infer_type as infer_series_type,
)


def infer_type_from_sql(sql_type: str) -> str:
    return _infer_type(sql_type)


def infer_type_from_series(series: Any) -> str:
    return infer_series_type(series)
