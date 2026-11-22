from pathlib import Path
from shutil import copyfileobj
from uuid import uuid4
from fastapi import UploadFile
from sqlalchemy.orm import Session
from app.core.config import get_settings
from app.modules import ImportBatch, SourceFile
from app.modules.data_ingestion.data_profiling.column_profiling.profiling import read_tabular, profile_frame
from app.modules.data_ingestion.data_profiling.dataset_structure_detection.detector import detect_dataset_structure
from app.shared.enums.import_status import ImportStatus


def create_import(db: Session, workspace_id: str, upload: UploadFile) -> ImportBatch:
    suffix = Path(upload.filename or "").suffix.lower()
    if suffix not in {".csv", ".xlsx", ".xls"}:
        raise ValueError("Only CSV and Excel files are supported")
    settings = get_settings()
    root = Path(settings.storage_root) / "raw"
    root.mkdir(parents=True, exist_ok=True)
    stored_name = f"{uuid4().hex}{suffix}"
    stored_path = root / stored_name
    with stored_path.open("wb") as target:
        copyfileobj(upload.file, target)

    batch = ImportBatch(
        workspace_id=workspace_id,
        name=upload.filename or stored_name,
        status=ImportStatus.UPLOADED.value,
    )
    db.add(batch)
    db.flush()
    source = SourceFile(
        import_batch_id=batch.id,
        original_name=upload.filename or stored_name,
        stored_path=str(stored_path),
        mime_type=upload.content_type,
        size_bytes=stored_path.stat().st_size,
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
    batch.status = ImportStatus.PROFILING.value
    db.commit()
    frame, sheets = read_tabular(source.stored_path)
    batch.status = ImportStatus.MAPPING_REQUIRED.value
    db.commit()
    return {
        "import_id": import_id,
        "rows": len(frame),
        "columns": profile_frame(frame),
        "sheets": sheets,
        "dataset_structure": detect_dataset_structure(frame),
    }
