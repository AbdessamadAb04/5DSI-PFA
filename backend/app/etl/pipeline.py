from datetime import datetime, timedelta, timezone
from typing import Any, Callable
from uuid import uuid4

from sqlalchemy import or_, update
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.etl.canonical import compile_projection
from app.etl.canonical_schema import LEGACY_SCHEMA_VERSION
from app.etl.load import load_canonical
from app.etl.schemas import ExtractionResult, QualityClassification, QualityGate
from app.etl.transform import prepare_dataset_with_report
from app.modules.data_engineering.data_preparation.service import (
    REPORT_KEYS as PREPARATION_REPORT_KEYS,
)
from app.modules.data_engineering.data_quality.service import (
    compute as compute_quality,
    compute_prepared as compute_prepared_quality,
)
from app.modules.data_ingestion.column_mapping.service import (
    allowed_targets,
    mapping_fingerprint,
    validate_mapping,
)
from app.modules.data_ingestion.data_profiling.column_profiling.service import (
    profile as profile_extraction,
)
from app.modules.data_ingestion.import_validation.service import validate as validate_extraction
from app.modules.data_ingestion.schema_detection.service import run as extract_to_staging
from app.modules import ETLExecution, ImportBatch, MappingConfig, SourceFile, Workspace
from app.modules.data_ingestion.data_import.workflow_state_service import reopen_workflow
from app.shared.enums.import_status import ImportStatus

PENDING = "PENDING"
EXTRACTING = "EXTRACTING"
PROFILING = "PROFILING"
AWAITING_MAPPING = "AWAITING_MAPPING"
VALIDATING = "VALIDATING"
TRANSFORMING = "TRANSFORMING"
LOADING = "LOADING"
COMPLETED = "COMPLETED"
FAILED = "FAILED"

STATE_TO_STATUS = {
    PENDING: ImportStatus.UPLOADED.value,
    EXTRACTING: ImportStatus.UPLOADED.value,
    PROFILING: ImportStatus.PROFILING.value,
    AWAITING_MAPPING: ImportStatus.MAPPING_REQUIRED.value,
    VALIDATING: ImportStatus.VALIDATING.value,
    TRANSFORMING: ImportStatus.CLEANING.value,
    LOADING: ImportStatus.PERSISTING.value,
    COMPLETED: ImportStatus.COMPLETED.value,
    FAILED: ImportStatus.FAILED.value,
}

LEGAL_TRANSITIONS = {
    PENDING: {EXTRACTING, FAILED},
    EXTRACTING: {PROFILING, FAILED},
    PROFILING: {AWAITING_MAPPING, FAILED},
    AWAITING_MAPPING: {VALIDATING, FAILED},
    VALIDATING: {TRANSFORMING, AWAITING_MAPPING, FAILED, VALIDATING},
    TRANSFORMING: {LOADING, FAILED, TRANSFORMING},
    LOADING: {COMPLETED, FAILED, LOADING},
    COMPLETED: {VALIDATING, LOADING, COMPLETED},
    FAILED: {VALIDATING, FAILED},
}

MAPPING_CONFIRMABLE_STATES = {AWAITING_MAPPING, VALIDATING, COMPLETED, FAILED}
VALIDATION_STATES = {AWAITING_MAPPING, VALIDATING, COMPLETED, FAILED}
PERSISTENCE_STATES = {VALIDATING, TRANSFORMING, COMPLETED}
TRANSIENT_STATES = {EXTRACTING, PROFILING, VALIDATING, TRANSFORMING, LOADING}
ARTIFACT_SEMANTICS = {
    "raw": "original uploaded bytes",
    "staging": "parquet extraction used for profiling and validation",
    "validated": "content-equivalent staging copy; not a corrected dataset",
    "prepared": (
        "cleaned, normalized and key-deduplicated load input; "
        "see reports.cleaning, reports.normalization, reports.deduplication"
    ),
}

RESUME_STAGE = {
    PENDING: "extracting",
    EXTRACTING: "extracting",
    PROFILING: "profiling",
    AWAITING_MAPPING: "validating",
    VALIDATING: "validating",
    TRANSFORMING: "transforming",
    LOADING: "loading",
    COMPLETED: "validating",
    FAILED: "validating",
}


class PipelineValidationError(ValueError):
    def __init__(self, issues: list[dict[str, Any]]):
        super().__init__("Validation failed")
        self.issues = issues


class PipelineConflictError(ValueError):
    pass


class PipelineArtifactError(ValueError):
    pass


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _iso(value: datetime | None) -> str | None:
    return value.isoformat() if value else None


def _assert_workspace(batch: ImportBatch, workspace_id: str) -> None:
    if batch.workspace_id != workspace_id:
        raise ValueError("Import does not belong to the workspace")


