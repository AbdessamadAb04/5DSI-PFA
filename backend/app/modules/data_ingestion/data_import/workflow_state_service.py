from datetime import datetime, timezone
from typing import Any

from sqlalchemy.orm import Session

from app.modules import (
    AnalysisRun,
    ETLExecution,
    ImportBatch,
    ImportWorkflowState,
    MappingConfig,
    SourceFile,
)

STEP_ORDER = (
    "data_ingestion.file_import_extraction",
    "data_ingestion.data_profiling",
    "data_ingestion.schema_column_mapping",
    "data_ingestion.data_validation",
    "data_engineering.data_quality_assessment",
    "data_engineering.data_cleaning",
    "data_engineering.data_normalization_deduplication",
    "data_engineering.canonical_data_integration",
    "data_intelligence.customer_segmentation",
    "data_intelligence.churn_prediction",
    "data_intelligence.explainable_ai",
    "data_intelligence.ai_recommendations",
    "data_intelligence.customer_intelligence_dashboard",
)


def ensure_workflow_state(db: Session, batch: ImportBatch) -> ImportWorkflowState:
    state = db.get(ImportWorkflowState, batch.id)
    if state:
        if state.workspace_id != batch.workspace_id:
            raise ValueError("Import workflow workspace does not match the import")
        return state
    state = ImportWorkflowState(
        import_batch_id=batch.id,
        workspace_id=batch.workspace_id,
        workflow_status="IN_PROGRESS",
    )
    db.add(state)
    db.flush()
    return state


def reopen_workflow(
    db: Session,
    batch: ImportBatch,
    *,
    clear_analysis: bool,
) -> ImportWorkflowState:
    state = ensure_workflow_state(db, batch)
    state.workflow_status = "IN_PROGRESS"
    state.completed_at = None
    state.completed_etl_execution_id = None
    state.completed_mapping_fingerprint = None
    if clear_analysis:
        state.analysis_run_id = None
    return state


def report_is_current(
    report: Any,
    fingerprint: str | None,
    attempt: int,
) -> bool:
    return (
        isinstance(report, dict)
        and bool(fingerprint)
        and report.get("mapping_fingerprint") == fingerprint
        and report.get("attempt") == attempt
    )


