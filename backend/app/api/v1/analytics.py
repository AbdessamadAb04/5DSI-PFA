from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.core.database import get_db
from app.core.dependencies import get_workspace
from app.modules import (
    AnalysisRun, Customer, Order, CustomerFeatureSnapshot,
    CustomerSegment, CustomerPrediction, Recommendation,
)
from app.shared.schemas.analytics import AnalysisCreate, AnalysisResponse
from app.modules.customer_intelligence.services.analytics_service import (
    build_rfm,
    run_segmentation,
    run_churn,
)
from app.modules.business_intelligence.recommendations.recommendations.service import generate_recommendations

router = APIRouter(prefix="/analytics", tags=["analytics"])


@router.post("/runs", response_model=AnalysisResponse, status_code=201)
def create_analysis(
    payload: AnalysisCreate,
    workspace_id: str,
    db: Session = Depends(get_db),
    workspace=Depends(get_workspace),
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
    )
    db.add(analysis)
    db.flush()
    try:
        build_rfm(db, workspace.id, analysis)
        run_segmentation(db, workspace.id, analysis, payload.segment_count)
        try:
            run_churn(db, workspace.id, analysis, payload.inactivity_days)
        except ValueError as exc:
            analysis.error = str(exc)
        generate_recommendations(db, workspace.id, analysis)
        analysis.status = "COMPLETED"
        analysis.completed_at = datetime.now()
        db.commit()
        db.refresh(analysis)
        return AnalysisResponse(id=analysis.id, status=analysis.status)
    except ValueError as exc:
        db.rollback()
        analysis.status = "FAILED"
        analysis.error = str(exc)
        db.commit()
        raise HTTPException(status_code=422, detail=str(exc)) from exc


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
    snapshot = db.query(CustomerFeatureSnapshot).filter(
        CustomerFeatureSnapshot.analysis_run_id == prediction.analysis_run_id,
        CustomerFeatureSnapshot.customer_id == prediction.customer_id,
    ).first()
    if not snapshot:
        raise HTTPException(status_code=404, detail="Feature snapshot not found")
    feature_names = ["recency", "frequency", "monetary", "average_order_value"]
    values = [
        snapshot.recency,
        snapshot.frequency,
        float(snapshot.monetary),
        float(snapshot.average_order_value),
    ]
    contributions = []
    try:
        from sklearn.ensemble import RandomForestClassifier
        import shap
        snapshots = db.query(CustomerFeatureSnapshot).filter(
            CustomerFeatureSnapshot.analysis_run_id == prediction.analysis_run_id,
        ).all()
        matrix = [
            [item.recency, item.frequency, float(item.monetary), float(item.average_order_value)]
            for item in snapshots
        ]
        targets = [1 if item.recency >= 90 else 0 for item in snapshots]
        if len(set(targets)) > 1:
            model = RandomForestClassifier(n_estimators=200, random_state=42, class_weight="balanced")
            model.fit(matrix, targets)
            explainer = shap.TreeExplainer(model)
            shap_values = explainer.shap_values([values])
            class_values = shap_values[1][0] if isinstance(shap_values, list) else shap_values[0]
            for name, value, impact in zip(feature_names, values, class_values):
                contributions.append({
                    "feature": name,
                    "value": value,
                    "shap_value": round(float(impact), 6),
                    "impact": "positive" if float(impact) > 0 else "negative",
                })
    except Exception as exc:
        raise HTTPException(status_code=422, detail=f"SHAP explanation unavailable: {exc}") from exc
    if not contributions:
        raise HTTPException(status_code=422, detail="SHAP requires both churn classes")
    contributions.sort(key=lambda item: abs(item["shap_value"]), reverse=True)
    return {
        "prediction_id": prediction.id,
        "customer_id": prediction.customer_id,
        "churn_probability": prediction.probability,
        "risk_level": prediction.risk_level,
        "main_factors": contributions,
    }