def _assert_transition(execution: ETLExecution, new_state: str) -> None:
    current = execution.state or PENDING
    if new_state != current and new_state not in LEGAL_TRANSITIONS.get(current, set()):
        raise PipelineConflictError(f"Illegal transition {current} -> {new_state}")


def ensure_execution(db: Session, batch: ImportBatch) -> ETLExecution:
    execution = db.query(ETLExecution).filter(ETLExecution.import_batch_id == batch.id).first()
    if execution and execution.workspace_id != batch.workspace_id:
        raise PipelineConflictError("Import execution workspace does not match the import")
    if not execution:
        execution = ETLExecution(
            import_batch_id=batch.id,
            workspace_id=batch.workspace_id,
            state=PENDING,
            stages={},
            artifacts={},
            reports={},
        )
        db.add(execution)
        db.commit()
        db.refresh(execution)
    return execution


def start_execution(db: Session, batch: ImportBatch) -> ETLExecution:
    execution = ensure_execution(db, batch)
    if execution.state == PENDING and not execution.started_at:
        execution.started_at = _utcnow()
        db.commit()
    return execution


def _mark_stage(
    execution: ETLExecution,
    key: str,
    state: str,
    *,
    started: bool = False,
    finished: bool = False,
    error: str | None = None,
) -> None:
    stages = dict(execution.stages or {})
    entry = dict(stages.get(key, {}))
    entry.setdefault("state", state)
    if started:
        entry.setdefault("started_at", _iso(_utcnow()))
    if finished:
        entry["finished_at"] = _iso(_utcnow())
    if error is not None:
        entry["error"] = error
    stages[key] = entry
    execution.stages = stages


def _transition(
    db: Session,
    batch: ImportBatch,
    execution: ETLExecution,
    state: str,
    stage: str | None = None,
    *,
    finish_stage: str | None = None,
) -> None:
    _assert_transition(execution, state)
    if finish_stage:
        _mark_stage(execution, finish_stage, state, finished=True)
    if execution.state != state:
        execution.state = state
    batch.status = STATE_TO_STATUS[state]
    execution.current_stage = stage or state.lower()
    if not execution.started_at:
        execution.started_at = _utcnow()
    if stage:
        _mark_stage(execution, stage, state, started=True)
    db.commit()


def _finish_stage(execution: ETLExecution, stage: str, key: str | None = None, **payload: Any) -> None:
    _mark_stage(execution, stage or key or execution.current_stage or PENDING, execution.state, finished=True)
    if payload:
        reports = dict(execution.reports or {})
        reports.update(payload)
        execution.reports = reports


def _set_artifact(execution: ETLExecution, key: str, value: Any) -> None:
    artifacts = dict(execution.artifacts or {})
    artifacts[key] = value
    execution.artifacts = artifacts


def _set_report(execution: ETLExecution, key: str, value: Any) -> None:
    reports = dict(execution.reports or {})
    reports[key] = value
    execution.reports = reports


def _prepare(
    db: Session,
    execution: ETLExecution,
    extraction: ExtractionResult,
    mapping: dict[str, str],
    sheet_mappings: dict[str, dict[str, str]] | None,
    schema_version: int = LEGACY_SCHEMA_VERSION,
) -> dict[str, str]:
    workspace = db.get(Workspace, execution.workspace_id)
    artifacts, report = prepare_dataset_with_report(
        extraction,
        mapping,
        sheet_mappings,
        preparation_settings=(workspace.preparation_settings if workspace else None),
        schema_version=schema_version,
    )
    for key, path in artifacts.items():
        _set_artifact(execution, key, path)
    for key in PREPARATION_REPORT_KEYS:
        _set_report(execution, key, report[key])
    reports = execution.reports or {}
    attempt = int(reports.get("attempt", 0))
    validation = reports.get("validation") or {}
    fingerprint = validation.get("mapping_fingerprint") or (
        (reports.get("quality") or {}).get("mapping_fingerprint")
    )
    prepared_quality = compute_prepared_quality(
        extraction.import_id,
        extraction,
        artifacts["prepared"],
        storage_root=get_settings().storage_root,
        workspace_id=execution.workspace_id,
        attempt=attempt,
        dataset_version=str(validation.get("source_signature")) if validation.get("source_signature") else None,
        mapping_fingerprint=fingerprint,
    )
    prepared_report = prepared_quality.model_dump()
    prepared_report["mapping_fingerprint"] = fingerprint
    prepared_report["attempt"] = attempt
    _set_report(execution, "quality_prepared", prepared_report)
    return artifacts


def _fail(db: Session, batch: ImportBatch, execution: ETLExecution, message: str) -> None:
    execution_id = execution.id
    batch_id = batch.id
    db.rollback()
    execution = db.get(ETLExecution, execution_id)
    batch = db.get(ImportBatch, batch_id)
    stage = execution.current_stage or (execution.state or PENDING).lower()
    _transition(db, batch, execution, FAILED, stage)
    _mark_stage(execution, stage, FAILED, finished=True, error=message)
    execution.error_text = message
    execution.finished_at = _utcnow()
    db.commit()


