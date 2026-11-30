from datetime import datetime, timezone
from decimal import Decimal
from uuid import uuid4
from sqlalchemy import ForeignKey, String, Text, DateTime, Date, Numeric, Float, JSON, Boolean
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class AnalysisRun(Base):
    __tablename__ = "analysis_runs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), index=True)
    status: Mapped[str] = mapped_column(String(40), default="PENDING")
    reference_date: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    configuration: Mapped[dict] = mapped_column(JSON, default=dict)
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    source_import_ids: Mapped[list | None] = mapped_column(JSON, nullable=True)
    data_fingerprint: Mapped[str | None] = mapped_column(String(64), nullable=True)
    feature_definition_version: Mapped[str] = mapped_column(String(50), default="rfm-v1")
    model_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    model_version: Mapped[str | None] = mapped_column(String(100), nullable=True)
    model_artifact_path: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    evaluation_status: Mapped[str] = mapped_column(String(80), default="experimental_unvalidated")
    experimental: Mapped[bool] = mapped_column(Boolean, default=True)


class CustomerFeatureSnapshot(Base):
    __tablename__ = "customer_feature_snapshots"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), index=True)
    analysis_run_id: Mapped[str] = mapped_column(ForeignKey("analysis_runs.id", ondelete="CASCADE"), index=True)
    customer_id: Mapped[str] = mapped_column(ForeignKey("customers.id", ondelete="CASCADE"), index=True)
    recency: Mapped[int] = mapped_column(default=0)
    frequency: Mapped[int] = mapped_column(default=0)
    monetary: Mapped[Decimal] = mapped_column(Numeric(18, 4), default=Decimal("0"))
    average_order_value: Mapped[Decimal] = mapped_column(Numeric(18, 4), default=Decimal("0"))
    customer_lifetime: Mapped[int] = mapped_column(default=0)
    purchase_interval: Mapped[float | None] = mapped_column(Float, nullable=True)


class CustomerSegment(Base):
    __tablename__ = "customer_segments"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), index=True)
    analysis_run_id: Mapped[str] = mapped_column(ForeignKey("analysis_runs.id", ondelete="CASCADE"), index=True)
    customer_id: Mapped[str] = mapped_column(ForeignKey("customers.id", ondelete="CASCADE"), index=True)
    cluster: Mapped[int] = mapped_column()
    label: Mapped[str] = mapped_column(String(255))


class CustomerPrediction(Base):
    __tablename__ = "customer_predictions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), index=True)
    analysis_run_id: Mapped[str] = mapped_column(ForeignKey("analysis_runs.id", ondelete="CASCADE"), index=True)
    customer_id: Mapped[str] = mapped_column(ForeignKey("customers.id", ondelete="CASCADE"), index=True)
    probability: Mapped[float] = mapped_column(Float)
    risk_level: Mapped[str] = mapped_column(String(20))
    model_name: Mapped[str] = mapped_column(String(255))


class PredictionExplanation(Base):
    __tablename__ = "prediction_explanations"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    prediction_id: Mapped[str] = mapped_column(ForeignKey("customer_predictions.id", ondelete="CASCADE"), unique=True)
    contributions: Mapped[dict] = mapped_column(JSON)


