from pathlib import Path

from fastapi import UploadFile
from sqlalchemy.orm import Session

from app.modules import ImportBatch, SourceFile
from app.modules.data_ingestion.file_management.service import (
    UploadTooLargeError,
    UploadValidationError,
    store_raw_upload,
    validate_upload,
)

__all__ = [
    "UploadTooLargeError",
    "UploadValidationError",
    "create_import",
]


def create_import(db: Session, workspace_id: str, upload: UploadFile) -> ImportBatch:
    suffix = Path(upload.filename or "").suffix.lower()
    stored_path, head, size = store_raw_upload(upload)
    try:
        validate_upload(upload, suffix, stored_path, head, size)
    except Exception:
        stored_path.unlink(missing_ok=True)
        raise

    batch = ImportBatch(
        workspace_id=workspace_id,
        name=upload.filename or stored_path.name,
    )
    db.add(batch)
    db.flush()
    source = SourceFile(
        import_batch_id=batch.id,
        original_name=upload.filename or stored_path.name,
        stored_path=str(stored_path),
        mime_type=upload.content_type,
        size_bytes=size,
    )
    db.add(source)
    db.commit()
    db.refresh(batch)
    return batch