def _get_source(db: Session, batch: ImportBatch) -> SourceFile:
    source = db.query(SourceFile).filter(SourceFile.import_batch_id == batch.id).first()
    if not source:
        raise ValueError("Source file not found")
    return source


def _get_extraction(db: Session, batch: ImportBatch, cache: dict[str, ExtractionResult]) -> ExtractionResult:
    if "extraction" not in cache:
        source = _get_source(db, batch)
        cache["extraction"] = extract_to_staging(
            batch.id,
            source.stored_path,
            batch.workspace_id,
        )
    return cache["extraction"]


def _execution_for_update(db: Session, batch: ImportBatch) -> ETLExecution:
    execution = (
        db.query(ETLExecution)
        .filter(ETLExecution.import_batch_id == batch.id)
        .with_for_update()
        .first()
    )
    if execution and execution.workspace_id != batch.workspace_id:
        raise PipelineConflictError("Import execution workspace does not match the import")
    return execution or ensure_execution(db, batch)


def _source_signature(db: Session, batch: ImportBatch) -> dict[str, str]:
    source = _get_source(db, batch)
    return {"source_id": source.id, "stored_path": source.stored_path}


def _reset_for_attempt(db: Session, batch: ImportBatch, execution: ETLExecution, attempt: int) -> None:
    artifacts = dict(execution.artifacts or {})
    signature = _source_signature(db, batch)
    source_unchanged = artifacts.get("source_signature") == signature
    preserved = {
        key: artifacts[key]
        for key in ("source_signature", "raw_path", "staging")
        if source_unchanged and key in artifacts
    }
    if source_unchanged or "source_signature" not in artifacts:
        preserved["source_signature"] = signature
    execution.artifacts = preserved
    execution.stages = {}
    execution.reports = {
        "attempt": attempt,
        "artifact_semantics": dict(ARTIFACT_SEMANTICS),
        "mapping_confidence": "heuristic_suggestions_only",
    }
    execution.error_text = None
    execution.started_at = _utcnow()
    execution.finished_at = None
    reopen_workflow(db, batch, clear_analysis=True)
    db.commit()


def confirmed_mapping_config(db: Session, batch: ImportBatch) -> MappingConfig | None:
    return db.query(MappingConfig).filter(
        MappingConfig.import_batch_id == batch.id,
        MappingConfig.confirmed == True,
    ).order_by(MappingConfig.created_at.desc()).first()


def confirmed_mapping(db: Session, batch: ImportBatch, required: bool = True) -> dict[str, str] | None:
    """Stored mapping (empty when the confirmation was per-sheet only).

    ``None`` means no usable mapping is confirmed; an empty dict means the mapping lives
    entirely in ``sheet_mappings``.
    """
    config = confirmed_mapping_config(db, batch)
    if not config or (not config.mapping and not config.sheet_mappings):
        if required:
            raise ValueError("Mapping must be confirmed")
        return None
    return config.mapping or {}


def confirmed_sheet_mappings(
    db: Session, batch: ImportBatch
) -> dict[str, dict[str, str]] | None:
    config = confirmed_mapping_config(db, batch)
    if not config:
        return None
    return config.sheet_mappings or None


def confirmed_schema_version(db: Session, batch: ImportBatch) -> int:
    config = confirmed_mapping_config(db, batch)
    if not config:
        return LEGACY_SCHEMA_VERSION
    return int(config.schema_version or LEGACY_SCHEMA_VERSION)


def _current_fingerprint(
    db: Session,
    batch: ImportBatch,
    cache: dict[str, ExtractionResult] | None = None,
) -> str | None:
    config = confirmed_mapping_config(db, batch)
    if not config or (not config.mapping and not config.sheet_mappings):
        return None
    cache = cache if cache is not None else {}
    extraction = _get_extraction(db, batch, cache)
    columns = {column for sheet in extraction.sheets for column in sheet.columns}
    return mapping_fingerprint(
        config.mapping,
        columns,
        config.sheet_mappings or None,
        int(config.schema_version or LEGACY_SCHEMA_VERSION),
    )


def claim_execution(db: Session, batch: ImportBatch, owner: str = "api") -> str:
    execution = ensure_execution(db, batch)
    ttl = int(getattr(get_settings(), "etl_run_lock_ttl_seconds", 3600))
    now = _utcnow()
    cutoff = now - timedelta(seconds=max(ttl, 1))
    token = str(uuid4())
    statement = (
        update(ETLExecution)
        .where(
            ETLExecution.id == execution.id,
            or_(
                ETLExecution.run_token.is_(None),
                ETLExecution.run_heartbeat_at.is_(None),
                ETLExecution.run_heartbeat_at < cutoff,
            ),
        )
        .values(
            run_owner=owner,
            run_token=token,
            run_claimed_at=now,
            run_heartbeat_at=now,
        )
    )
    result = db.execute(statement)
    db.commit()
    if result.rowcount != 1:
        raise PipelineConflictError("Import is already running")
    return token


