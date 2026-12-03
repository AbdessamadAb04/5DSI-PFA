from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_workspace, require_workspace_role
from app.etl import pipeline
from app.etl.pipeline import PipelineConflictError, PipelineValidationError
from app.modules import ImportBatch
from app.shared.schemas.import_schema import (
    ImportResponse,
    MappingConfigRequest,
    QualityResponse,
    QualityIssue,
)
from app.modules.data_ingestion.data_import.service import (
    UploadTooLargeError,
    UploadValidationError,
    create_import,
)

router = APIRouter(prefix="/imports", tags=["imports"])


def _batch_for(db: Session, import_id: str, workspace_id: str) -> ImportBatch:
    batch = db.query(ImportBatch).filter(
        ImportBatch.id == import_id,
        ImportBatch.workspace_id == workspace_id,
    ).first()
    if not batch:
        raise HTTPException(status_code=404, detail="Import not found")
    return batch


@router.post("", response_model=ImportResponse, status_code=201)
def upload_import(
    workspace_id: str,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    workspace=Depends(require_workspace_role("ADMIN")),
):
    try:
        batch = create_import(db, workspace.id, file)
        pipeline.start_execution(db, batch)
        return batch
    except UploadTooLargeError as exc:
        raise HTTPException(status_code=413, detail=str(exc)) from exc
    except UploadValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="The upload could not be processed.") from exc


@router.get("/{import_id}", response_model=ImportResponse)
def get_import(import_id: str, workspace_id: str, db: Session = Depends(get_db), workspace=Depends(get_workspace)):
    return _batch_for(db, import_id, workspace.id)


@router.get("/{import_id}/profile")
def get_profile(import_id: str, workspace_id: str, db: Session = Depends(get_db), workspace=Depends(get_workspace)):
    batch = _batch_for(db, import_id, workspace.id)
    return pipeline.profile_snapshot(db, batch)


@router.post("/{import_id}/profile")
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


@router.get("/{import_id}/mapping")
def get_mapping(import_id: str, workspace_id: str, db: Session = Depends(get_db), workspace=Depends(get_workspace)):
    batch = _batch_for(db, import_id, workspace.id)
    profile = pipeline.profile_snapshot(db, batch)
    confirmed = pipeline.confirmed_mapping(db, batch, required=False) or {}
    confirmed_sheets = pipeline.confirmed_sheet_mappings(db, batch) or {}
    artifacts = {}
    execution = db.query(pipeline.ETLExecution).filter(pipeline.ETLExecution.import_batch_id == batch.id).first()
    if execution:
        artifacts = execution.artifacts or {}
    return {
        "import_id": import_id,
        "suggestions": {item["original_name"]: item["suggested_field"] for item in profile["columns"]},
        "mapping": confirmed,
        "sheet_mappings": confirmed_sheets,
        "not_available": profile["not_available"],
        "artifacts": artifacts,
    }


@router.put("/{import_id}/mapping")
def confirm_mapping(
    import_id: str,
    payload: MappingConfigRequest,
    workspace_id: str,
    db: Session = Depends(get_db),
    workspace=Depends(require_workspace_role("ADMIN")),
):
    batch = _batch_for(db, import_id, workspace.id)
    try:
        return pipeline.confirm_mapping_stage(
            db, batch, payload.mappings, payload.sheet_mappings
        )
    except PipelineConflictError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="The mapping could not be confirmed.") from exc


@router.get("/{import_id}/quality", response_model=QualityResponse)
def quality(import_id: str, workspace_id: str, db: Session = Depends(get_db), workspace=Depends(get_workspace)):
    batch = _batch_for(db, import_id, workspace.id)
    snapshot = pipeline.quality_snapshot(db, batch)
    return QualityResponse(
        import_id=snapshot["import_id"],
        score=snapshot["score"],
        completeness=snapshot["completeness"],
        uniqueness=snapshot["uniqueness"],
        validity=snapshot["validity"],
        consistency=snapshot["consistency"],
        issues=[QualityIssue(**issue) for issue in snapshot["issues"]],
        not_available=snapshot["not_available"],
    )


@router.post("/{import_id}/quality", response_model=QualityResponse)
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
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Quality could not be computed for this import.") from exc
    return QualityResponse(
        import_id=result.import_id,
        score=result.score,
        completeness=result.completeness,
        uniqueness=result.uniqueness,
        validity=result.validity,
        consistency=result.consistency,
        issues=[QualityIssue(**issue.model_dump()) for issue in result.issues],
        not_available=False,
    )


@router.post("/{import_id}/validate")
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
    return {"import_id": import_id, "valid": True, "issues": [issue.model_dump() for issue in result.issues]}


@router.post("/{import_id}/clean")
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


@router.get("/{import_id}/execution")
def get_execution(import_id: str, workspace_id: str, db: Session = Depends(get_db), workspace=Depends(get_workspace)):
    try:
        return pipeline.get_execution(db, import_id, workspace.id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/{import_id}/run")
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
