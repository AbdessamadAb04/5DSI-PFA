import logging
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_current_user, get_workspace, require_workspace_role
from app.etl import pipeline
from app.etl.canonical import compile_projection
from app.etl.canonical_schema import LEGACY_SCHEMA_VERSION, SCHEMA_VERSION, catalog_payload
from app.etl.pipeline import PipelineConflictError, PipelineValidationError
from app.modules import (
    AnalysisRun,
    CustomerFeatureSnapshot,
    CustomerPrediction,
    CustomerSegment,
    ETLExecution,
    ImportBatch,
    MappingConfig,
    PredictionExplanation,
    Recommendation,
    SourceFile,
)
from app.modules.data_ingestion.column_mapping.service import suggestions_for_columns
from app.shared.schemas.import_schema import (
    CanonicalSchemaResponse,
    ImportResponse,
    ImportListItem,
    MappingConfigRequest,
    QualityResponse,
    QualityIssue,
    ValidationResponse,
    WorkflowCompleteRequest,
)
from app.modules.data_ingestion.data_import.workflow_state_service import (
    ensure_workflow_state,
    reopen_workflow,
    utcnow,
    workflow_summary,
)
from app.modules.data_ingestion.data_import.service import (
    UploadTooLargeError,
    UploadValidationError,
    create_import,
    delete_import as delete_import_record,
    ImportDeletionConflict,
    ImportDeletionError,
    ImportFileCleanupError,
)

router = APIRouter(tags=["imports"])
logger = logging.getLogger(__name__)

SUPPORTED_MAPPING_SCHEMA_VERSIONS = (LEGACY_SCHEMA_VERSION, SCHEMA_VERSION)


def _batch_for(db: Session, import_id: str, workspace_id: str) -> ImportBatch:
    batch = db.query(ImportBatch).filter(
        ImportBatch.id == import_id,
        ImportBatch.workspace_id == workspace_id,
    ).first()
    if not batch:
        raise HTTPException(status_code=404, detail="Import not found")
    return batch


def _import_response(db: Session, batch: ImportBatch) -> dict:
    summary = workflow_summary(db, batch)
    source = summary["source_file"]
    return {
        "id": batch.id,
        "name": batch.name,
        "status": batch.status,
        "message": batch.message,
        "workflow_phase": summary["workflow_phase"],
        "workflow_status": summary["workflow_status"],
        "current_step": summary["current_step"],
        "analysis_run_id": summary["analysis_run_id"],
        "workflow_completed_at": summary["workflow_completed_at"],
        "source_mime_type": source["mime_type"] if source else None,
        "source_size_bytes": source["size_bytes"] if source else None,
    }


@router.post(
    "/workspaces/{workspace_id}/imports",
    response_model=ImportResponse,
    status_code=201,
    name="upload_workspace_import",
)
@router.post(
    "/imports",
    response_model=ImportResponse,
    status_code=201,
    deprecated=True,
    name="upload_import_legacy",
)
def upload_import(
    workspace_id: str,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    workspace=Depends(require_workspace_role("ADMIN")),
):
    try:
        batch = create_import(db, workspace.id, file)
        return _import_response(db, batch)
    except UploadTooLargeError as exc:
        raise HTTPException(status_code=413, detail=str(exc)) from exc
    except UploadValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="The upload could not be processed.") from exc


@router.get(
    "/canonical-schema",
    response_model=CanonicalSchemaResponse,
    name="get_canonical_schema",
)
def get_canonical_schema(_user=Depends(get_current_user)):
    """Versioned logical ingestion schema: the sole authority for selectable targets."""
    return catalog_payload()


