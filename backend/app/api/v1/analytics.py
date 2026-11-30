from datetime import datetime
from pathlib import Path

import joblib
import numpy as np
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.core.config import get_settings
from app.core.database import get_db
from app.core.dependencies import get_workspace, require_workspace_role
from app.modules import (
    AnalysisRun, Customer, ImportBatch, Order, CustomerFeatureSnapshot,
    CustomerSegment, CustomerPrediction, Recommendation,
)
from app.shared.schemas.analytics import AnalysisCreate, AnalysisResponse
from app.modules.customer_intelligence.services.analytics_service import (
    FEATURE_DEFINITION_VERSION,
    FEATURE_NAMES,
    build_rfm,
    data_fingerprint,
    run_segmentation,
    run_churn,
)
from app.modules.business_intelligence.recommendations.recommendations.service import generate_recommendations

router = APIRouter(prefix="/analytics", tags=["analytics"])


def _save_model_artifact(analysis_id: str, model) -> str:
    try:
        root = Path(get_settings().storage_root) / "models"
        root.mkdir(parents=True, exist_ok=True)
        path = root / f"{analysis_id}.joblib"
        joblib.dump(model, path)
        return str(path)
    except Exception as exc:
        raise ValueError("Model artifact could not be saved") from exc


def _load_model_artifact(path: str | None):
    if not path or not Path(path).is_file():
        raise HTTPException(status_code=422, detail="Model artifact not available")
    try:
        return joblib.load(path)
    except Exception as exc:
        raise HTTPException(status_code=422, detail="Model artifact could not be loaded") from exc


def _persist_failure(db: Session, analysis: AnalysisRun, message: str) -> None:
    analysis_id = analysis.id
    db.rollback()
    analysis.status = "FAILED"
    analysis.error = message
    analysis.completed_at = datetime.now()
    db.add(analysis)
    db.commit()
    analysis.id = analysis_id


@router.post("/runs", response_model=AnalysisResponse, status_code=201)
def create_analysis(
    payload: AnalysisCreate,
    workspace_id: str,
    db: Session = Depends(get_db),
    workspace=Depends(require_workspace_role("ADMIN")),
):
    reference = datetime.fromisoformat(payload.reference_date) if payload.reference_date else datetime.now()
    analysis = AnalysisRun(
        workspace_id=workspace.id,
        status="FEATURE_ENGINEERING",
        reference_date=reference,
        configuration={
            "inactivity_days": payload.inactivity_days,
            "segment_count": payload.segment_count,
        },
        feature_definition_version=FEATURE_DEFINITION_VERSION,
        evaluation_status="experimental_unvalidated",
        experimental=True,
    )
    analysis_id = analysis.id
    db.add(analysis)
    db.flush()
    try:
        snapshots = build_rfm(db, workspace.id, analysis)
        analysis.data_fingerprint = data_fingerprint(snapshots, reference)
        analysis.source_import_ids = [
            item.id
            for item in db.query(ImportBatch.id).filter(
                ImportBatch.workspace_id == workspace.id,
                ImportBatch.status == "COMPLETED",
            ).all()
        ]
        run_segmentation(db, workspace.id, analysis, payload.segment_count)
        churn_result = run_churn(db, workspace.id, analysis, payload.inactivity_days)
        analysis.model_artifact_path = _save_model_artifact(analysis_id, churn_result["model"])
        analysis.model_name = churn_result["model_name"]
        analysis.model_version = churn_result["model_version"]
        generate_recommendations(db, workspace.id, analysis)
        analysis.status = "COMPLETED"
        analysis.completed_at = datetime.now()
        db.commit()
        db.refresh(analysis)
        return AnalysisResponse(
            id=analysis.id,
            status=analysis.status,
            experimental=analysis.experimental,
            evaluation_status=analysis.evaluation_status,
            model_name=analysis.model_name,
            model_version=analysis.model_version,
            data_fingerprint=analysis.data_fingerprint,
        )
    except Exception as exc:
        message = str(exc) if isinstance(exc, ValueError) else "Analysis run failed"
        _persist_failure(db, analysis, message)
        if isinstance(exc, ValueError):
            raise HTTPException(status_code=422, detail=message) from exc
        raise HTTPException(status_code=500, detail=message) from exc


@router.get("/runs/{analysis_id}")
def get_analysis(analysis_id: str, workspace_id: str, db: Session = Depends(get_db), workspace=Depends(get_workspace)):
    analysis = db.query(AnalysisRun).filter(
        AnalysisRun.id == analysis_id,
        AnalysisRun.workspace_id == workspace.id,
    ).first()
    if not analysis:
        raise HTTPException(status_code=404, detail="Analysis not found")
    return {
        "id": analysis.id,
        "status": analysis.status,
        "reference_date": analysis.reference_date,
        "configuration": analysis.configuration,
        "error": analysis.error,
        "experimental": analysis.experimental,
        "evaluation_status": analysis.evaluation_status,
        "model_name": analysis.model_name,
        "model_version": analysis.model_version,
        "data_fingerprint": analysis.data_fingerprint,
        "source_import_ids": analysis.source_import_ids,
        "feature_definition_version": analysis.feature_definition_version,
    }


