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

export type QualityIssue = {
  dimension: string;
  severity: string;
  count: number;
  description: string;
  suggested_correction?: string | null;
};

export type QualityResult = {
  import_id: string;
  not_available?: boolean;
  score: number;
  completeness: number;
  uniqueness: number;
  validity: number;
  consistency: number;
  issues: QualityIssue[];
};

export type ExecutionStage = {
  started_at?: string;
  finished_at?: string;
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
