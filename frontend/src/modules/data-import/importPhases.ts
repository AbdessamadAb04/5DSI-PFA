export const WORKFLOW_PHASES = [
  { id: "data_ingestion", label: "Data Ingestion" },
  { id: "data_engineering", label: "Data Engineering" },
  { id: "data_intelligence", label: "Data Intelligence" }
] as const;

export const WORKFLOW_STEPS = [
  {
    id: "data_ingestion.file_import_extraction",
    phase: "data_ingestion",
    label: "File Import & Extraction"
  },
  {
    id: "data_ingestion.data_profiling",
    phase: "data_ingestion",
    label: "Data Profiling"
  },
  {
    id: "data_ingestion.schema_column_mapping",
    phase: "data_ingestion",
    label: "Schema & Column Mapping"
  },
  {
    id: "data_ingestion.data_validation",
    phase: "data_ingestion",
    label: "Data Validation"
  },
  {
    id: "data_engineering.data_quality_assessment",
    phase: "data_engineering",
    label: "Data Quality Assessment"
  },
  {
    id: "data_engineering.data_cleaning",
    phase: "data_engineering",
    label: "Data Cleaning"
  },
  {
    id: "data_engineering.data_normalization_deduplication",
    phase: "data_engineering",
    label: "Data Normalization & Deduplication"
  },
  {
    id: "data_engineering.canonical_data_integration",
    phase: "data_engineering",
    label: "Canonical Data Integration"
  },
  {
    id: "data_intelligence.customer_segmentation",
    phase: "data_intelligence",
    label: "Customer Segmentation"
  },
  {
    id: "data_intelligence.churn_prediction",
    phase: "data_intelligence",
    label: "Churn Prediction"
  },
  {
    id: "data_intelligence.explainable_ai",
    phase: "data_intelligence",
    label: "Explainable AI"
  },
  {
    id: "data_intelligence.ai_recommendations",
    phase: "data_intelligence",
    label: "AI Recommendations"
  },
  {
    id: "data_intelligence.customer_intelligence_dashboard",
    phase: "data_intelligence",
    label: "Customer Intelligence Dashboard"
  }
] as const;

export type WorkflowStepId = (typeof WORKFLOW_STEPS)[number]["id"];
export type WorkflowPhaseId = (typeof WORKFLOW_PHASES)[number]["id"];
export const REVIEW_STEP_ID = "review_complete";

export function phaseForStep(stepId: string): WorkflowPhaseId {
  if (stepId === REVIEW_STEP_ID) return "data_intelligence";
  return WORKFLOW_STEPS.find((step) => step.id === stepId)?.phase ?? "data_ingestion";
}

export function stepsForPhase(phase: WorkflowPhaseId) {
  return WORKFLOW_STEPS.filter((step) => step.phase === phase);
}

export function stepLabel(stepId: string): string {
  if (stepId === REVIEW_STEP_ID) return "Review & Complete";
  return WORKFLOW_STEPS.find((step) => step.id === stepId)?.label ?? "Import workflow";
}

export function nextStep(stepId: string): string | null {
  const index = WORKFLOW_STEPS.findIndex((step) => step.id === stepId);
  if (index < 0) return null;
  return WORKFLOW_STEPS[index + 1]?.id ?? REVIEW_STEP_ID;
}

export function previousStep(stepId: string): string | null {
  if (stepId === REVIEW_STEP_ID) {
    return WORKFLOW_STEPS[WORKFLOW_STEPS.length - 1].id;
  }
  const index = WORKFLOW_STEPS.findIndex((step) => step.id === stepId);
  return index > 0 ? WORKFLOW_STEPS[index - 1].id : null;
}