def heartbeat_execution(db: Session, batch: ImportBatch, token: str) -> None:
    db.execute(
        update(ETLExecution)
        .where(
            ETLExecution.import_batch_id == batch.id,
            ETLExecution.run_token == token,
        )
        .values(run_heartbeat_at=_utcnow())
    )
    db.commit()


def release_execution(db: Session, batch: ImportBatch, token: str) -> None:
    db.execute(
        update(ETLExecution)
        .where(
            ETLExecution.import_batch_id == batch.id,
            ETLExecution.run_token == token,
        )
        .values(run_owner=None, run_token=None, run_claimed_at=None, run_heartbeat_at=None)
    )
    db.commit()


def claim_is_live(execution: ETLExecution, now: datetime | None = None) -> bool:
    """True while a run claim is held by a worker with a fresh heartbeat."""
    if not execution.run_token or execution.run_heartbeat_at is None:
        return False
    heartbeat = execution.run_heartbeat_at
    if heartbeat.tzinfo is None:
        heartbeat = heartbeat.replace(tzinfo=timezone.utc)
    ttl = int(getattr(get_settings(), "etl_run_lock_ttl_seconds", 3600))
    cutoff = (now or _utcnow()) - timedelta(seconds=max(ttl, 1))
    return heartbeat >= cutoff


def extract_stage(
    db: Session,
    batch: ImportBatch,
    execution: ETLExecution | None = None,
    cache: dict[str, ExtractionResult] | None = None,
) -> ExtractionResult:
    execution = execution or ensure_execution(db, batch)
    cache = cache if cache is not None else {}
    _transition(db, batch, execution, EXTRACTING, "extracting")
    try:
        extraction = _get_extraction(db, batch, cache)
        _set_artifact(execution, "source_signature", _source_signature(db, batch))
        _set_artifact(execution, "raw_path", extraction.raw_path)
        _set_artifact(execution, "staging", [sheet.parquet_path for sheet in extraction.sheets])
        _set_report(execution, "artifact_semantics", dict(ARTIFACT_SEMANTICS))
        _finish_stage(execution, "extracting")
        db.commit()
        return extraction
    except Exception as exc:
        _fail(db, batch, execution, str(exc))
        raise


def profile_stage(
    db: Session,
    batch: ImportBatch,
    execution: ETLExecution | None = None,
    cache: dict[str, ExtractionResult] | None = None,
):
    execution = execution or ensure_execution(db, batch)
    cache = cache if cache is not None else {}
    previous = execution.current_stage
    _transition(db, batch, execution, PROFILING, "profiling", finish_stage=previous)
    try:
        extraction = _get_extraction(db, batch, cache)
        result = profile_extraction(batch.id, extraction)
        profile_dump = {
            **result.model_dump(),
            "sheet_columns": {sheet.name: list(sheet.columns) for sheet in extraction.sheets},
        }
        _finish_stage(execution, "profiling", profile=profile_dump)
        db.commit()
        _transition(db, batch, execution, AWAITING_MAPPING, "awaiting_mapping", finish_stage="profiling")
        return result
    except Exception as exc:
        _fail(db, batch, execution, str(exc))
        raise


def profile_snapshot(db: Session, batch: ImportBatch) -> dict[str, Any]:
    execution = db.query(ETLExecution).filter(ETLExecution.import_batch_id == batch.id).first()
    profile = (execution.reports or {}).get("profile") if execution else None
    if not profile:
        return {
            "import_id": batch.id,
            "not_available": True,
            "rows": 0,
            "columns": [],
            "sheets": [],
            "sheet_columns": {},
            "dataset_structure": {
                "grain": "unknown",
                "confidence": "LOW",
                "signals": [],
                "potential_duplicate_rows": 0,
            },
        }
    sheet_columns = profile.get("sheet_columns")
    if not isinstance(sheet_columns, dict):
        sheet_columns = {}
        try:
            extraction = _get_extraction(db, batch, {})
            sheet_columns = {sheet.name: list(sheet.columns) for sheet in extraction.sheets}
        except Exception:
            sheet_columns = {}
    return {
        **profile,
        "import_id": batch.id,
        "not_available": False,
        "sheet_columns": sheet_columns,
    }


