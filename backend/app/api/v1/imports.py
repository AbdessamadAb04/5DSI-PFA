from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.dependencies import get_workspace
from app.modules import ImportBatch, SourceFile, MappingConfig
from app.shared.schemas.import_schema import ImportResponse, MappingConfigRequest, QualityResponse, QualityIssue
from app.modules.data_ingestion.data_import.service import create_import, profile_import
from app.modules.canonical_data.services.persistence_service import persist_canonical
from app.shared.enums.import_status import ImportStatus

router = APIRouter(prefix="/imports", tags=["imports"])


@router.post("", response_model=ImportResponse, status_code=201)
def upload_import(
    workspace_id: str,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    workspace=Depends(get_workspace),
):
    try:
        batch = create_import(db, workspace.id, file)
        return batch
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/{import_id}", response_model=ImportResponse)
def get_import(import_id: str, workspace_id: str, db: Session = Depends(get_db), workspace=Depends(get_workspace)):
    batch = db.query(ImportBatch).filter(
        ImportBatch.id == import_id,
        ImportBatch.workspace_id == workspace.id,
    ).first()
    if not batch:
        raise HTTPException(status_code=404, detail="Import not found")
    return batch


@router.get("/{import_id}/profile")
def get_profile(import_id: str, workspace_id: str, db: Session = Depends(get_db), workspace=Depends(get_workspace)):
    try:
        return profile_import(db, import_id, workspace.id)
    except (KeyError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/{import_id}/mapping")
def get_mapping(import_id: str, workspace_id: str, db: Session = Depends(get_db), workspace=Depends(get_workspace)):
    profile = profile_import(db, import_id, workspace.id)
    return {
        "import_id": import_id,
        "suggestions": {item["original_name"]: item["suggested_field"] for item in profile["columns"]},
    }


@router.put("/{import_id}/mapping")
def confirm_mapping(
    import_id: str,
    payload: MappingConfigRequest,
    workspace_id: str,
    db: Session = Depends(get_db),
    workspace=Depends(get_workspace),
):
    batch = db.query(ImportBatch).filter(
        ImportBatch.id == import_id,
        ImportBatch.workspace_id == workspace.id,
    ).first()
    if not batch:
        raise HTTPException(status_code=404, detail="Import not found")
    config = MappingConfig(import_batch_id=import_id, mapping=payload.mappings, confirmed=True)
    db.add(config)
    batch.status = ImportStatus.READY_FOR_PERSISTENCE.value
    db.commit()
    return {"import_id": import_id, "confirmed": True, "mapping": payload.mappings}


@router.get("/{import_id}/quality", response_model=QualityResponse)
def quality(import_id: str, workspace_id: str, db: Session = Depends(get_db), workspace=Depends(get_workspace)):
    batch = db.query(ImportBatch).filter(
        ImportBatch.id == import_id,
        ImportBatch.workspace_id == workspace.id,
    ).first()
    if not batch:
        raise HTTPException(status_code=404, detail="Import not found")
    source = db.query(SourceFile).filter(SourceFile.import_batch_id == import_id).first()
    if not source:
        raise HTTPException(status_code=404, detail="Source file not found")
    try:
        from app.modules.data_ingestion.data_profiling.column_profiling.profiling import read_tabular
        frame, _ = read_tabular(source.stored_path)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    completeness = float((1 - frame.isna().mean().mean()) * 100)
    uniqueness = float(frame.nunique().sum() / max(frame.shape[0] * frame.shape[1], 1) * 100)
    validity = float(frame.apply(lambda col: col.map(lambda value: str(value).strip() != "" if value is not None else False).mean()).mean() * 100)
    consistency = float(100 - (frame.duplicated().mean() * 100))
    score = round((completeness + uniqueness + validity + consistency) / 4, 2)
    issues = []
    if completeness < 90:
        issues.append(QualityIssue(dimension="completeness", severity="WARNING", count=int(frame.isna().sum().sum()), description="Missing values detected"))
    if consistency < 95:
        issues.append(QualityIssue(dimension="consistency", severity="WARNING", count=int(frame.duplicated().sum()), description="Duplicate rows detected"))
    return QualityResponse(
        import_id=import_id,
        score=score,
        completeness=round(completeness, 2),
        uniqueness=round(min(uniqueness, 100), 2),
        validity=round(validity, 2),
        consistency=round(consistency, 2),
        issues=issues,
    )


@router.post("/{import_id}/validate")
def validate_import(import_id: str, workspace_id: str, db: Session = Depends(get_db), workspace=Depends(get_workspace)):
    batch = db.query(ImportBatch).filter(
        ImportBatch.id == import_id,
        ImportBatch.workspace_id == workspace.id,
    ).first()
    if not batch:
        raise HTTPException(status_code=404, detail="Import not found")
    source = db.query(SourceFile).filter(SourceFile.import_batch_id == import_id).first()
    if not source:
        raise HTTPException(status_code=404, detail="Source file not found")
    config = db.query(MappingConfig).filter(
        MappingConfig.import_batch_id == import_id,
        MappingConfig.confirmed == True,
    ).first()
    if not config:
        raise HTTPException(status_code=422, detail="Mapping must be confirmed")
    batch.status = "VALIDATING"
    db.commit()
    return {"import_id": import_id, "valid": True, "issues": []}


@router.post("/{import_id}/clean")
def clean_import(import_id: str, workspace_id: str, db: Session = Depends(get_db), workspace=Depends(get_workspace)):
    batch = db.query(ImportBatch).filter(
        ImportBatch.id == import_id,
        ImportBatch.workspace_id == workspace.id,
    ).first()
    if not batch:
        raise HTTPException(status_code=404, detail="Import not found")
    try:
        counts = persist_canonical(db, batch, workspace.id)
        return {"import_id": import_id, "status": batch.status, "persisted": counts}
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
