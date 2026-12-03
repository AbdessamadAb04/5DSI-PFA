import json
from hashlib import sha256

from app.etl.schemas import ExtractionResult
from app.etl.transform import _effective_mapping, _validate_mappings, validate_mapping

__all__ = ["effective_mapping", "mapping_fingerprint", "validate_mapping", "validate_mappings"]


def effective_mapping(
    sheet_name: str,
    mapping: dict[str, str],
    sheet_mappings: dict[str, dict[str, str]] | None,
) -> dict[str, str]:
    return _effective_mapping(sheet_name, mapping, sheet_mappings)


def validate_mappings(
    extraction: ExtractionResult,
    mapping: dict[str, str],
    sheet_mappings: dict[str, dict[str, str]] | None,
) -> None:
    _validate_mappings(extraction, mapping, sheet_mappings)


def mapping_fingerprint(
    mapping: dict[str, str],
    columns: list[str] | set[str],
    sheet_mappings: dict[str, dict[str, str]] | None = None,
) -> str:
    normalized_sheet_mappings = {
        sheet: sorted(items.items())
        for sheet, items in sorted((sheet_mappings or {}).items())
    }
    payload = {
        "mapping": sorted(mapping.items()),
        "columns": sorted(set(columns)),
        "sheet_mappings": normalized_sheet_mappings,
    }
    encoded = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return sha256(encoded).hexdigest()