@router.get(
    "/workspaces/{workspace_id}/imports",
    response_model=list[ImportListItem],
    name="list_workspace_imports",
)
@router.get(
    "/imports",
    response_model=list[ImportListItem],
    deprecated=True,
    name="list_imports_legacy",
)
def list_imports(
    workspace_id: str,
    db: Session = Depends(get_db),
    workspace=Depends(get_workspace),
):
    batches = (
        db.query(ImportBatch)
        .filter(ImportBatch.workspace_id == workspace.id)
        .order_by(ImportBatch.created_at.desc())
        .all()
    )
    return [
        {
            **_import_response(db, batch),
            "created_at": batch.created_at,
        }
        for batch in batches
    ]


@router.delete(
    "/workspaces/{workspace_id}/imports/{import_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    name="delete_workspace_import",
)
@router.delete(
    "/imports/{import_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    deprecated=True,
    name="delete_import_legacy",
)
def delete_import_endpoint(
    import_id: str,
    workspace_id: str,
    db: Session = Depends(get_db),
    workspace=Depends(require_workspace_role("ADMIN")),
):
    batch = _batch_for(db, import_id, workspace.id)
    try:
        delete_import_record(db, batch)
    except ImportDeletionConflict as exc:
        raise HTTPException(
            status_code=409,
            detail="This import is still processing and cannot be exited yet.",
        ) from exc
    except ImportFileCleanupError as exc:
        logger.exception("Import %s was deleted but artifact cleanup failed", import_id)
        raise HTTPException(
            status_code=500,
            detail="The import record was deleted, but some stored files could not be removed.",
        ) from exc
    except ImportDeletionError as exc:
        logger.exception("Could not delete import %s", import_id)
        raise HTTPException(
            status_code=500,
            detail="The import could not be safely removed. Please retry or contact support.",
        ) from exc
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get(
    "/workspaces/{workspace_id}/imports/{import_id}",
    response_model=ImportResponse,
    name="get_workspace_import",
)
@router.get(
    "/imports/{import_id}",
    response_model=ImportResponse,
    deprecated=True,
    name="get_import_legacy",
)
def get_import(import_id: str, workspace_id: str, db: Session = Depends(get_db), workspace=Depends(get_workspace)):
    return _import_response(db, _batch_for(db, import_id, workspace.id))


@router.get(
    "/workspaces/{workspace_id}/imports/{import_id}/workflow",
    name="get_workspace_import_workflow",
)
def get_import_workflow(
    import_id: str,
    workspace_id: str,
    db: Session = Depends(get_db),
    workspace=Depends(get_workspace),
):
    batch = _batch_for(db, import_id, workspace.id)
    return workflow_summary(db, batch)


@router.post(
    "/workspaces/{workspace_id}/imports/{import_id}/workflow/complete",
    name="complete_workspace_import_workflow",
)
def complete_import_workflow(
    import_id: str,
    payload: WorkflowCompleteRequest,
    workspace_id: str,
    db: Session = Depends(get_db),
    workspace=Depends(require_workspace_role("ADMIN")),
):
    batch = _batch_for(db, import_id, workspace.id)
    state = ensure_workflow_state(db, batch)
    summary = workflow_summary(db, batch)

    if (
        summary["workflow_phase"] == "complete"
        and state.analysis_run_id == payload.analysis_run_id
    ):
        return summary

    execution = (
        db.query(ETLExecution)
        .filter(ETLExecution.import_batch_id == batch.id)
        .first()
    )
    analysis = db.query(AnalysisRun).filter(
        AnalysisRun.id == payload.analysis_run_id,
        AnalysisRun.workspace_id == workspace.id,
    ).first()
    if not execution or execution.state != "COMPLETED":
        raise HTTPException(
            status_code=409,
            detail="Canonical integration must complete before the workflow can be completed.",
        )
    if summary["phase_states"]["data_engineering"] != "complete":
        raise HTTPException(
            status_code=409,
            detail="Current validation, quality, and canonical integration evidence is required.",
        )
    if (
        not analysis
        or analysis.status != "COMPLETED"
        or state.analysis_run_id != analysis.id
        or batch.id not in (analysis.source_import_ids or [])
    ):
        raise HTTPException(
            status_code=409,
            detail="A successful analysis run linked to this import workflow is required.",
        )

    fingerprint = (execution.artifacts or {}).get("mapping_fingerprint")
    if not fingerprint:
        raise HTTPException(
            status_code=409,
            detail="The workflow's current mapping evidence is unavailable.",
        )

    state.workflow_status = "COMPLETED"
    state.completed_at = utcnow()
    state.completed_etl_execution_id = execution.id
    state.completed_mapping_fingerprint = fingerprint
    db.commit()
    return workflow_summary(db, batch)