def workflow_summary(
    db: Session,
    batch: ImportBatch,
    *,
    execution: ETLExecution | None = None,
) -> dict[str, Any]:
    state = ensure_workflow_state(db, batch)
    execution = execution or (
        db.query(ETLExecution)
        .filter(ETLExecution.import_batch_id == batch.id)
        .first()
    )
    source = (
        db.query(SourceFile)
        .filter(SourceFile.import_batch_id == batch.id)
        .first()
    )
    mapping = (
        db.query(MappingConfig)
        .filter(
            MappingConfig.import_batch_id == batch.id,
            MappingConfig.confirmed.is_(True),
        )
        .order_by(MappingConfig.created_at.desc())
        .first()
    )

    reports = (execution.reports or {}) if execution else {}
    artifacts = (execution.artifacts or {}) if execution else {}
    stages = (execution.stages or {}) if execution else {}
    fingerprint = artifacts.get("mapping_fingerprint")
    attempt_value = reports.get("attempt", 0)
    attempt = attempt_value if isinstance(attempt_value, int) else 0
    validation = reports.get("validation")
    quality = reports.get("quality")
    load = reports.get("load")
    validation_current = report_is_current(validation, fingerprint, attempt)
    quality_current = report_is_current(quality, fingerprint, attempt) or bool(
        validation_current
        and isinstance(quality, dict)
        and bool(quality)
        and "mapping_fingerprint" not in quality
        and "attempt" not in quality
    )
    load_current = report_is_current(load, fingerprint, attempt) or bool(
        validation_current
        and quality_current
        and isinstance(load, dict)
        and bool(load)
        and "mapping_fingerprint" not in load
        and "attempt" not in load
    )

    profile = reports.get("profile")
    profile_complete = isinstance(profile, dict) and bool(profile)
    extraction_complete = bool(
        artifacts.get("staging")
        or (stages.get("extracting") or {}).get("finished_at")
        or profile_complete
    )
    mapping_confirmed = bool(mapping and mapping.confirmed)
    validation_complete = (
        validation_current
        and isinstance(validation, dict)
        and validation.get("valid") is True
    )
    def _eligible(report: Any) -> bool:
        if not isinstance(report, dict):
            return False
        gate = report.get("gate")
        if isinstance(gate, dict) and "can_proceed" in gate:
            return bool(gate["can_proceed"])
        classification = report.get("classification")
        if isinstance(classification, dict) and classification:
            return bool(
                int(classification.get("valid", 0))
                + int(classification.get("warning", 0))
                + int(classification.get("duplicate_already_processed", 0))
            )
        return True

    quality_complete = quality_current and _eligible(quality)
    preparation_complete = all(
        isinstance(reports.get(key), dict)
        for key in ("cleaning", "normalization", "deduplication")
    )
    integration_complete = bool(
        execution
        and execution.state == "COMPLETED"
        and validation_complete
        and quality_complete
        and preparation_complete
        and load_current
        and isinstance(load, dict)
    )

    analysis = None
    if state.analysis_run_id:
        analysis = db.query(AnalysisRun).filter(
            AnalysisRun.id == state.analysis_run_id,
            AnalysisRun.workspace_id == batch.workspace_id,
        ).first()
    analysis_status = analysis.status if analysis else None
    analysis_error = analysis.error if analysis else None
    execution_failed_at = (
        execution.current_stage
        if execution and execution.state == "FAILED"
        else None
    )

    completion_is_current = bool(
        state.workflow_status == "COMPLETED"
        and state.completed_at
        and execution
        and integration_complete
        and state.completed_etl_execution_id == execution.id
        and state.completed_mapping_fingerprint == fingerprint
        and analysis
        and analysis.status == "COMPLETED"
        and batch.id in (analysis.source_import_ids or [])
    )

    step_states = {step: "upcoming" for step in STEP_ORDER}
    step_states["data_ingestion.file_import_extraction"] = (
        "complete"
        if extraction_complete
        else "failed"
        if execution_failed_at == "extracting"
        else "current"
    )
    step_states["data_ingestion.data_profiling"] = (
        "complete"
        if profile_complete
        else "failed"
        if execution_failed_at == "profiling"
        else "upcoming"
    )
    step_states["data_ingestion.schema_column_mapping"] = (
        "complete" if mapping_confirmed else "upcoming"
    )
    step_states["data_ingestion.data_validation"] = (
        "complete"
        if validation_complete
        else "failed"
        if execution_failed_at == "validating"
        else "upcoming"
    )
    step_states["data_engineering.data_quality_assessment"] = (
        "complete"
        if quality_complete
        else "failed"
        if execution_failed_at == "quality"
        else "upcoming"
    )
    step_states["data_engineering.data_cleaning"] = (
        "complete"
        if preparation_complete
        else "failed"
        if execution_failed_at == "transforming"
        else "upcoming"
    )
    step_states["data_engineering.data_normalization_deduplication"] = (
        "complete"
        if preparation_complete
        else "failed"
        if execution_failed_at == "transforming"
        else "upcoming"
    )
    step_states["data_engineering.canonical_data_integration"] = (
        "complete"
        if integration_complete
        else "failed"
        if execution_failed_at == "loading"
        else "upcoming"
    )

    active_stage = execution.current_stage if execution else None
    active_stage_details = stages.get(active_stage or "", {})
    if (
        execution
        and execution.state != "FAILED"
        and active_stage
        and active_stage_details.get("started_at")
        and not active_stage_details.get("finished_at")
    ):
        active_step = {
            "extracting": "data_ingestion.file_import_extraction",
            "profiling": "data_ingestion.data_profiling",
            "validating": "data_ingestion.data_validation",
            "quality": "data_engineering.data_quality_assessment",
            "transforming": "data_engineering.data_cleaning",
            "loading": "data_engineering.canonical_data_integration",
        }.get(active_stage)
        if active_step:
            step_states[active_step] = "running"

    if analysis_status == "COMPLETED":
        for step in (
            "data_intelligence.customer_segmentation",
            "data_intelligence.churn_prediction",
            "data_intelligence.ai_recommendations",
            "data_intelligence.customer_intelligence_dashboard",
        ):
            step_states[step] = "complete"
        step_states["data_intelligence.explainable_ai"] = "needs_attention"
    elif analysis_status == "FEATURE_ENGINEERING":
        step_states["data_intelligence.customer_segmentation"] = "running"
    elif analysis_status == "FAILED":
        step_states["data_intelligence.customer_segmentation"] = "failed"

    if completion_is_current:
        for step in STEP_ORDER:
            step_states[step] = "complete"
        step_states["data_intelligence.explainable_ai"] = "needs_attention"
        current_step = "review_complete"
        phase = "complete"
        workflow_status = "COMPLETED"
    else:
        workflow_status = "IN_PROGRESS"
        if not extraction_complete:
            phase = "data_ingestion"
            current_step = "data_ingestion.file_import_extraction"
        elif not profile_complete:
            phase = "data_ingestion"
            current_step = "data_ingestion.data_profiling"
        elif not mapping_confirmed:
            phase = "data_ingestion"
            current_step = "data_ingestion.schema_column_mapping"
        elif not validation_complete:
            phase = "data_ingestion"
            current_step = "data_ingestion.data_validation"
        elif not quality_complete:
            phase = "data_engineering"
            current_step = "data_engineering.data_quality_assessment"
        elif not preparation_complete:
            phase = "data_engineering"
            current_step = "data_engineering.data_cleaning"
        elif not integration_complete:
            phase = "data_engineering"
            current_step = "data_engineering.canonical_data_integration"
        elif analysis_status == "COMPLETED":
            phase = "data_intelligence"
            current_step = "review_complete"
        else:
            phase = "data_intelligence"
            current_step = "data_intelligence.customer_segmentation"

        if current_step in step_states and step_states[current_step] == "upcoming":
            step_states[current_step] = "current"

        if analysis_status == "FAILED":
            for step in (
                "data_intelligence.churn_prediction",
                "data_intelligence.explainable_ai",
                "data_intelligence.ai_recommendations",
            ):
                step_states[step] = "needs_attention"

    phase_states = {
        "data_ingestion": "complete" if validation_complete else "upcoming",
        "data_engineering": "complete" if integration_complete else "upcoming",
        "data_intelligence": "complete" if completion_is_current else "upcoming",
    }
    if phase != "complete":
        phase_states[phase] = (
            "needs_attention"
            if analysis_status == "FAILED" or execution_failed_at
            else "current"
        )

    return {
        "import_id": batch.id,
        "workspace_id": batch.workspace_id,
        "workflow_status": workflow_status,
        "workflow_phase": phase,
        "current_step": current_step,
        "phase_states": phase_states,
        "step_states": step_states,
        "analysis_run_id": state.analysis_run_id,
        "analysis_status": analysis_status,
        "analysis_error": analysis_error,
        "workflow_completed_at": (
            state.completed_at.isoformat() if completion_is_current else None
        ),
        "etl_execution_id": execution.id if execution else None,
        "etl_state": execution.state if execution else None,
        "etl_current_stage": execution.current_stage if execution else None,
        "source_file": {
            "name": source.original_name,
            "mime_type": source.mime_type,
            "size_bytes": source.size_bytes,
        } if source else None,
        "persisted": load if integration_complete else None,
        "quality": quality if quality_complete else None,
    }


def utcnow() -> datetime:
    return datetime.now(timezone.utc)
