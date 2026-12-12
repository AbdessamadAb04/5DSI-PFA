from pathlib import Path
import re

import openpyxl
import polars as pl

from app.core.config import get_settings
from app.etl.schemas import ExtractionResult, SheetExtraction

SUPPORTED_SUFFIXES = {".csv", ".xlsx"}
CSV_SHEET_NAME = "Sheet1"
UNSUPPORTED_FORMAT_MESSAGE = "Unsupported file format. Only .csv and .xlsx are supported; .xls is not supported"
# A digit string written with a leading zero ("0612345678", "01234") is an identifier, not a
# number: reading it as an integer would silently drop the zero.
ZERO_PADDED_DIGITS = r"^0\d+$"


def _read_csv(source: Path) -> pl.DataFrame:
    """Read a CSV with type inference, but keep zero-padded digit columns as text.

    Only integer-inferred columns are re-read as text, and only those containing at least one
    zero-padded value are replaced, so every other column keeps its inferred type.
    """
    frame = pl.read_csv(source)
    candidates = [index for index, dtype in enumerate(frame.dtypes) if dtype.is_integer()]
    if not candidates:
        return frame
    text = pl.read_csv(source, columns=candidates, infer_schema=False)
    padded = [
        text.to_series(position).alias(frame.columns[index])
        for position, index in enumerate(candidates)
        if text.to_series(position).str.contains(ZERO_PADDED_DIGITS).any()
    ]
    return frame.with_columns(padded) if padded else frame


def read_source(path: str | Path) -> dict[str, pl.DataFrame]:
    source = Path(path)
    suffix = source.suffix.lower()
    if suffix not in SUPPORTED_SUFFIXES:
        raise ValueError(UNSUPPORTED_FORMAT_MESSAGE)
    if suffix == ".csv":
        return {CSV_SHEET_NAME: _read_csv(source)}
    workbook = openpyxl.load_workbook(source, read_only=True)
    sheet_names = list(workbook.sheetnames)
    workbook.close()
    if not sheet_names:
        raise ValueError("Excel workbook contains no sheets")
    frames = pl.read_excel(source, sheet_name=sheet_names, engine="openpyxl")
    return {name: frames[name] for name in sheet_names}


def inferred_type(dtype: pl.DataType) -> str:
    if dtype in (pl.Date, pl.Datetime):
        return "date"
    if dtype.is_numeric():
        return "number"
    return "string"


def extract_to_staging(
    import_id: str,
    source_path: str | Path,
    workspace_id: str | None = None,
) -> ExtractionResult:
    source = Path(source_path)
    frames = read_source(source)
    staging_root = Path(get_settings().storage_root) / "staging"
    if workspace_id:
        staging_root /= workspace_id
    staging_root /= import_id
    staging_root.mkdir(parents=True, exist_ok=True)
    sheets: list[SheetExtraction] = []
    for index, (name, frame) in enumerate(frames.items(), start=1):
        safe_name = re.sub(r"[^A-Za-z0-9_.-]+", "_", name).strip("_") or f"sheet_{index}"
        parquet_path = staging_root / f"{safe_name}.parquet"
        frame.write_parquet(parquet_path)
        sheets.append(
            SheetExtraction(
                name=name,
                parquet_path=str(parquet_path),
                rows=frame.height,
                columns=list(frame.columns),
                inferred_types={column: inferred_type(dtype) for column, dtype in frame.schema.items()},
            )
        )
    return ExtractionResult(
        import_id=import_id,
        workspace_id=workspace_id,
        raw_path=str(source),
        sheets=sheets,
    )