@router.get(
    "/workspaces/{workspace_id}/imports/{import_id}/profile",
    name="get_workspace_import_profile",
)
@router.get(
    "/imports/{import_id}/profile",
    deprecated=True,
    name="get_import_profile_legacy",
)
def get_profile(import_id: str, workspace_id: str, db: Session = Depends(get_db), workspace=Depends(get_workspace)):
    batch = _batch_for(db, import_id, workspace.id)
    return pipeline.profile_snapshot(db, batch)


@router.post(
    "/workspaces/{workspace_id}/imports/{import_id}/profile",
    name="compute_workspace_import_profile",
)
@router.post(
    "/imports/{import_id}/profile",
    deprecated=True,
    name="compute_import_profile_legacy",
)
def compute_profile(
    import_id: str,
    workspace_id: str,
    db: Session = Depends(get_db),
    workspace=Depends(require_workspace_role("ADMIN")),
):
    batch = _batch_for(db, import_id, workspace.id)
    execution = pipeline.ensure_execution(db, batch)
    try:
        if execution.state == pipeline.PENDING:
            pipeline.extract_stage(db, batch, execution)
        return pipeline.profile_stage(db, batch, execution).model_dump()
    except PipelineConflictError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="The import profile could not be generated.") from exc


@router.get(
    "/workspaces/{workspace_id}/imports/{import_id}/mapping",
    name="get_workspace_import_mapping",
)
@router.get(
    "/imports/{import_id}/mapping",
    deprecated=True,
    name="get_import_mapping_legacy",
)
def get_mapping(import_id: str, workspace_id: str, db: Session = Depends(get_db), workspace=Depends(get_workspace)):
    batch = _batch_for(db, import_id, workspace.id)
    profile = pipeline.profile_snapshot(db, batch)
    confirmed = pipeline.confirmed_mapping(db, batch, required=False) or {}
    confirmed_sheets = pipeline.confirmed_sheet_mappings(db, batch) or {}
    schema_version = pipeline.confirmed_schema_version(db, batch)
    projection = compile_projection(confirmed, confirmed_sheets, schema_version)
    artifacts = {}
    execution = db.query(pipeline.ETLExecution).filter(pipeline.ETLExecution.import_batch_id == batch.id).first()
    if execution:
        artifacts = execution.artifacts or {}
    return {
        "import_id": import_id,
        "suggestions": {item["original_name"]: item["suggested_field"] for item in profile["columns"]},
        "scoped_suggestions": suggestions_for_columns(profile["columns"]),
        "mapping": confirmed,
        "sheet_mappings": confirmed_sheets,
        "schema_version": schema_version,
        "scoped_mapping": projection.scoped,
        "scoped_sheet_mappings": projection.sheet_scoped,
        "requires_review": projection.requires_review,
        "ambiguous_targets": [item.to_payload() for item in projection.ambiguous],
        "compatibility": projection.compatibility_payload(),
        "not_available": profile["not_available"],
        "artifacts": artifacts,
    }


