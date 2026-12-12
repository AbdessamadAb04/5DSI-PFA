from app.etl.extract import extract_to_staging
from app.etl.schemas import ExtractionResult


def run(
    import_id: str,
    source_path: str,
    workspace_id: str | None = None,
) -> ExtractionResult:
    return extract_to_staging(import_id, source_path, workspace_id)


def sheet_metadata(extraction: ExtractionResult) -> list[dict]:
    return [
        {"name": sheet.name, "rows": sheet.rows, "columns": list(sheet.columns)}
        for sheet in extraction.sheets
    ]
