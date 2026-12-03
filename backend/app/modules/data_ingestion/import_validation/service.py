from app.etl.schemas import ExtractionResult, ValidationResult
from app.etl.transform import validate_extraction


def validate(
    extraction: ExtractionResult,
    mapping: dict[str, str],
    sheet_mappings: dict[str, dict[str, str]] | None = None,
) -> ValidationResult:
    return validate_extraction(extraction, mapping, sheet_mappings)