@router.get("/dashboard")
def dashboard(workspace_id: str, db: Session = Depends(get_db), workspace=Depends(get_workspace)):
    customers = db.query(func.count(Customer.id)).filter(Customer.workspace_id == workspace.id).scalar() or 0
    orders = db.query(func.count(Order.id)).filter(Order.workspace_id == workspace.id).scalar() or 0
    revenue = db.query(func.sum(Order.total_amount)).filter(
        Order.workspace_id == workspace.id,
        Order.status != "CANCELLED",
    ).scalar() or 0
    at_risk = db.query(func.count(CustomerPrediction.id)).filter(
        CustomerPrediction.workspace_id == workspace.id,
        CustomerPrediction.risk_level.in_(["MEDIUM", "HIGH"]),
    ).scalar() or 0
    return {
        "total_customers": customers,
        "total_orders": orders,
        "total_revenue": float(revenue),
        "average_order_value": float(revenue / orders) if orders else 0,
        "at_risk_customers": at_risk,
        "last_updated": datetime.now().isoformat(),
        "experimental": True,
        "evaluation_status": "experimental_unvalidated",
    }


@router.get("/segments")
def segments(workspace_id: str, db: Session = Depends(get_db), workspace=Depends(get_workspace)):
    items = db.query(CustomerSegment).filter(CustomerSegment.workspace_id == workspace.id).all()
    return [
        {"customer_id": item.customer_id, "cluster": item.cluster, "label": item.label}
        for item in items
    ]


@router.get("/churn")
def churn(workspace_id: str, db: Session = Depends(get_db), workspace=Depends(get_workspace)):
    items = db.query(CustomerPrediction).filter(CustomerPrediction.workspace_id == workspace.id).all()
    return [
        {
            "prediction_id": item.id,
            "customer_id": item.customer_id,
            "probability": item.probability,
            "risk_level": item.risk_level,
            "model_name": item.model_name,
            "experimental": True,
            "calibrated": False,
            "evaluation_status": "experimental_unvalidated",
        }
        for item in items
    ]


@router.get("/churn/{prediction_id}/explanation")
def churn_explanation(
    prediction_id: str,
    workspace_id: str,
    db: Session = Depends(get_db),
    workspace=Depends(get_workspace),
):
    prediction = db.query(CustomerPrediction).filter(
        CustomerPrediction.id == prediction_id,
        CustomerPrediction.workspace_id == workspace.id,
    ).first()
    if not prediction:
        raise HTTPException(status_code=404, detail="Prediction not found")
    analysis = db.query(AnalysisRun).filter(
        AnalysisRun.id == prediction.analysis_run_id,
        AnalysisRun.workspace_id == workspace.id,
    ).first()
    if not analysis:
        raise HTTPException(status_code=404, detail="Analysis not found")
    snapshot = db.query(CustomerFeatureSnapshot).filter(
        CustomerFeatureSnapshot.analysis_run_id == prediction.analysis_run_id,
        CustomerFeatureSnapshot.workspace_id == workspace.id,
        CustomerFeatureSnapshot.customer_id == prediction.customer_id,
    ).first()
    if not snapshot:
        raise HTTPException(status_code=404, detail="Feature snapshot not found")
    values = [
        snapshot.recency,
        snapshot.frequency,
        float(snapshot.monetary),
        float(snapshot.average_order_value),
    ]
    inactivity_days = int((analysis.configuration or {}).get("inactivity_days", 90))
    snapshots = db.query(CustomerFeatureSnapshot).filter(
        CustomerFeatureSnapshot.analysis_run_id == prediction.analysis_run_id,
        CustomerFeatureSnapshot.workspace_id == workspace.id,
    ).all()
    targets = [1 if item.recency >= inactivity_days else 0 for item in snapshots]
    if len(set(targets)) < 2:
        raise HTTPException(status_code=422, detail="SHAP explanation requires both churn classes")
    model = _load_model_artifact(analysis.model_artifact_path)
    contributions = []
    try:
        import shap

        explainer = shap.TreeExplainer(model)
        shap_values = explainer.shap_values(np.asarray([values], dtype=float))
        if isinstance(shap_values, list):
            class_values = shap_values[1][0]
        else:
            array = np.asarray(shap_values)
            if array.ndim == 3:
                class_values = array[0][:, 1]
            elif array.ndim == 2 and array.shape[1] == len(FEATURE_NAMES):
                class_values = array[0]
            else:
                class_values = array[1] if array.ndim == 2 and array.shape[0] > 1 else array
        for name, value, impact in zip(FEATURE_NAMES, values, class_values):
            contributions.append({
                "feature": name,
                "value": value,
                "shap_value": round(float(impact), 6),
                "impact": "positive" if float(impact) > 0 else "negative",
            })
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=422, detail="SHAP explanation unavailable") from exc
    if not contributions:
        raise HTTPException(status_code=422, detail="SHAP explanation unavailable")
    contributions.sort(key=lambda item: abs(item["shap_value"]), reverse=True)
    return {
        "prediction_id": prediction.id,
        "customer_id": prediction.customer_id,
        "churn_probability": prediction.probability,
        "risk_level": prediction.risk_level,
        "main_factors": contributions,
        "inactivity_days": inactivity_days,
        "model_name": analysis.model_name,
        "model_version": analysis.model_version,
        "experimental": analysis.experimental,
        "evaluation_status": analysis.evaluation_status,
    }