def quality_snapshot(
    db: Session, batch: ImportBatch, *, scope: str = "staged_mapped"
) -> dict[str, Any]:
    execution = db.query(ETLExecution).filter(ETLExecution.import_batch_id == batch.id).first()
    reports = execution.reports or {} if execution else {}
    key = "quality" if scope != "prepared" else "quality_prepared"
    quality = reports.get(key)
    if not quality:
        return {
            "import_id": batch.id,
            "scope": scope,
            "not_available": True,
            "score": 0.0,
            "completeness": 0.0,
            "uniqueness": 0.0,
            "validity": 0.0,
            "consistency": 0.0,
            "issues": [],
            "classification": QualityClassification().model_dump(),
            "gate": QualityGate().model_dump(),
            "rule_set_version": None,
            "dataset_version": None,
            "mapping_fingerprint": None,
            "attempt": None,
            "rejection_artifact": None,
            "error": None,
        }
    return {**quality, "import_id": batch.id, "scope": scope, "not_available": False}


def confirm_mapping_stage(
    db: Session,
    batch: ImportBatch,
    mapping: dict[str, str],
    sheet_mappings: dict[str, dict[str, str]] | None = None,
    schema_version: int = LEGACY_SCHEMA_VERSION,
) -> dict[str, Any]:
    execution = ensure_execution(db, batch)
    if execution.state not in MAPPING_CONFIRMABLE_STATES:
        raise PipelineConflictError(f"Mapping cannot be confirmed while state is {execution.state}")
    if not mapping and not sheet_mappings:
        raise ValueError("Mapping must not be empty")
    if schema_version in (None, 0, LEGACY_SCHEMA_VERSION):
        version = LEGACY_SCHEMA_VERSION
    elif int(schema_version) == 1:
        version = 1
    else:
        raise ValueError(f"Invalid mapping: unsupported schema version '{schema_version}'")
    accepted = allowed_targets(version)
    cache: dict[str, ExtractionResult] = {}
    extraction = _get_extraction(db, batch, cache)
    columns = {column for sheet in extraction.sheets for column in sheet.columns}
    validate_mapping(mapping, columns, accepted)
    if sheet_mappings:
        sheets_by_name = {sheet.name: sheet for sheet in extraction.sheets}
        for sheet_name, sheet_mapping in sheet_mappings.items():
            if sheet_name not in sheets_by_name:
                raise ValueError(f"Invalid mapping: sheet '{sheet_name}' does not exist")
            validate_mapping(
                sheet_mapping, set(sheets_by_name[sheet_name].columns), accepted
            )
    projection = compile_projection(mapping, sheet_mappings, version)
    db.execute(
        update(MappingConfig)
        .where(
            MappingConfig.import_batch_id == batch.id,
            MappingConfig.confirmed.is_(True),
        )
        .values(confirmed=False)
    )
    config = MappingConfig(
        import_batch_id=batch.id,
        mapping=mapping,
        sheet_mappings=sheet_mappings,
        schema_version=version,
        confirmed=True,
    )
    db.add(config)
    db.flush()
    fingerprint = mapping_fingerprint(mapping, columns, sheet_mappings, version)
    _set_artifact(execution, "mapping", mapping)
    _set_artifact(execution, "sheet_mappings", sheet_mappings or {})
    _set_artifact(execution, "mapping_fingerprint", fingerprint)
    reports = dict(execution.reports or {})
    reports.pop("validation", None)
    reports.pop("quality", None)
    reports.pop("load", None)
    for key in (*PREPARATION_REPORT_KEYS, "quality_prepared"):
        reports.pop(key, None)
    execution.reports = reports
    artifacts = dict(execution.artifacts or {})
    artifacts.pop("validated", None)
    artifacts.pop("prepared", None)
    execution.artifacts = artifacts
    reopen_workflow(db, batch, clear_analysis=True)
    _set_report(execution, "mapping_confirmed", True)
    _set_report(execution, "mapping_confidence", "heuristic_suggestions_only")
    _set_report(execution, "mapping_schema_version", version)
    db.commit()
    return {
        "import_id": batch.id,
        "confirmed": True,
        "mapping": mapping,
        "sheet_mappings": sheet_mappings or {},
        "schema_version": version,
        "mapping_fingerprint": fingerprint,
        "scoped_mapping": projection.scoped,
        "scoped_sheet_mappings": projection.sheet_scoped,
        "requires_review": projection.requires_review,
        "ambiguous_targets": [item.to_payload() for item in projection.ambiguous],
    }


def _assert_can_validate(db: Session, batch: ImportBatch, execution: ETLExecution) -> None:
    _assert_workspace(batch, execution.workspace_id)
    if confirmed_mapping(db, batch, required=False) is None:
        raise ValueError("Mapping must be confirmed before validation")
    if execution.state not in VALIDATION_STATES:
        raise PipelineConflictError(f"Validation is not allowed while state is {execution.state}")


