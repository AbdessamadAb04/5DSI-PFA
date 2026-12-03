from app.etl.schemas import ExtractionResult, ProfileResult
from app.etl.transform import profile_extraction


def profile(import_id: str, extraction: ExtractionResult) -> ProfileResult:
    return profile_extraction(import_id, extraction)
