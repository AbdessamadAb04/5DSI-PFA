from statistics import median
from sqlalchemy.orm import Session

from app.modules import AnalysisRun, CustomerFeatureSnapshot, CustomerPrediction
from app.modules.business_intelligence.recommendations.recommendations.models import Recommendation


def should_upsell_cross_sell(snapshot: CustomerFeatureSnapshot, median_aov: float) -> bool:
    return snapshot.frequency >= 5 and float(snapshot.average_order_value) < median_aov


def generate_recommendations(db: Session, workspace_id: str, analysis: AnalysisRun) -> list[Recommendation]:
    snapshots = db.query(CustomerFeatureSnapshot).filter(
        CustomerFeatureSnapshot.analysis_run_id == analysis.id,
        CustomerFeatureSnapshot.workspace_id == workspace_id,
    ).all()
    predictions = db.query(CustomerPrediction).filter(
        CustomerPrediction.analysis_run_id == analysis.id,
        CustomerPrediction.workspace_id == workspace_id,
    ).all()
    prediction_by_customer = {item.customer_id: item for item in predictions}
    aov_values = [float(item.average_order_value) for item in snapshots]
    cohort_median_aov = median(aov_values) if aov_values else 0.0
    recommendations = []
    for snapshot in snapshots:
        prediction = prediction_by_customer.get(snapshot.customer_id)
        monetary = float(snapshot.monetary)
        if prediction and prediction.risk_level == "HIGH" and monetary >= 1000:
            recommendation_type = "PRIORITY_RETENTION_CAMPAIGN"
            priority = "HIGH"
            reason = "High churn probability combined with high customer value"
            evidence = {"probability": prediction.probability, "monetary": monetary}
        elif snapshot.recency > 90 and snapshot.frequency >= 3:
            recommendation_type = "PERSONALIZED_REACTIVATION"
            priority = "MEDIUM"
            reason = "Customer was previously active but is currently at risk"
            evidence = {"recency": snapshot.recency, "frequency": snapshot.frequency}
        elif should_upsell_cross_sell(snapshot, cohort_median_aov):
            recommendation_type = "UPSELL_CROSS_SELL"
            priority = "MEDIUM"
            reason = "Frequent customer with an average order value below the cohort median"
            evidence = {
                "frequency": snapshot.frequency,
                "average_order_value": float(snapshot.average_order_value),
                "cohort_median_average_order_value": cohort_median_aov,
            }
        else:
            continue
        item = Recommendation(
            workspace_id=workspace_id,
            analysis_run_id=analysis.id,
            customer_id=snapshot.customer_id,
            recommendation_type=recommendation_type,
            priority=priority,
            reason=reason,
            evidence=evidence,
            status="PENDING",
        )
        db.add(item)
        recommendations.append(item)
    db.flush()
    return recommendations