@router.put(
    "/workspaces/{workspace_id}/imports/{import_id}/mapping",
    name="confirm_workspace_import_mapping",
)
@router.put(
    "/imports/{import_id}/mapping",
    deprecated=True,
    name="confirm_import_mapping_legacy",
)
def confirm_mapping(
    import_id: str,
    payload: MappingConfigRequest,
    workspace_id: str,
    db: Session = Depends(get_db),
    workspace=Depends(require_workspace_role("ADMIN")),
):
    batch = _batch_for(db, import_id, workspace.id)
    requested = payload.schema_version
    if requested is not None and requested not in SUPPORTED_MAPPING_SCHEMA_VERSIONS:
        raise HTTPException(
            status_code=409,
            detail={
                "message": "Unsupported mapping schema version.",
                "schema_version": SCHEMA_VERSION,
                "requested_schema_version": requested,
            },
        )
    schema_version = LEGACY_SCHEMA_VERSION if requested is None else requested
    try:
        return pipeline.confirm_mapping_stage(
            db, batch, payload.mappings, payload.sheet_mappings, schema_version
        )
    except PipelineConflictError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except ValueError as exc:
        detail = (
            str(exc)
            if str(exc).startswith("Invalid mapping")
            else "The mapping could not be confirmed."
        )
        raise HTTPException(status_code=422, detail=detail) from exc


@router.get(
    "/workspaces/{workspace_id}/imports/{import_id}/quality",
    response_model=QualityResponse,
    name="get_workspace_import_quality",
)
@router.get(
    "/imports/{import_id}/quality",
    response_model=QualityResponse,
    deprecated=True,
    name="get_import_quality_legacy",
)
def quality(
    import_id: str,
    workspace_id: str,
    scope: str = "staged_mapped",
    db: Session = Depends(get_db),
    workspace=Depends(get_workspace),
):
    batch = _batch_for(db, import_id, workspace.id)
    snapshot = pipeline.quality_snapshot(db, batch, scope=scope)
    return QualityResponse(
        import_id=snapshot["import_id"],
        scope=snapshot.get("scope", scope),
        score=snapshot["score"],
        completeness=snapshot["completeness"],
        uniqueness=snapshot["uniqueness"],
        validity=snapshot["validity"],
        consistency=snapshot["consistency"],
        issues=[QualityIssue(**issue) for issue in snapshot["issues"]],
        not_available=snapshot["not_available"],
        rule_set_version=snapshot.get("rule_set_version"),
        dataset_version=snapshot.get("dataset_version"),
        mapping_fingerprint=snapshot.get("mapping_fingerprint"),
        attempt=snapshot.get("attempt"),
        classification=snapshot.get("classification"),
        rejection_artifact=snapshot.get("rejection_artifact"),
        gate=snapshot.get("gate"),
        error=snapshot.get("error"),
    )


@router.post(
    "/workspaces/{workspace_id}/imports/{import_id}/quality",
    response_model=QualityResponse,
    name="compute_workspace_import_quality",
)
@router.post(
    "/imports/{import_id}/quality",
    response_model=QualityResponse,
    deprecated=True,
    name="compute_import_quality_legacy",
)
def compute_quality(
    import_id: str,
    workspace_id: str,
    db: Session = Depends(get_db),
    workspace=Depends(require_workspace_role("ADMIN")),
):
    batch = _batch_for(db, import_id, workspace.id)
    mapping = pipeline.confirmed_mapping(db, batch, required=False) or {}
    try:
        result = pipeline.quality_stage(db, batch, mapping)
    except PipelineConflictError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="Quality could not be computed for this import.") from exc
    return QualityResponse(
        import_id=result.import_id,
        scope="staged_mapped",
        score=result.score,
        completeness=result.completeness,
        uniqueness=result.uniqueness,
        validity=result.validity,
        consistency=result.consistency,
        issues=[QualityIssue(**issue.model_dump()) for issue in result.issues],
        not_available=False,
        rule_set_version=result.rule_set_version,
        dataset_version=result.dataset_version,
        mapping_fingerprint=result.mapping_fingerprint,
        attempt=result.attempt,
        classification=result.classification.model_dump() if result.classification else None,
        rejection_artifact=result.rejection_artifact,
        gate=result.gate.model_dump() if result.gate else None,
    )