def validate_stage(
    db: Session,
    batch: ImportBatch,
    execution: ETLExecution | None = None,
    cache: dict[str, ExtractionResult] | None = None,
):
    execution = execution or ensure_execution(db, batch)
    cache = cache if cache is not None else {}
    _assert_can_validate(db, batch, execution)
    mapping = confirmed_mapping(db, batch) or {}
    sheet_mappings = confirmed_sheet_mappings(db, batch)
    schema_version = confirmed_schema_version(db, batch)
    fingerprint = _current_fingerprint(db, batch, cache)
    source_signature = _source_signature(db, batch)
    previous = execution.current_stage
    _transition(db, batch, execution, VALIDATING, "validating", finish_stage=previous)
    try:
        result = validate_extraction(
            _get_extraction(db, batch, cache), mapping, sheet_mappings, schema_version
        )
        issues = [issue.model_dump() for issue in result.issues]
        attempt = int((execution.reports or {}).get("attempt", 0))
        evidence = {
            "valid": result.valid,
            "issues": issues,
            "schema_version": schema_version,
            "mapping_fingerprint": fingerprint,
            "source_signature": source_signature,
            "attempt": attempt,
        }
        _set_report(execution, "validation", evidence)
        db.commit()
        if not result.valid:
            message = "; ".join(f"{item['field']}: {item['description']}" for item in issues)
            _fail(db, batch, execution, message)
            raise PipelineValidationError(issues)
        _finish_stage(execution, "validating", validation=evidence)
        db.commit()
        return result
    except PipelineValidationError:
        raise
    except Exception as exc:
        _fail(db, batch, execution, str(exc))
        raise


def quality_stage(
    db: Session,
    batch: ImportBatch,
    mapping: dict[str, str] | None = None,
    execution: ETLExecution | None = None,
    cache: dict[str, ExtractionResult] | None = None,
):
    execution = execution or ensure_execution(db, batch)
    cache = cache if cache is not None else {}
    fingerprint, attempt = _assert_can_quality(db, batch, execution, cache)
    state = execution.state if execution.state in STATE_TO_STATUS else PENDING
    _transition(
        db,
        batch,
        execution,
        state,
        "quality",
        finish_stage=execution.current_stage,
    )
    try:
        if mapping is None:
            mapping = confirmed_mapping(db, batch, required=False) or {}
        sheet_mappings = confirmed_sheet_mappings(db, batch)
        signature = _source_signature(db, batch)
        sig_str = str(signature)
        validation = (execution.reports or {}).get("validation") or {}
        if validation.get("source_signature") not in (None, signature):
            raise PipelineConflictError(
                "Dataset changed after validation; validate again before quality assessment"
            )
        result = compute_quality(
            batch.id,
            _get_extraction(db, batch, cache),
            mapping,
            sheet_mappings,
            confirmed_schema_version(db, batch),
            storage_root=get_settings().storage_root,
            workspace_id=batch.workspace_id,
            attempt=attempt,
            dataset_version=sig_str,
            mapping_fingerprint=fingerprint,
        )
        report = result.model_dump()
        report["mapping_fingerprint"] = fingerprint
        report["attempt"] = attempt
        report["dataset_version"] = sig_str
        _set_report(execution, "quality", report)
        _mark_stage(execution, "quality", state, finished=True)
        db.commit()
        return result
    except Exception as exc:
        _fail(db, batch, execution, str(exc))
        raise


def _assert_can_quality(
    db: Session,
    batch: ImportBatch,
    execution: ETLExecution,
    cache: dict[str, ExtractionResult] | None = None,
) -> tuple[str, int]:
    _assert_workspace(batch, execution.workspace_id)
    if confirmed_mapping(db, batch, required=False) is None:
        raise PipelineConflictError("Mapping must be confirmed before quality assessment")
    if execution.state not in PERSISTENCE_STATES:
        raise PipelineConflictError(
            f"Quality assessment is not allowed while state is {execution.state}"
        )
    validation = (execution.reports or {}).get("validation") or {}
    if validation.get("valid") is not True:
        raise PipelineConflictError(
            "Successful validation is required before quality assessment"
        )
    attempt = int((execution.reports or {}).get("attempt", 0))
    if int(validation.get("attempt", 0)) != attempt:
        raise PipelineConflictError(
            "Validation report belongs to a stale run; validate again"
        )
    fingerprint = _current_fingerprint(db, batch, cache)
    if not fingerprint or validation.get("mapping_fingerprint") != fingerprint:
        raise PipelineConflictError(
            "Mapping changed after validation; validate again before quality assessment"
        )
    return fingerprint, attempt


