from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from app.core.database import get_db
from app.core.dependencies import get_workspace, require_workspace_role
from app.modules import AnalysisRun, Recommendation

router = APIRouter(prefix="/recommendations", tags=["recommendations"])


class RecommendationStatusUpdate(BaseModel):
    status: str


@router.get("")
def list_recommendations(
    workspace_id: str,
    analysis_run_id: str | None = None,
    db: Session = Depends(get_db),
    workspace=Depends(get_workspace),
):
    query = db.query(Recommendation).filter(Recommendation.workspace_id == workspace.id)
    if analysis_run_id:
        if not db.query(AnalysisRun.id).filter(
            AnalysisRun.id == analysis_run_id,
            AnalysisRun.workspace_id == workspace.id,
        ).first():
            raise HTTPException(status_code=404, detail="Analysis run not found")
        query = query.filter(Recommendation.analysis_run_id == analysis_run_id)
    items = query.all()
    return [
        {
            "id": item.id,
            "analysis_run_id": item.analysis_run_id,
            "customer_id": item.customer_id,
            "recommendation_type": item.recommendation_type,
            "priority": item.priority,
            "reason": item.reason,
            "evidence": item.evidence,
            "status": item.status,
            "created_at": item.created_at,
        }
        for item in items
    ]


@router.patch("/{recommendation_id}")
def update_recommendation(
    recommendation_id: str,
    payload: RecommendationStatusUpdate,
    workspace_id: str,
    db: Session = Depends(get_db),
    workspace=Depends(require_workspace_role("ADMIN")),
):
    if payload.status not in {"PENDING", "ACCEPTED", "DISMISSED", "COMPLETED"}:
        raise HTTPException(status_code=400, detail="Invalid recommendation status")
    item = db.query(Recommendation).filter(
        Recommendation.id == recommendation_id,
        Recommendation.workspace_id == workspace.id,
    ).first()
    if not item:
        raise HTTPException(status_code=404, detail="Recommendation not found")
    item.status = payload.status
    db.commit()
    db.refresh(item)
    return {"id": item.id, "status": item.status}