@router.post(
    "/workspaces/{workspace_id}/imports/{import_id}/validate",
    response_model=ValidationResponse,
    name="validate_workspace_import",
)
@router.post(
    "/imports/{import_id}/validate",
    deprecated=True,
    name="validate_import_legacy",
)
def validate_import(
    import_id: str,
    workspace_id: str,
    db: Session = Depends(get_db),
    workspace=Depends(require_workspace_role("ADMIN")),
):
    batch = _batch_for(db, import_id, workspace.id)
    try:
        pipeline._assert_can_validate(db, batch, pipeline.ensure_execution(db, batch))
        result = pipeline.validate_stage(db, batch)
    except PipelineConflictError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except PipelineValidationError as exc:
        raise HTTPException(status_code=422, detail=exc.issues) from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="Validation could not be completed for this import.") from exc
    execution = (
        db.query(ETLExecution)
        .filter(ETLExecution.import_batch_id == batch.id)
        .first()
    )
    evidence = ((execution.reports or {}).get("validation") if execution else None) or {}
    return {
        "import_id": import_id,
        "valid": True,
        "schema_version": evidence.get("schema_version", pipeline.confirmed_schema_version(db, batch)),
        "mapping_fingerprint": evidence.get("mapping_fingerprint"),
        "attempt": evidence.get("attempt", 0),
        "issues": [issue.model_dump() for issue in result.issues],
    }


@router.post(
    "/workspaces/{workspace_id}/imports/{import_id}/clean",
    name="persist_workspace_import",
)
@router.post(
    "/imports/{import_id}/clean",
    deprecated=True,
    name="persist_import_legacy",
)
def clean_import(
    import_id: str,
    workspace_id: str,
    db: Session = Depends(get_db),
    workspace=Depends(require_workspace_role("ADMIN")),
):
    batch = _batch_for(db, import_id, workspace.id)
    execution = pipeline.ensure_execution(db, batch)
    try:
        pipeline._assert_can_load(db, batch, execution)
        token = pipeline.claim_execution(db, batch, owner="clean")
        try:
            counts = pipeline.load_stage(db, batch, workspace.id, execution)
        finally:
            pipeline.release_execution(db, batch, token)
        return {"import_id": import_id, "status": batch.status, "persisted": counts}
    except PipelineConflictError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="The import could not be persisted. Revalidate and retry.") from exc


@router.get(
    "/workspaces/{workspace_id}/imports/{import_id}/execution",
    name="get_workspace_import_execution",
)
@router.get(
    "/imports/{import_id}/execution",
    deprecated=True,
    name="get_import_execution_legacy",
)
def get_execution(import_id: str, workspace_id: str, db: Session = Depends(get_db), workspace=Depends(get_workspace)):
    try:
        return pipeline.get_execution(db, import_id, workspace.id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post(
    "/workspaces/{workspace_id}/imports/{import_id}/run",
    name="run_workspace_import",
)
@router.post(
    "/imports/{import_id}/run",
    deprecated=True,
    name="run_import_legacy",
)
def run_import(
    import_id: str,
    workspace_id: str,
    db: Session = Depends(get_db),
    workspace=Depends(require_workspace_role("ADMIN")),
):
    batch = _batch_for(db, import_id, workspace.id)
    try:
        return pipeline.run_pipeline(db, batch, workspace.id)
    except PipelineConflictError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except PipelineValidationError as exc:
        raise HTTPException(status_code=422, detail=exc.issues) from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="The import could not be processed. Review the current stage and retry.") from exc


