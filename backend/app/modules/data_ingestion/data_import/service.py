from pathlib import Path
from uuid import uuid4
from zipfile import ZipFile, is_zipfile
from fastapi import UploadFile
from sqlalchemy.orm import Session
from app.core.config import get_settings
from app.modules import ImportBatch, SourceFile
from app.etl.extract import SUPPORTED_SUFFIXES, UNSUPPORTED_FORMAT_MESSAGE
from app.modules.data_ingestion.data_profiling.column_profiling.profiling import read_tabular, profile_frame
from app.modules.data_ingestion.data_profiling.dataset_structure_detection.detector import detect_dataset_structure


class UploadValidationError(ValueError):
    pass


class UploadTooLargeError(UploadValidationError):
    pass


def _settings_list(value: str) -> set[str]:
    return {item.strip().lower() for item in value.split(",") if item.strip()}


def _validate_filename(suffix: str) -> None:
    settings = get_settings()
    allowed_extensions = _settings_list(getattr(settings, "allowed_upload_extensions", ".csv,.xlsx"))
    if suffix not in allowed_extensions or suffix not in SUPPORTED_SUFFIXES:
        if suffix == ".xls":
            raise UploadValidationError(UNSUPPORTED_FORMAT_MESSAGE)
        raise UploadValidationError(UNSUPPORTED_FORMAT_MESSAGE)


def _validate_upload(upload: UploadFile, suffix: str, stored_path: Path, head: bytes, size: int) -> None:
    settings = get_settings()
    _validate_filename(suffix)
    allowed_mime_types = _settings_list(
        getattr(
            settings,
            "allowed_upload_mime_types",
            "text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/octet-stream",
        )
    )
    content_type = (upload.content_type or "").lower()
    if content_type and content_type not in allowed_mime_types:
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


def create_import(db: Session, workspace_id: str, upload: UploadFile) -> ImportBatch:
    suffix = Path(upload.filename or "").suffix.lower()
    _validate_filename(suffix)
    settings = get_settings()
    max_bytes = int(getattr(settings, "max_upload_bytes", 10485760))
    root = Path(settings.storage_root) / "raw"
    root.mkdir(parents=True, exist_ok=True)
    stored_name = f"{uuid4().hex}{suffix}"
    stored_path = root / stored_name
    head = b""
    size = 0
    try:
        with stored_path.open("wb") as target:
            while chunk := upload.file.read(64 * 1024):
                if not head:
                    head = chunk
                size += len(chunk)
                if size > max_bytes:
                    raise UploadTooLargeError(f"Uploaded file exceeds the {max_bytes} byte limit")
                target.write(chunk)
        _validate_upload(upload, suffix, stored_path, head, size)
    except Exception:
        stored_path.unlink(missing_ok=True)
        raise

    batch = ImportBatch(
        workspace_id=workspace_id,
        name=upload.filename or stored_name,
    )
    db.add(batch)
    db.flush()
    source = SourceFile(
        import_batch_id=batch.id,
        original_name=upload.filename or stored_name,
        stored_path=str(stored_path),
        mime_type=upload.content_type,
        size_bytes=size,
    )
    db.add(source)
    db.commit()
    db.refresh(batch)
    return batch


def profile_import(db: Session, import_id: str, workspace_id: str) -> dict:
    batch = db.query(ImportBatch).filter(
        ImportBatch.id == import_id,
        ImportBatch.workspace_id == workspace_id,
    ).first()
    if not batch:
        raise KeyError("Import not found")
    source = db.query(SourceFile).filter(SourceFile.import_batch_id == import_id).first()
    if not source:
        raise KeyError("Source file not found")
    frame, sheets = read_tabular(source.stored_path)
    return {
        "import_id": import_id,
        "rows": len(frame),
        "columns": profile_frame(frame),
        "sheets": sheets,
        "dataset_structure": detect_dataset_structure(frame),
    }
