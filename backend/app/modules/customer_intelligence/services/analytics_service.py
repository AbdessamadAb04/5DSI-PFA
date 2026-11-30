from datetime import datetime, timezone
from decimal import Decimal
from hashlib import sha256
import json
from sqlalchemy import func
from sqlalchemy.orm import Session
from sklearn.cluster import KMeans
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import silhouette_score
from sklearn.ensemble import RandomForestClassifier
import numpy as np
from app.modules import (
    AnalysisRun, Customer, Order, CustomerFeatureSnapshot,
    CustomerSegment, CustomerPrediction,
)

FEATURE_NAMES = ["recency", "frequency", "monetary", "average_order_value"]
MODEL_NAME = "RandomForestClassifier"
MODEL_VERSION = "rfm-churn-v1"
FEATURE_DEFINITION_VERSION = "rfm-v1"


def data_fingerprint(snapshots: list[CustomerFeatureSnapshot], reference: datetime | None) -> str:
    payload = {
        "reference_date": reference.isoformat() if reference else None,
        "features": [
            {
                "customer_id": item.customer_id,
                "recency": item.recency,
                "frequency": item.frequency,
                "monetary": str(item.monetary),
                "average_order_value": str(item.average_order_value),
            }
            for item in sorted(snapshots, key=lambda item: item.customer_id)
        ],
    }
    encoded = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return sha256(encoded).hexdigest()


def build_rfm(db: Session, workspace_id: str, analysis: AnalysisRun) -> list[CustomerFeatureSnapshot]:
    reference = analysis.reference_date or datetime.now(timezone.utc)
    customers = db.query(Customer).filter(Customer.workspace_id == workspace_id).all()
    snapshots = []
    for customer in customers:
        orders = db.query(Order).filter(
            Order.workspace_id == workspace_id,
            Order.customer_id == customer.id,
            Order.status != "CANCELLED",
            func.date(Order.order_date) <= reference.date(),
        ).all()
        dates = [order.order_date for order in orders]
        monetary = sum((float(order.total_amount) for order in orders), 0.0)
        if dates:
            recency = max((reference.date() - max(dates)).days, 0)
            frequency = len(orders)
            lifetime = max((reference.date() - min(dates)).days, 0)
            sorted_dates = sorted(dates)
            intervals = [(b - a).days for a, b in zip(sorted_dates, sorted_dates[1:])]
            purchase_interval = float(sum(intervals) / len(intervals)) if intervals else None
        else:
            recency = (reference.date() - customer.registration_date).days if customer.registration_date else 999
            frequency = 0
            lifetime = 0
            purchase_interval = None
        snapshot = CustomerFeatureSnapshot(
            workspace_id=workspace_id,
            analysis_run_id=analysis.id,
            customer_id=customer.id,
            recency=recency,
            frequency=frequency,
            monetary=Decimal(str(round(monetary, 4))),
            average_order_value=Decimal(str(round(monetary / frequency, 4))) if frequency else Decimal("0"),
            customer_lifetime=lifetime,
            purchase_interval=purchase_interval,
        )
        db.add(snapshot)
        snapshots.append(snapshot)
    db.flush()
    return snapshots


def interpret_segment(values: dict) -> str:
    if values["recency"] <= 30 and values["frequency"] >= 5 and values["monetary"] >= 1000:
        return "Champions"
    if values["frequency"] >= 5:
        return "Loyal Customers"
    if values["recency"] <= 30 and values["frequency"] <= 2:
        return "Potential Loyalists"
    if values["recency"] > 180:
        return "Hibernating"
    if values["recency"] > 90:
        return "At Risk"
    return "New Customers"


def run_segmentation(db: Session, workspace_id: str, analysis: AnalysisRun, requested_count: int | None = None) -> dict:
    snapshots = db.query(CustomerFeatureSnapshot).filter(
        CustomerFeatureSnapshot.analysis_run_id == analysis.id,
        CustomerFeatureSnapshot.workspace_id == workspace_id,
    ).all()
    if len(snapshots) < 2:
        raise ValueError("At least 2 customers are required for segmentation")
    matrix = np.array([
        [snapshot.recency, snapshot.frequency, float(snapshot.monetary)]
        for snapshot in snapshots
    ], dtype=float)
    scaled = StandardScaler().fit_transform(matrix)
    count = requested_count or min(4, len(snapshots))
    count = max(2, min(count, len(snapshots)))
    model = KMeans(n_clusters=count, random_state=42, n_init=10)
    labels = model.fit_predict(scaled)
    metrics = {
        "inertia": round(float(model.inertia_), 4),
        "silhouette": round(float(silhouette_score(scaled, labels)), 4) if len(set(labels)) > 1 else None,
    }
    profiles = []
    for snapshot, cluster in zip(snapshots, labels):
        values = {
            "recency": snapshot.recency,
            "frequency": snapshot.frequency,
            "monetary": float(snapshot.monetary),
        }
        label = interpret_segment(values)
        db.add(CustomerSegment(
            workspace_id=workspace_id,
            analysis_run_id=analysis.id,
            customer_id=snapshot.customer_id,
            cluster=int(cluster),
            label=label,
        ))
        profiles.append({"customer_id": snapshot.customer_id, "cluster": int(cluster), "label": label})
    db.flush()
    return {"metrics": metrics, "assignments": profiles}


def run_churn(db: Session, workspace_id: str, analysis: AnalysisRun, inactivity_days: int) -> dict:
    snapshots = db.query(CustomerFeatureSnapshot).filter(
        CustomerFeatureSnapshot.analysis_run_id == analysis.id,
        CustomerFeatureSnapshot.workspace_id == workspace_id,
    ).all()
    if len(snapshots) < 10:
        raise ValueError("At least 10 customer feature snapshots are required for churn modeling")
    matrix = np.array([
        [snapshot.recency, snapshot.frequency, float(snapshot.monetary), float(snapshot.average_order_value)]
        for snapshot in snapshots
    ], dtype=float)
    targets = np.array([1 if snapshot.recency >= inactivity_days else 0 for snapshot in snapshots])
    if len(set(targets.tolist())) < 2:
        raise ValueError("Churn target has only one class; cannot train a meaningful model")
    model = RandomForestClassifier(n_estimators=200, random_state=42, class_weight="balanced")
    model.fit(matrix, targets)
    probabilities = model.predict_proba(matrix)[:, 1]
    predictions = []
    for snapshot, probability in zip(snapshots, probabilities):
        probability = float(probability)
        risk = "HIGH" if probability >= 0.70 else "MEDIUM" if probability >= 0.40 else "LOW"
        prediction = CustomerPrediction(
            workspace_id=workspace_id,
            analysis_run_id=analysis.id,
            customer_id=snapshot.customer_id,
            probability=probability,
            risk_level=risk,
            model_name=MODEL_NAME,
        )
        db.add(prediction)
        predictions.append({
            "customer_id": snapshot.customer_id,
            "probability": round(probability, 4),
            "risk_level": risk,
        })
    db.flush()
    return {
        "model": model,
        "model_name": MODEL_NAME,
        "model_version": MODEL_VERSION,
        "feature_names": FEATURE_NAMES,
        "inactivity_days": inactivity_days,
        "predictions": predictions,
        "thresholds": {"medium": 0.40, "high": 0.70},
        "snapshot_count": len(snapshots),
    }