def _erase_import_analysis(db: Session, batch: ImportBatch, workspace_id: str) -> None:
    runs = [
        run
        for run in db.query(AnalysisRun)
        .filter(AnalysisRun.workspace_id == workspace_id)
        .all()
        if batch.id in (run.source_import_ids or [])
    ]
    if not runs:
        return
    run_ids = [run.id for run in runs]
    prediction_ids = [
        row[0]
        for row in db.query(CustomerPrediction.id)
        .filter(CustomerPrediction.analysis_run_id.in_(run_ids))
        .all()
    ]
    if prediction_ids:
        db.query(PredictionExplanation).filter(
            PredictionExplanation.prediction_id.in_(prediction_ids)
        ).delete(synchronize_session=False)
    db.query(CustomerPrediction).filter(
        CustomerPrediction.analysis_run_id.in_(run_ids)
    ).delete(synchronize_session=False)
    db.query(CustomerSegment).filter(
        CustomerSegment.analysis_run_id.in_(run_ids)
    ).delete(synchronize_session=False)
    db.query(CustomerFeatureSnapshot).filter(
        CustomerFeatureSnapshot.analysis_run_id.in_(run_ids)
    ).delete(synchronize_session=False)
    db.query(Recommendation).filter(
        Recommendation.analysis_run_id.in_(run_ids)
    ).delete(synchronize_session=False)
    for run in runs:
        artifact_path = run.model_artifact_path
        db.delete(run)
        if artifact_path:
            try:
                Path(artifact_path).unlink(missing_ok=True)
            except OSError:
                logger.warning("Could not remove model artifact %s", artifact_path)


_NON_FILE_ARTIFACT_KEYS = {
    "source_signature",
    "mapping",
    "sheet_mappings",
    "mapping_fingerprint",
}


def _erase_execution_artifacts(db: Session, batch: ImportBatch, execution: ETLExecution) -> None:
    """Delete derived on-disk artifacts (staging/prepared files) for an import."""
    artifacts = execution.artifacts or {}
    source = db.query(SourceFile).filter(SourceFile.import_batch_id == batch.id).first()
    protected: set[Path] = set()
    if source and source.stored_path:
        try:
            protected.add(Path(source.stored_path).resolve())
        except OSError:
            protected.add(Path(source.stored_path))
    paths: list[str] = []

    def collect(value) -> None:
        if isinstance(value, str):
            paths.append(value)
        elif isinstance(value, dict):
            for item in value.values():
                collect(item)
        elif isinstance(value, (list, tuple)):
            for item in value:
                collect(item)

    for key, value in artifacts.items():
        if key not in _NON_FILE_ARTIFACT_KEYS:
            collect(value)

    for raw in paths:
        try:
            path = Path(raw)
            if path.is_file() and path.resolve() not in protected:
                path.unlink(missing_ok=True)
        except OSError:
            logger.warning("Could not remove import artifact %s", raw)


@router.post(
    "/workspaces/{workspace_id}/imports/{import_id}/restart",
    name="restart_workspace_import",
)
def restart_import(
    import_id: str,
    workspace_id: str,
    db: Session = Depends(get_db),
    workspace=Depends(require_workspace_role("ADMIN")),
):
    batch = _batch_for(db, import_id, workspace.id)
    execution = pipeline.ensure_execution(db, batch)
    if execution.state in pipeline.TRANSIENT_STATES and pipeline.claim_is_live(execution):
        raise HTTPException(status_code=409, detail="Import is already running")

    _erase_execution_artifacts(db, batch, execution)
    execution.state = pipeline.PENDING
    execution.current_stage = None
    execution.error_text = None
    execution.started_at = utcnow()
    execution.finished_at = None
    execution.stages = {}
    execution.reports = {}
    execution.artifacts = {}
    execution.run_owner = None
    execution.run_token = None
    execution.run_claimed_at = None
    execution.run_heartbeat_at = None
    batch.status = pipeline.STATE_TO_STATUS[pipeline.PENDING]
    db.query(MappingConfig).filter(
        MappingConfig.import_batch_id == batch.id,
    ).delete(synchronize_session=False)
    _erase_import_analysis(db, batch, workspace.id)
    reopen_workflow(db, batch, clear_analysis=True)
    db.commit()

    try:
        return pipeline.run_pipeline(db, batch, workspace.id)
    except PipelineConflictError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except PipelineValidationError as exc:
        raise HTTPException(status_code=422, detail=exc.issues) from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="The import could not be restarted. Review the current stage and retry.") from exc
