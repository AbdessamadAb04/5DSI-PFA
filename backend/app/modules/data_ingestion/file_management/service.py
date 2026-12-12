from pathlib import Path
from uuid import uuid4
from zipfile import ZipFile, is_zipfile

from fastapi import UploadFile

from app.core.config import get_settings
from app.etl.extract import SUPPORTED_SUFFIXES, UNSUPPORTED_FORMAT_MESSAGE

DEFAULT_MAX_UPLOAD_BYTES = 25 * 1024 * 1024
DEFAULT_ALLOWED_EXTENSIONS = ".csv,.xlsx"
DEFAULT_ALLOWED_MIME_TYPES = (
    "text/csv,application/vnd.ms-excel,"
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,"
    "application/octet-stream"
)


class UploadValidationError(ValueError):
    pass


class UploadTooLargeError(UploadValidationError):
    pass


def _settings_list(value: str) -> set[str]:
    return {item.strip().lower() for item in value.split(",") if item.strip()}


def allowed_extensions() -> set[str]:
    settings = get_settings()
    return _settings_list(
        getattr(settings, "allowed_upload_extensions", DEFAULT_ALLOWED_EXTENSIONS)
    )


def allowed_mime_types() -> set[str]:
    settings = get_settings()
    return _settings_list(
        getattr(settings, "allowed_upload_mime_types", DEFAULT_ALLOWED_MIME_TYPES)
    )


def max_upload_bytes() -> int:
    return int(getattr(get_settings(), "max_upload_bytes", DEFAULT_MAX_UPLOAD_BYTES))


def validate_filename(suffix: str) -> None:
    if suffix not in allowed_extensions() or suffix not in SUPPORTED_SUFFIXES:
        raise UploadValidationError(UNSUPPORTED_FORMAT_MESSAGE)


def validate_upload(
    upload: UploadFile,
    suffix: str,
    stored_path: Path,
    head: bytes,
    size: int,
) -> None:
    validate_filename(suffix)
    content_type = (upload.content_type or "").lower()
    if content_type and content_type not in allowed_mime_types():
        raise UploadValidationError("Uploaded file type is not allowed")
    if size == 0:
        raise UploadValidationError("Uploaded file is empty")
    if suffix == ".csv":
        try:
            sample = head.decode("utf-8-sig")
        except UnicodeDecodeError as exc:
            raise UploadValidationError("File content does not match the .csv extension") from exc
        if "\x00" in sample or not sample.strip():
            raise UploadValidationError("File content does not match the .csv extension")
    elif suffix == ".xlsx":
        if not is_zipfile(stored_path):
            raise UploadValidationError("File content does not match the .xlsx extension")
        try:
            with ZipFile(stored_path) as archive:
                if "xl/workbook.xml" not in archive.namelist():
                    raise UploadValidationError("File content is not a valid workbook")
        except UploadValidationError:
            raise
        except Exception as exc:
            raise UploadValidationError("File content is not a valid workbook") from exc


def store_raw_upload(
    upload: UploadFile,
    workspace_id: str,
) -> tuple[Path, bytes, int]:
    suffix = Path(upload.filename or "").suffix.lower()
    validate_filename(suffix)
    root = Path(get_settings().storage_root) / "raw" / workspace_id
    root.mkdir(parents=True, exist_ok=True)
    stored_path = root / f"{uuid4().hex}{suffix}"
    limit = max_upload_bytes()
    head = b""
    size = 0
    try:
        with stored_path.open("wb") as target:
            while chunk := upload.file.read(64 * 1024):
                if not head:
                    head = chunk
                size += len(chunk)
                if size > limit:
                    raise UploadTooLargeError(f"Uploaded file exceeds the {limit} byte limit")
                target.write(chunk)
        if size == 0:
            raise UploadValidationError("Uploaded file is empty")
    except Exception:
        stored_path.unlink(missing_ok=True)
        raise
    return stored_path, head, size


def build_staging_paths(import_id: str, workspace_id: str | None = None) -> Path:
    root = Path(get_settings().storage_root) / "staging"
    if workspace_id:
        root /= workspace_id
    return root / import_id


def build_validated_paths(import_id: str, workspace_id: str | None = None) -> Path:
    root = Path(get_settings().storage_root) / "validated"
    if workspace_id:
        root /= workspace_id
    return root / import_id


def build_prepared_paths(import_id: str, workspace_id: str | None = None) -> Path:
    root = Path(get_settings().storage_root) / "prepared"
    if workspace_id:
        root /= workspace_id
    return root / import_id