def _assert_can_load(db: Session, batch: ImportBatch, execution: ETLExecution) -> str:
    _assert_workspace(batch, execution.workspace_id)
    if confirmed_mapping(db, batch, required=False) is None:
        raise PipelineConflictError("Mapping must be confirmed before persistence")
    if execution.state not in PERSISTENCE_STATES:
        raise PipelineConflictError(f"Persistence is not allowed while state is {execution.state}")
    validation = (execution.reports or {}).get("validation") or {}
    if validation.get("valid") is not True:
        raise PipelineConflictError("Successful validation is required before persistence")
    attempt = int((execution.reports or {}).get("attempt", 0))
    if int(validation.get("attempt", 0)) != attempt:
        raise PipelineConflictError("Validation report belongs to a stale run; validate again")
    fingerprint = _current_fingerprint(db, batch)
    if not fingerprint or validation.get("mapping_fingerprint") != fingerprint:
        raise PipelineConflictError("Mapping changed after validation; validate again before persistence")
    quality = (execution.reports or {}).get("quality") or {}
    quality_is_current = (
        quality.get("mapping_fingerprint") == fingerprint
        and quality.get("attempt") == attempt
    ) or (
        bool(quality)
        and "mapping_fingerprint" not in quality
        and "attempt" not in quality
        and validation.get("valid") is True
        and validation.get("mapping_fingerprint") == fingerprint
        and int(validation.get("attempt", 0)) == attempt
    )
    if not quality_is_current:
        raise PipelineConflictError(
            "A successful quality assessment for the current mapping is required before persistence"
        )
    prepared = (execution.reports or {}).get("quality_prepared") or {}
    legacy_quality = "gate" not in quality and "classification" not in quality
    prepared_is_current = (
        prepared.get("mapping_fingerprint") == fingerprint
        and prepared.get("attempt") == attempt
    ) or (
        bool(prepared)
        and "mapping_fingerprint" not in prepared
        and "attempt" not in prepared
        and quality_is_current
    ) or (not prepared and legacy_quality)
    if not prepared_is_current and not (not prepared and quality_is_current and _quality_allows(quality)):
        raise PipelineConflictError(
            "A current prepared-data integrity assessment is required before persistence"
        )
    if not _quality_allows(quality) or not _quality_allows(prepared):
        raise PipelineConflictError(
            "No eligible records remain after quality assessment; correct the source and reassess"
        )
    return fingerprint


def _quality_allows(report: dict) -> bool:
    if not report:
        return True
    gate = report.get("gate") if isinstance(report.get("gate"), dict) else {}
    if "can_proceed" in gate:
        return bool(gate["can_proceed"])
    classification = report.get("classification") if isinstance(report.get("classification"), dict) else {}
    if classification:
        return bool(
            int(classification.get("valid", 0))
            + int(classification.get("warning", 0))
            + int(classification.get("duplicate_already_processed", 0))
        )
    return True


def transform_stage(
    db: Session,
    batch: ImportBatch,
    execution: ETLExecution | None = None,
    cache: dict[str, ExtractionResult] | None = None,
) -> dict[str, str]:
    execution = execution or ensure_execution(db, batch)
    cache = cache if cache is not None else {}
    previous = execution.current_stage
    _transition(db, batch, execution, TRANSFORMING, "transforming", finish_stage=previous)
    try:
        mapping = confirmed_mapping(db, batch) or {}
        sheet_mappings = confirmed_sheet_mappings(db, batch)
        artifacts = _prepare(
            db,
            execution,
            _get_extraction(db, batch, cache),
            mapping,
            sheet_mappings,
            confirmed_schema_version(db, batch),
        )
        _finish_stage(execution, "transforming")
        db.commit()
        return artifacts
    except Exception as exc:
        _fail(db, batch, execution, str(exc))
        raise


def load_stage(
    db: Session,
    batch: ImportBatch,
    workspace_id: str,
    execution: ETLExecution | None = None,
    cache: dict[str, ExtractionResult] | None = None,
) -> dict[str, int]:
    _assert_workspace(batch, workspace_id)
    execution = _execution_for_update(db, batch)
    cache = cache if cache is not None else {}
    fingerprint = _assert_can_load(db, batch, execution)
    attempt = int((execution.reports or {}).get("attempt", 0))
    mapping = confirmed_mapping(db, batch) or {}
    sheet_mappings = confirmed_sheet_mappings(db, batch)
    schema_version = confirmed_schema_version(db, batch)
    extraction = _get_extraction(db, batch, cache)
    previous = execution.current_stage
    if execution.state == VALIDATING:
        _prepare(db, execution, extraction, mapping, sheet_mappings, schema_version)
        _transition(db, batch, execution, TRANSFORMING, "transforming", finish_stage=previous)
        _finish_stage(execution, "transforming")
        db.commit()
        previous = "transforming"
    _transition(db, batch, execution, LOADING, "loading", finish_stage=previous)
    try:
        prepared = (execution.artifacts or {}).get("prepared")
        if not prepared:
            prepared = _prepare(
                db, execution, extraction, mapping, sheet_mappings, schema_version
            )["prepared"]
        counts = load_canonical(
            db,
            workspace_id,
            extraction,
            mapping,
            prepared,
            sheet_mappings,
            schema_version,
        )
        reports = execution.reports or {}
        quality_report = reports.get("quality_prepared") or reports.get("quality") or {}
        classification = quality_report.get("classification") or {}
        skipped_by_quality = int(classification.get("rejected", 0) or 0)
        load_report = {
            **counts,
            "mapping_fingerprint": fingerprint,
            "attempt": attempt,
            "skipped_by_quality": skipped_by_quality,
        }
        _set_report(execution, "load", load_report)
        _finish_stage(execution, "loading", load=load_report)
        execution.finished_at = _utcnow()
        db.commit()
        _transition(db, batch, execution, COMPLETED, "completed", finish_stage="loading")
        execution.finished_at = _utcnow()
        db.commit()
        return counts
    except Exception as exc:
        _fail(db, batch, execution, str(exc))
        raise


