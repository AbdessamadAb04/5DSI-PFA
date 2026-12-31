export const CANONICAL_TARGETS = [
  "customer_id",
  "customer_external_id",
  "name",
  "email",
  "phone",
  "registration_date",
  "order_id",
  "order_external_id",
  "order_date",
  "total_amount",
  "status",
  "product_id",
  "product_external_id",
  "sku",
  "category",
  "unit_price",
  "quantity"
] as const;

export type CanonicalTarget = (typeof CANONICAL_TARGETS)[number];

export const REQUIRED_TARGETS: CanonicalTarget[] = [
  "customer_external_id",
  "order_external_id",
  "order_date"
];

export function isCanonicalTarget(value: string): value is CanonicalTarget {
  return (CANONICAL_TARGETS as readonly string[]).includes(value);
}

export type ImportResponse = {
  id: string;
  name: string;
  status: string;
  message?: string | null;
  workflow_status?: WorkflowStatus;
  workflow_phase?: WorkflowPhase;
  current_step?: string;
  analysis_run_id?: string | null;
  workflow_completed_at?: string | null;
  source_mime_type?: string | null;
  source_size_bytes?: number | null;
};

export type WorkflowPhase =
  | "data_ingestion"
  | "data_engineering"
  | "data_intelligence"
  | "complete";

export type WorkflowStatus = "IN_PROGRESS" | "COMPLETED";
export type WorkflowStepState =
  | "upcoming"
  | "current"
  | "running"
  | "complete"
  | "blocked"
  | "failed"
  | "needs_attention";

export type WorkflowSummary = {
  import_id: string;
  workspace_id: string;
  workflow_status: WorkflowStatus;
  workflow_phase: WorkflowPhase;
  current_step: string;
  phase_states: Record<Exclude<WorkflowPhase, "complete">, WorkflowStepState>;
  step_states: Record<string, WorkflowStepState>;
  analysis_run_id: string | null;
  analysis_status: string | null;
  analysis_error: string | null;
  workflow_completed_at: string | null;
  etl_execution_id: string | null;
  etl_state: string | null;
  etl_current_stage: string | null;
  source_file: {
    name: string;
    mime_type: string | null;
    size_bytes: number;
  } | null;
  persisted: Record<string, number | string> | null;
  quality: QualityResult | null;
};

export type ImportListItem = ImportResponse & {
  created_at: string;
  workflow_status: WorkflowStatus;
  workflow_phase: WorkflowPhase;
  current_step: string;
  workflow_completed_at: string | null;
};

export type ProfileColumn = {
  original_name: string;
  inferred_type: string;
  null_percentage: number;
  unique_count: number;
  sample_values: string[];
  suggested_field: string | null;
  suggestions: string[];
  suggestion_confidences: Record<string, number>;
};

export type DatasetStructure = {
  grain: string;
  confidence: string;
  signals: string[];
  potential_duplicate_rows: number;
};

export type ProfileResult = {
  import_id: string;
  not_available?: boolean;
  rows: number;
  columns: ProfileColumn[];
  sheets: string[];
  sheet_columns?: Record<string, string[]>;
  dataset_structure: DatasetStructure;
};

export type MappingSnapshot = {
  import_id: string;
  suggestions: Record<string, string>;
  mapping: Record<string, string>;
  sheet_mappings?: Record<string, Record<string, string>>;
  not_available: boolean;
  artifacts: Record<string, unknown>;
};

export type MappingPayload = {
  mappings: Record<string, string>;
  sheet_mappings?: Record<string, Record<string, string>>;
};

export type MappingConfirmation = {
  import_id: string;
  confirmed: boolean;
  mapping: Record<string, string>;
  sheet_mappings: Record<string, Record<string, string>>;
};

export type ValidationIssue = {
  code?: string;
  category?: string;
  field: string;
  severity: string;
  count: number;
  description: string;
  suggested_correction: string;
};

export type ValidationResult = {
  import_id?: string;
  valid: boolean;
  issues: ValidationIssue[];
};

export type QualityRowRef = {
  sheet?: string | null;
  row_number?: number | null;
  external_id?: string | null;
};

export type QualityClassification = {
  total_rows?: number;
  valid?: number;
  warning?: number;
  rejected?: number;
  duplicate_already_processed?: number;
};

export type QualityGate = {
  can_proceed?: boolean;
  blocking_codes?: string[];
};

export type QualityIssue = {
  dimension: string;
  severity: string;
  count: number;
  description: string;
  suggested_correction?: string | null;
  code?: string | null;
  entity?: string | null;
  field?: string | null;
  row_refs?: QualityRowRef[];
};

export type QualityResult = {
  import_id: string;
  not_available?: boolean;
  error?: string | null;
  score: number;
  completeness: number;
  uniqueness: number;
  validity: number;
  consistency: number;
  issues: QualityIssue[];
  rule_set_version?: string | null;
  scope?: string | null;
  dataset_version?: string | null;
  mapping_fingerprint?: string | null;
  attempt?: number | null;
  classification?: QualityClassification;
  rejection_artifact?: string | null;
  gate?: QualityGate;
};

export type ExecutionStage = {
  started_at?: string;
  finished_at?: string;
  state?: string;
  status?: string;
  [key: string]: unknown;
};

export type ExecutionResult = {
  import_id: string;
  execution_id: string;
  workspace_id: string;
  state: string;
  current_stage: string | null;
  import_status: string;
  started_at: string | null;
  finished_at: string | null;
  error: string | null;
  stages: Record<string, ExecutionStage>;
  artifacts: Record<string, unknown>;
  reports: Record<string, unknown>;
};

export type PersistResult = {
  import_id: string;
  status: string;
  persisted: Record<string, number>;
};
