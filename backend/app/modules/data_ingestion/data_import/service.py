from datetime import datetime, timezone
import os
from pathlib import Path
import shutil
from uuid import uuid4

from fastapi import UploadFile
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.modules import ETLExecution, ImportBatch, ImportWorkflowState, MappingConfig, SourceFile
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
    "delete_import",
]


class ImportDeletionError(RuntimeError):
    pass


class ImportDeletionConflict(ImportDeletionError):
    pass


class ImportFileCleanupError(ImportDeletionError):
    pass


def create_import(db: Session, workspace_id: str, upload: UploadFile) -> ImportBatch:
    suffix = Path(upload.filename or "").suffix.lower()
    stored_path, head, size = store_raw_upload(upload, workspace_id)
    try:
        validate_upload(upload, suffix, stored_path, head, size)
        batch = ImportBatch(
            workspace_id=workspace_id,
            name=upload.filename or stored_path.name,
        )
        db.add(batch)
        db.flush()
        db.add(
            SourceFile(
                import_batch_id=batch.id,
                original_name=upload.filename or stored_path.name,
                stored_path=str(stored_path),
                mime_type=upload.content_type,
                size_bytes=size,
            )
        )
        db.add(
            ETLExecution(
                import_batch_id=batch.id,
                workspace_id=workspace_id,
                state="PENDING",
                started_at=datetime.now(timezone.utc),
                stages={},
                artifacts={},
                reports={},
            )
        )
        db.add(
            ImportWorkflowState(
                import_batch_id=batch.id,
                workspace_id=workspace_id,
                workflow_status="IN_PROGRESS",
            )
        )
        db.commit()
        db.refresh(batch)
        return batch
    except Exception:
        db.rollback()
        stored_path.unlink(missing_ok=True)
        raise


def _storage_path(value: str | Path, storage_root: Path, import_id: str) -> Path:
    path = Path(value).resolve()
    try:
        path.relative_to(storage_root)
    except ValueError as exc:
        raise ImportDeletionError("An import artifact is outside the configured storage directory.") from exc
    if path == storage_root:
        raise ImportDeletionError("The configured storage directory cannot be deleted.")
    if path.is_dir() and path.name != import_id:
        raise ImportDeletionError("An import artifact directory does not match the import.")
    return path


def _import_files(
    batch: ImportBatch,
    source: SourceFile | None,
    execution: ETLExecution | None,
    storage_root: Path,
) -> list[Path]:
    directories: set[Path] = set()
    files: set[Path] = set()

    def add_file(value: object) -> None:
        if isinstance(value, str) and value:
            path = _storage_path(value, storage_root, batch.id)
            if path.exists() and not path.is_dir():
                files.add(path)

    if source:
        add_file(source.stored_path)

    artifacts = execution.artifacts or {} if execution else {}
    add_file(artifacts.get("raw_path"))
    staging_paths = artifacts.get("staging")
    if isinstance(staging_paths, (list, tuple)):
        for value in staging_paths:
            if isinstance(value, str) and value:
                path = _storage_path(value, storage_root, batch.id)
                if path.exists():
                    if path.parent.name == batch.id and path.parent.is_dir():
                        directories.add(path.parent)
                    elif path.is_file():
                        files.add(path)

    for key in ("validated", "prepared"):
        value = artifacts.get(key)
        if isinstance(value, str) and value:
            path = _storage_path(value, storage_root, batch.id)
            if path.exists() and path.is_dir():
                directories.add(path)

    files = {
        path
        for path in files
        if not any(path != directory and directory in path.parents for directory in directories)
    }
    return [*sorted(directories), *sorted(files)]


def delete_import(db: Session, batch: ImportBatch) -> None:
    storage_root = Path(get_settings().storage_root).resolve()
    source = db.query(SourceFile).filter(SourceFile.import_batch_id == batch.id).first()
    execution = (
        db.query(ETLExecution)
        .filter(ETLExecution.import_batch_id == batch.id)
        .with_for_update()
        .first()
    )
    if execution and (
        execution.run_token
        or execution.state in {"EXTRACTING", "PROFILING", "VALIDATING", "TRANSFORMING", "LOADING"}
    ):
        raise ImportDeletionConflict("An active import cannot be deleted.")
    files = _import_files(batch, source, execution, storage_root)
    trash_root = storage_root / ".deleted-imports"
    if trash_root.is_symlink():
        raise ImportDeletionError("The import cleanup directory is not safe.")
    trash = trash_root / uuid4().hex
    moved: list[tuple[Path, Path]] = []

    try:
        if files:
            trash.mkdir(parents=True, exist_ok=False)
            for index, path in enumerate(files):
                staged_path = trash / f"{index:04d}"
                os.replace(path, staged_path)
                moved.append((path, staged_path))

        db.query(MappingConfig).filter(MappingConfig.import_batch_id == batch.id).delete(
            synchronize_session=False
        )
        db.query(ETLExecution).filter(ETLExecution.import_batch_id == batch.id).delete(
            synchronize_session=False
        )
        db.query(ImportWorkflowState).filter(
            ImportWorkflowState.import_batch_id == batch.id
        ).delete(synchronize_session=False)
        db.query(SourceFile).filter(SourceFile.import_batch_id == batch.id).delete(
            synchronize_session=False
        )
        db.delete(batch)
        db.commit()
    except Exception as exc:
        db.rollback()
        restore_errors = []
        for original_path, staged_path in reversed(moved):
            try:
                original_path.parent.mkdir(parents=True, exist_ok=True)
                os.replace(staged_path, original_path)
            except OSError as restore_error:
                restore_errors.append(restore_error)
        if trash.exists():
            shutil.rmtree(trash, ignore_errors=True)
        if restore_errors:
            raise ImportDeletionError(
                "Import deletion failed and some files could not be restored."
            ) from restore_errors[0]
        if isinstance(exc, ImportDeletionError):
            raise
        raise ImportDeletionError("The import could not be deleted.") from exc

    if trash.exists():
        try:
            shutil.rmtree(trash)
        except OSError as exc:
            raise ImportFileCleanupError(
                "The import record was deleted, but some stored files could not be removed."
            ) from exc
