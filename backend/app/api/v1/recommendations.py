from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from app.core.database import get_db
from app.core.dependencies import get_workspace, require_workspace_role
from app.modules import Recommendation

router = APIRouter(prefix="/recommendations", tags=["recommendations"])


class RecommendationStatusUpdate(BaseModel):
    status: str


@router.get("")
def list_recommendations(workspace_id: str, db: Session = Depends(get_db), workspace=Depends(get_workspace)):
    items = db.query(Recommendation).filter(Recommendation.workspace_id == workspace.id).all()
    return [
        {
            "id": item.id,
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