def get_execution(db: Session, import_id: str, workspace_id: str) -> dict[str, Any]:
    batch = db.query(ImportBatch).filter(
        ImportBatch.id == import_id,
        ImportBatch.workspace_id == workspace_id,
    ).first()
    if not batch:
        raise ValueError("Import not found")
    execution = db.query(ETLExecution).filter(ETLExecution.import_batch_id == batch.id).first()
    if not execution:
        raise PipelineConflictError("Execution not found")
    if execution.workspace_id != batch.workspace_id:
        raise PipelineConflictError("Import execution workspace does not match the import")
    return {
        "import_id": batch.id,
        "execution_id": execution.id,
        "workspace_id": execution.workspace_id,
        "state": execution.state,
        "current_stage": execution.current_stage,
        "import_status": batch.status,
        "started_at": _iso(execution.started_at),
        "finished_at": _iso(execution.finished_at),
        "error": (
            "Import processing failed. Review the stage status and retry."
            if execution.error_text
            else None
        ),
        "stages": {
            stage: {
                **details,
                **(
                    {"error": "Import processing failed. Review the stage status and retry."}
                    if details.get("error")
                    else {}
                ),
            }
            for stage, details in (execution.stages or {}).items()
        },
        "artifacts": execution.artifacts or {},
        "reports": execution.reports or {},
    }


def run_pipeline(db: Session, batch: ImportBatch, workspace_id: str) -> dict[str, Any]:
    _assert_workspace(batch, workspace_id)
    previous = (
        db.query(ETLExecution)
        .filter(ETLExecution.import_batch_id == batch.id)
        .first()
    )
    if previous and previous.state in TRANSIENT_STATES and claim_is_live(previous):
        raise PipelineConflictError(f"Import is already running in {previous.state}")

    token = claim_execution(db, batch, owner="run")
    try:
        execution = _execution_for_update(db, batch)
        mapping = confirmed_mapping(db, batch, required=False)
        state = execution.state if execution.state in RESUME_STAGE else PENDING
        attempt = int((execution.reports or {}).get("attempt", 0)) + 1
        _reset_for_attempt(db, batch, execution, attempt)
        if state in (COMPLETED, FAILED):
            _transition(db, batch, execution, VALIDATING, "validating")
            state = VALIDATING

        resume = RESUME_STAGE[state]
        cache: dict[str, ExtractionResult] = {}
        if resume not in ("extracting", "profiling"):
            extraction = _get_extraction(db, batch, cache)
            profile = profile_extraction(batch.id, extraction)
            _set_report(
                execution,
                "profile",
                {
                    **profile.model_dump(),
                    "sheet_columns": {sheet.name: list(sheet.columns) for sheet in extraction.sheets},
                },
            )
            db.commit()

        if mapping is None and resume != "extracting":
            if execution.state != AWAITING_MAPPING:
                _transition(db, batch, execution, AWAITING_MAPPING, "awaiting_mapping", finish_stage=execution.current_stage)
            return get_execution(db, batch.id, workspace_id)

        pipeline: list[tuple[str, Callable[[], Any]]] = [
            ("extracting", lambda: extract_stage(db, batch, execution, cache)),
            ("profiling", lambda: profile_stage(db, batch, execution, cache)),
            ("validating", lambda: validate_stage(db, batch, execution, cache)),
            ("quality", lambda: quality_stage(db, batch, mapping or {}, execution, cache)),
            ("transforming", lambda: transform_stage(db, batch, execution, cache)),
            ("loading", lambda: load_stage(db, batch, workspace_id, execution, cache)),
        ]
        start = [name for name, _ in pipeline].index(resume)
        for name, stage_function in pipeline[start:]:
            heartbeat_execution(db, batch, token)
            stage_function()
            if not mapping and name == "profiling":
                break
        return get_execution(db, batch.id, workspace_id)
    finally:
        release_execution(db, batch, token)
