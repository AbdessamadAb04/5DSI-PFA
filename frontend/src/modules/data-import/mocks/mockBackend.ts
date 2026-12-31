import {
  phaseForStep,
  REVIEW_STEP_ID,
  WORKFLOW_STEPS,
  type WorkflowPhaseId
} from "@/modules/data-import/importPhases";
import type {
  ExecutionResult,
  ImportListItem,
  ImportResponse,
  MappingConfirmation,
  MappingPayload,
  MappingSnapshot,
  PersistResult,
  ProfileColumn,
  ProfileResult,
  QualityResult,
  ValidationIssue,
  ValidationResult,
  WorkflowPhase,
  WorkflowStepState,
  WorkflowSummary
} from "@/modules/data-import/types/import";
import type {
  AnalysisRequest,
  AnalysisRunDetail,
  AnalysisRunHistoryItem,
  AnalysisRunResult,
  AnalyticsDashboard,
  ChurnPrediction,
  PredictionExplanation,
  Recommendation,
  SegmentResult
} from "@/modules/data-import/types/intelligence";

export const MOCK_WORKSPACE_ID = "mock-workspace";
export const MOCK_IMPORT_ID = "mock-import-1";

const MOCK_ANALYSIS_ID = "mock-analysis-1";
const MOCK_FINGERPRINT = "mock-mapping-v1";
const SOURCE_FILE_NAME = "customer_orders_2025.csv";
const SOURCE_MIME = "text/csv";
const SOURCE_SIZE = 2_483_712;
const ROWS = 12_840;
const CREATED_AT = "2025-06-30T08:55:00Z";

const STEP_IDS = WORKFLOW_STEPS.map((step) => step.id);
const REVIEW_CURSOR = STEP_IDS.length;

const INDEX = {
  extraction: 0,
  profiling: 1,
  mapping: 2,
  validation: 3,
  quality: 4,
  cleaning: 5,
  normalization: 6,
  integration: 7,
  segmentation: 8,
  churn: 9,
  explainable: 10,
  recommendations: 11,
  dashboard: 12
} as const;

const COLUMNS: ProfileColumn[] = [
  {
    original_name: "CustomerID",
    inferred_type: "string",
    null_percentage: 0,
    unique_count: 1240,
    sample_values: ["CUST-0001", "CUST-0002"],
    suggested_field: "customer_external_id",
    suggestions: ["customer_external_id"],
    suggestion_confidences: { customer_external_id: 0.98 }
  },
  {
    original_name: "FirstName",
    inferred_type: "string",
    null_percentage: 1.2,
    unique_count: 412,
    sample_values: ["Ava", "Liam"],
    suggested_field: "name",
    suggestions: ["name"],
    suggestion_confidences: { name: 0.72 }
  },
  {
    original_name: "LastName",
    inferred_type: "string",
    null_percentage: 1.2,
    unique_count: 530,
    sample_values: ["Johnson", "Smith"],
    suggested_field: null,
    suggestions: [],
    suggestion_confidences: {}
  },
  {
    original_name: "Email",
    inferred_type: "string",
    null_percentage: 3.4,
    unique_count: 1231,
    sample_values: ["ava.johnson@example.com"],
    suggested_field: "email",
    suggestions: ["email"],
    suggestion_confidences: { email: 0.97 }
  },
  {
    original_name: "Phone",
    inferred_type: "string",
    null_percentage: 18.6,
    unique_count: 1180,
    sample_values: ["+1 415 555 0132"],
    suggested_field: "phone",
    suggestions: ["phone"],
    suggestion_confidences: { phone: 0.9 }
  },
  {
    original_name: "SignupDate",
    inferred_type: "date",
    null_percentage: 0,
    unique_count: 720,
    sample_values: ["2023-02-14"],
    suggested_field: "registration_date",
    suggestions: ["registration_date"],
    suggestion_confidences: { registration_date: 0.88 }
  },
  {
    original_name: "OrderID",
    inferred_type: "string",
    null_percentage: 0,
    unique_count: 12840,
    sample_values: ["ORD-100001"],
    suggested_field: "order_external_id",
    suggestions: ["order_external_id"],
    suggestion_confidences: { order_external_id: 0.99 }
  },
  {
    original_name: "OrderDate",
    inferred_type: "date",
    null_percentage: 0,
    unique_count: 365,
    sample_values: ["2025-01-06"],
    suggested_field: "order_date",
    suggestions: ["order_date"],
    suggestion_confidences: { order_date: 0.96 }
  },
  {
    original_name: "ProductSKU",
    inferred_type: "string",
    null_percentage: 0.4,
    unique_count: 312,
    sample_values: ["SKU-2041"],
    suggested_field: "sku",
    suggestions: ["sku"],
    suggestion_confidences: { sku: 0.93 }
  },
  {
    original_name: "ProductName",
    inferred_type: "string",
    null_percentage: 0.4,
    unique_count: 298,
    sample_values: ["Wireless Headphones"],
    suggested_field: null,
    suggestions: [],
    suggestion_confidences: {}
  },
  {
    original_name: "Category",
    inferred_type: "string",
    null_percentage: 0.4,
    unique_count: 9,
    sample_values: ["Electronics"],
    suggested_field: "category",
    suggestions: ["category"],
    suggestion_confidences: { category: 0.85 }
  },
  {
    original_name: "Quantity",
    inferred_type: "integer",
    null_percentage: 0,
    unique_count: 12,
    sample_values: ["2"],
    suggested_field: "quantity",
    suggestions: ["quantity"],
    suggestion_confidences: { quantity: 0.9 }
  },
  {
    original_name: "UnitPrice",
    inferred_type: "float",
    null_percentage: 0.2,
    unique_count: 640,
    sample_values: ["49.99"],
    suggested_field: "unit_price",
    suggestions: ["unit_price"],
    suggestion_confidences: { unit_price: 0.94 }
  },
  {
    original_name: "OrderStatus",
    inferred_type: "string",
    null_percentage: 0,
    unique_count: 4,
    sample_values: ["delivered"],
    suggested_field: "status",
    suggestions: ["status"],
    suggestion_confidences: { status: 0.8 }
  }
];

const DATASET_STRUCTURE: ProfileResult["dataset_structure"] = {
  grain: "order",
  confidence: "HIGH",
  signals: [
    "unique order identifiers",
    "customer identifiers repeat across orders",
    "monetary amount column"
  ],
  potential_duplicate_rows: 37
};

const SUGGESTED_MAPPING: Record<string, string> = {
  CustomerID: "customer_external_id",
  FirstName: "name",
  Email: "email",
  Phone: "phone",
  SignupDate: "registration_date",
  OrderID: "order_external_id",
  OrderDate: "order_date",
  ProductSKU: "sku",
  Category: "category",
  Quantity: "quantity",
  UnitPrice: "unit_price",
  OrderStatus: "status"
};

const QUALITY: QualityResult = {
  import_id: MOCK_IMPORT_ID,
  not_available: false,
  score: 91,
  completeness: 97,
  uniqueness: 88,
  validity: 95,
  consistency: 86,
  rule_set_version: "v0.1",
  scope: "staged_mapped",
  dataset_version: "mock-dataset-v1",
  attempt: 0,
  classification: {
    total_rows: 12500,
    valid: 11883,
    warning: 580,
    rejected: 0,
    duplicate_already_processed: 37
  },
  gate: { can_proceed: true, blocking_codes: [] },
  rejection_artifact: null,
  issues: [
    {
      dimension: "Completeness",
      severity: "warning",
      count: 437,
      description: "Missing customer phone numbers",
      suggested_correction: "Phone is optional; keep these rows."
    },
    {
      dimension: "Uniqueness",
      severity: "warning",
      count: 37,
      description: "Duplicate order lines detected",
      suggested_correction: "Deduplication keeps the most complete line."
    },
    {
      dimension: "Consistency",
      severity: "info",
      count: 9,
      description: "Mixed status casing normalized",
      suggested_correction: "Values folded to lowercase."
    }
  ]
};

const INVALID_ISSUES: ValidationIssue[] = [
  {
    field: "order_date",
    severity: "error",
    count: 14,
    description: "Order dates fall outside the accepted range",
    suggested_correction: "Use ISO dates between 2000-01-01 and today."
  },
  {
    field: "unit_price",
    severity: "warning",
    count: 3,
    description: "Unit prices are negative",
    suggested_correction: "Confirm refunds or correct the source values."
  },
  {
    field: "customer_external_id",
    severity: "error",
    count: 2,
    description: "Customer identifiers are blank",
    suggested_correction: "Every order needs a customer identifier."
  }
];

const PERSISTED: Record<string, number> = {
  customers: 1240,
  orders: 12840,
  products: 312,
  order_items: 12840
};

const PREPARATION_REPORTS: Record<string, unknown> = {
  cleaning: {
    totals: {
      rows_in: 12877,
      rows_out: 12840,
      duplicates_removed: 37,
      trimmed: 214,
      blank_to_null: 96,
      invalid_to_null: 18
    }
  },
  normalization: {
    totals: {
      email: { changed: 86, failed: 4 },
      phone: { changed: 104, failed: 12 },
      status: { changed: 220, failed: 0 },
      name: { changed: 61, failed: 0 },
      date: { changed: 0, failed: 0 }
    }
  },
  deduplication: {
    totals: {
      rows_in: 12877,
      kept: 12840,
      removed: 37,
      unkeyed: 0,
      conflicts: 3,
      flagged: 2
    },
    workbook: {
      flagged: 6,
      cross_sheet_duplicates: 2,
      flagged_groups: [
        {
          email: "jordan.lee@example.com",
          customer_external_ids: ["CUST-0042", "CUST-0731"],
          sheets: ["Orders"]
        },
        {
          email: "sam.patel@example.com",
          customer_external_ids: ["CUST-0108", "CUST-0912"],
          sheets: ["Orders"]
        }
      ],
      cross_sheet_samples: [
        { values: ["CUST-0042", "ORD-100221"], sheets: ["Orders", "Returns"] }
      ]
    },
    sheets: {
      Orders: {
        conflict_samples: [
          {
            key: ["ORD-100455"],
            fields: ["quantity", "unit_price"],
            kept: { quantity: 2, unit_price: 49.99 },
            removed: [{ quantity: 1, unit_price: 49.99 }]
          }
        ]
      }
    }
  },
  quality: {
    score: 88,
    completeness: 95,
    uniqueness: 84,
    validity: 93,
    consistency: 82
  },
  quality_prepared: {
    score: 91,
    completeness: 97,
    uniqueness: 88,
    validity: 95,
    consistency: 86
  }
};

const SEGMENTS: SegmentResult[] = [
  { analysis_run_id: MOCK_ANALYSIS_ID, customer_id: "CUST-0001", cluster: 0, label: "Champions" },
  { analysis_run_id: MOCK_ANALYSIS_ID, customer_id: "CUST-0007", cluster: 0, label: "Champions" },
  { analysis_run_id: MOCK_ANALYSIS_ID, customer_id: "CUST-0042", cluster: 1, label: "Loyal" },
  { analysis_run_id: MOCK_ANALYSIS_ID, customer_id: "CUST-0108", cluster: 1, label: "Loyal" },
  { analysis_run_id: MOCK_ANALYSIS_ID, customer_id: "CUST-0215", cluster: 2, label: "Promising" },
  { analysis_run_id: MOCK_ANALYSIS_ID, customer_id: "CUST-0331", cluster: 2, label: "Promising" },
  { analysis_run_id: MOCK_ANALYSIS_ID, customer_id: "CUST-0488", cluster: 3, label: "At risk" },
  { analysis_run_id: MOCK_ANALYSIS_ID, customer_id: "CUST-0731", cluster: 3, label: "At risk" },
  { analysis_run_id: MOCK_ANALYSIS_ID, customer_id: "CUST-0912", cluster: 4, label: "Hibernating" }
];

const PREDICTIONS: ChurnPrediction[] = [
  { analysis_run_id: MOCK_ANALYSIS_ID, prediction_id: "pred-1", customer_id: "CUST-0488", probability: 0.91, risk_level: "High", model_name: "RandomForestClassifier", experimental: true, calibrated: false, evaluation_status: "experimental_unvalidated" },
  { analysis_run_id: MOCK_ANALYSIS_ID, prediction_id: "pred-2", customer_id: "CUST-0731", probability: 0.84, risk_level: "High", model_name: "RandomForestClassifier", experimental: true, calibrated: false, evaluation_status: "experimental_unvalidated" },
  { analysis_run_id: MOCK_ANALYSIS_ID, prediction_id: "pred-3", customer_id: "CUST-0912", probability: 0.72, risk_level: "Medium", model_name: "RandomForestClassifier", experimental: true, calibrated: false, evaluation_status: "experimental_unvalidated" },
  { analysis_run_id: MOCK_ANALYSIS_ID, prediction_id: "pred-4", customer_id: "CUST-0215", probability: 0.41, risk_level: "Medium", model_name: "RandomForestClassifier", experimental: true, calibrated: false, evaluation_status: "experimental_unvalidated" },
  { analysis_run_id: MOCK_ANALYSIS_ID, prediction_id: "pred-5", customer_id: "CUST-0001", probability: 0.08, risk_level: "Low", model_name: "RandomForestClassifier", experimental: true, calibrated: false, evaluation_status: "experimental_unvalidated" }
];

const RECOMMENDATIONS: Recommendation[] = [
  { id: "rec-1", analysis_run_id: MOCK_ANALYSIS_ID, customer_id: "CUST-0488", recommendation_type: "Win-back offer", priority: "High", reason: "High churn probability with recent inactivity.", evidence: { inactivity_days: 132 }, status: "open", created_at: CREATED_AT },
  { id: "rec-2", analysis_run_id: MOCK_ANALYSIS_ID, customer_id: "CUST-0731", recommendation_type: "Loyalty reminder", priority: "High", reason: "Previously loyal, now declining order frequency.", evidence: { orders_last_90_days: 0 }, status: "open", created_at: CREATED_AT },
  { id: "rec-3", analysis_run_id: MOCK_ANALYSIS_ID, customer_id: "CUST-0912", recommendation_type: "Personalized discount", priority: "Medium", reason: "Price-sensitive segment showing reduced engagement.", evidence: { discount_used_before: true }, status: "open", created_at: CREATED_AT },
  { id: "rec-4", analysis_run_id: MOCK_ANALYSIS_ID, customer_id: "CUST-0001", recommendation_type: "Upsell", priority: "Low", reason: "Strong recent purchase activity.", evidence: { orders_last_30_days: 4 }, status: "open", created_at: CREATED_AT }
];

const DASHBOARD: AnalyticsDashboard = {
  analysis_run_id: MOCK_ANALYSIS_ID,
  total_customers: 1240,
  total_orders: 12840,
  total_revenue: 1_284_000,
  average_order_value: 100,
  at_risk_customers: 214,
  last_updated: CREATED_AT,
  experimental: true,
  evaluation_status: "experimental_unvalidated"
};

const WORKSPACE_SUMMARY = {
  total_customers: 1240,
  total_orders: 12840,
  total_revenue: 1_284_000,
  average_order_value: 100,
  at_risk_customers: 214
};

type MockState = {
  cursor: number;
  completed: boolean;
  fileName: string;
  workspaceId: string;
  invalid: boolean;
  mapping: Record<string, string>;
  sheetMappings: Record<string, Record<string, string>>;
};

let state: MockState | null = null;

function queryParams(): URLSearchParams {
  return typeof window === "undefined"
    ? new URLSearchParams()
    : new URLSearchParams(window.location.search);
}

function initialCursor(): number {
  const step = queryParams().get("step");
  if (step === REVIEW_STEP_ID) return REVIEW_CURSOR;
  const index = step ? STEP_IDS.indexOf(step as (typeof STEP_IDS)[number]) : -1;
  return index >= 0 ? index : INDEX.mapping;
}

function ensureState(workspaceId?: string): MockState {
  if (!state) {
    const cursor = initialCursor();
    state = {
      cursor,
      completed: cursor === REVIEW_CURSOR,
      fileName: SOURCE_FILE_NAME,
      workspaceId: workspaceId ?? MOCK_WORKSPACE_ID,
      invalid: queryParams().get("invalid") === "1",
      mapping: {},
      sheetMappings: {}
    };
  }
  if (workspaceId) state.workspaceId = workspaceId;
  return state;
}

function cloneProfile(): ProfileResult {
  return {
    import_id: MOCK_IMPORT_ID,
    rows: ROWS,
    columns: COLUMNS.map((column) => ({
      ...column,
      sample_values: [...column.sample_values],
      suggestions: [...column.suggestions],
      suggestion_confidences: { ...column.suggestion_confidences }
    })),
    sheets: ["Orders"],
    sheet_columns: { Orders: COLUMNS.map((column) => column.original_name) },
    dataset_structure: {
      ...DATASET_STRUCTURE,
      signals: [...DATASET_STRUCTURE.signals]
    }
  };
}

function cloneQuality(): QualityResult {
  return {
    ...QUALITY,
    issues: QUALITY.issues.map((issue) => ({
      ...issue,
      row_refs: issue.row_refs?.map((ref) => ({ ...ref }))
    })),
    classification: QUALITY.classification ? { ...QUALITY.classification } : undefined,
    gate: QUALITY.gate ? { ...QUALITY.gate } : undefined
  };
}

function importStatus(current: MockState): string {
  if (current.completed) return "COMPLETED";
  if (current.cursor === INDEX.extraction) return "UPLOADED";
  if (current.cursor <= INDEX.profiling) return "PROFILED";
  if (current.cursor === INDEX.mapping) return "MAPPING_REQUIRED";
  if (current.cursor === INDEX.validation) return "VALIDATION_REQUIRED";
  if (current.cursor === INDEX.quality) return "QUALITY_PENDING";
  if (current.cursor <= INDEX.integration) return "PREPARATION_PENDING";
  return "READY_FOR_ANALYSIS";
}

function etlState(current: MockState): string {
  if (current.cursor === INDEX.extraction) return "PENDING";
  if (current.completed || current.cursor > INDEX.integration) return "COMPLETED";
  if (current.cursor <= INDEX.profiling) return "COMPLETED";
  if (current.cursor === INDEX.mapping) return "AWAITING_MAPPING";
  if (current.cursor === INDEX.validation) return "AWAITING_VALIDATION";
  return "READY_FOR_PREPARATION";
}

function etlStage(current: MockState): string | null {
  if (current.cursor === INDEX.extraction) return null;
  if (current.cursor <= INDEX.profiling) return "profiling";
  if (current.cursor === INDEX.mapping) return "awaiting_mapping";
  if (current.cursor === INDEX.validation) return "awaiting_validation";
  if (current.cursor > INDEX.integration) return "completed";
  return "awaiting_preparation";
}

function stage(started: boolean, finished: boolean) {
  return {
    ...(started ? { started_at: "2025-06-30T09:00:00Z" } : {}),
    ...(finished
      ? { finished_at: "2025-06-30T09:00:05Z", state: "COMPLETED", status: "COMPLETED" }
      : { state: "RUNNING", status: "RUNNING" })
  };
}

function buildExecution(current: MockState): ExecutionResult {
  const cursor = current.cursor;
  const validationDone = cursor > INDEX.validation;
  const engineeringDone = cursor > INDEX.integration;
  const reports: Record<string, unknown> = { attempt: 1 };

  if (validationDone) {
    reports.validation = {
      valid: !current.invalid,
      issues: current.invalid ? INVALID_ISSUES.map((issue) => ({ ...issue })) : [],
      mapping_fingerprint: MOCK_FINGERPRINT,
      attempt: 1
    };
  }
  if (engineeringDone) {
    Object.assign(reports, PREPARATION_REPORTS);
    reports.load = {
      ...PERSISTED,
      attempt: 1,
      mapping_fingerprint: MOCK_FINGERPRINT
    };
  }

  return {
    import_id: MOCK_IMPORT_ID,
    execution_id: "mock-execution-1",
    workspace_id: current.workspaceId,
    state: etlState(current),
    current_stage: etlStage(current),
    import_status: importStatus(current),
    started_at: "2025-06-30T09:00:00Z",
    finished_at: cursor > INDEX.profiling ? "2025-06-30T09:00:05Z" : null,
    error: null,
    stages: {
      extracting: stage(true, cursor > INDEX.extraction),
      profiling: stage(cursor >= INDEX.profiling, cursor > INDEX.profiling),
      validating: stage(cursor >= INDEX.validation, cursor > INDEX.validation),
      cleaning: stage(engineeringDone, engineeringDone),
      normalization: stage(engineeringDone, engineeringDone),
      deduplication: stage(engineeringDone, engineeringDone),
      loading: stage(engineeringDone, engineeringDone)
    },
    artifacts: {
      raw_path: `imports/${MOCK_IMPORT_ID}/raw/${current.fileName}`,
      staging: cursor > INDEX.extraction ? ["Orders.parquet"] : [],
      mapping_fingerprint: MOCK_FINGERPRINT
    },
    reports
  };
}

function buildWorkflow(current: MockState): WorkflowSummary {
  const cursor = current.cursor;
  const currentStep = current.completed
    ? REVIEW_STEP_ID
    : STEP_IDS[cursor] ?? REVIEW_STEP_ID;

  const stepStates: Record<string, WorkflowStepState> = {};
  STEP_IDS.forEach((id, index) => {
    stepStates[id] = current.completed || index < cursor
      ? "complete"
      : index === cursor
        ? "current"
        : "upcoming";
  });

  const phase: WorkflowPhase = current.completed
    ? "complete"
    : phaseForStep(currentStep);
  const order: WorkflowPhaseId[] = ["data_ingestion", "data_engineering", "data_intelligence"];
  const phaseIndex = order.indexOf(phase as WorkflowPhaseId);
  const phaseStates = {
    data_ingestion: current.completed || phaseIndex > 0 ? "complete" : "current",
    data_engineering:
      current.completed || phaseIndex > 1
        ? "complete"
        : phaseIndex === 1
          ? "current"
          : "upcoming",
    data_intelligence:
      current.completed || phaseIndex === 2 ? "complete" : "upcoming"
  } as WorkflowSummary["phase_states"];

  const qualityDone = cursor > INDEX.quality;
  const engineeringDone = cursor > INDEX.integration;
  const analysisDone = cursor > INDEX.segmentation;

  return {
    import_id: MOCK_IMPORT_ID,
    workspace_id: current.workspaceId,
    workflow_status: current.completed ? "COMPLETED" : "IN_PROGRESS",
    workflow_phase: phase,
    current_step: currentStep,
    phase_states: phaseStates,
    step_states: stepStates,
    analysis_run_id: analysisDone ? MOCK_ANALYSIS_ID : null,
    analysis_status: analysisDone ? "COMPLETED" : null,
    analysis_error: null,
    workflow_completed_at: current.completed ? "2025-06-30T10:00:00Z" : null,
    etl_execution_id: "mock-execution-1",
    etl_state: etlState(current),
    etl_current_stage: etlStage(current),
    source_file: {
      name: current.fileName,
      mime_type: SOURCE_MIME,
      size_bytes: SOURCE_SIZE
    },
    persisted: engineeringDone ? { ...PERSISTED } : null,
    quality: qualityDone ? cloneQuality() : null
  };
}

export function advanceMockWorkflow(): void {
  const current = ensureState();
  if (current.completed) return;
  current.cursor = Math.min(current.cursor + 1, REVIEW_CURSOR);
}

export function mockApiResponse(path: string, method: string): unknown | undefined {
  if (method.toUpperCase() !== "GET") return undefined;
  if (path === "/workspaces") {
    return [{ id: MOCK_WORKSPACE_ID, name: "Acme Retail (Mock)" }];
  }
  if (path.startsWith("/analytics/dashboard")) {
    const queryIndex = path.indexOf("?");
    const params = new URLSearchParams(queryIndex >= 0 ? path.slice(queryIndex) : "");
    if (!params.get("analysis_run_id")) {
      return { ...WORKSPACE_SUMMARY };
    }
  }
  return undefined;
}

export async function mockUploadDataset(file: File, workspaceId: string): Promise<ImportResponse> {
  const current = ensureState(workspaceId);
  current.fileName = file.name || SOURCE_FILE_NAME;
  current.cursor = INDEX.mapping;
  current.completed = false;
  current.mapping = {};
  current.sheetMappings = {};
  const workflow = buildWorkflow(current);
  return {
    id: MOCK_IMPORT_ID,
    name: current.fileName,
    status: importStatus(current),
    workflow_status: workflow.workflow_status,
    workflow_phase: workflow.workflow_phase,
    current_step: workflow.current_step,
    analysis_run_id: workflow.analysis_run_id,
    workflow_completed_at: workflow.workflow_completed_at,
    source_mime_type: SOURCE_MIME,
    source_size_bytes: file.size || SOURCE_SIZE
  };
}

export async function mockListImports(workspaceId: string): Promise<ImportListItem[]> {
  const current = ensureState(workspaceId);
  const workflow = buildWorkflow(current);
  return [
    {
      id: MOCK_IMPORT_ID,
      name: current.fileName,
      status: importStatus(current),
      created_at: CREATED_AT,
      workflow_status: workflow.workflow_status,
      workflow_phase: workflow.workflow_phase,
      current_step: workflow.current_step,
      workflow_completed_at: workflow.workflow_completed_at,
      source_mime_type: SOURCE_MIME,
      source_size_bytes: SOURCE_SIZE
    }
  ];
}

export async function mockDeleteImport(): Promise<void> {
  return undefined;
}

export async function mockGetImport(importId: string, workspaceId: string): Promise<ImportResponse> {
  const current = ensureState(workspaceId);
  const workflow = buildWorkflow(current);
  return {
    id: importId || MOCK_IMPORT_ID,
    name: current.fileName,
    status: importStatus(current),
    workflow_status: workflow.workflow_status,
    workflow_phase: workflow.workflow_phase,
    current_step: workflow.current_step,
    analysis_run_id: workflow.analysis_run_id,
    workflow_completed_at: workflow.workflow_completed_at,
    source_mime_type: SOURCE_MIME,
    source_size_bytes: SOURCE_SIZE
  };
}

export async function mockGetWorkflow(_importId: string, workspaceId: string): Promise<WorkflowSummary> {
  return buildWorkflow(ensureState(workspaceId));
}

export async function mockCompleteWorkflow(
  _importId: string,
  workspaceId: string
): Promise<WorkflowSummary> {
  const current = ensureState(workspaceId);
  current.completed = true;
  current.cursor = REVIEW_CURSOR;
  return buildWorkflow(current);
}

export async function mockComputeProfile(_importId: string, workspaceId: string): Promise<ProfileResult> {
  ensureState(workspaceId);
  return cloneProfile();
}

export async function mockGetProfile(_importId: string, workspaceId: string): Promise<ProfileResult> {
  ensureState(workspaceId);
  return cloneProfile();
}

export async function mockGetMapping(_importId: string, workspaceId: string): Promise<MappingSnapshot> {
  const current = ensureState(workspaceId);
  const confirmed = current.cursor > INDEX.mapping;
  const saved = Object.keys(current.mapping).length > 0
    ? current.mapping
    : SUGGESTED_MAPPING;
  return {
    import_id: MOCK_IMPORT_ID,
    suggestions: { ...SUGGESTED_MAPPING },
    mapping: confirmed ? { ...saved } : {},
    sheet_mappings: confirmed ? { ...current.sheetMappings } : {},
    not_available: false,
    artifacts: {}
  };
}

export async function mockConfirmMapping(
  _importId: string,
  workspaceId: string,
  payload: MappingPayload
): Promise<MappingConfirmation> {
  const current = ensureState(workspaceId);
  current.mapping = Object.keys(payload.mappings ?? {}).length > 0
    ? { ...payload.mappings }
    : { ...SUGGESTED_MAPPING };
  current.sheetMappings = payload.sheet_mappings ? { ...payload.sheet_mappings } : {};
  current.cursor = Math.max(current.cursor, INDEX.validation);
  return {
    import_id: MOCK_IMPORT_ID,
    confirmed: true,
    mapping: { ...current.mapping },
    sheet_mappings: { ...current.sheetMappings }
  };
}

export async function mockValidateImport(_importId: string, workspaceId: string): Promise<ValidationResult> {
  const current = ensureState(workspaceId);
  if (!current.invalid) {
    current.cursor = Math.max(current.cursor, INDEX.quality);
  }
  return {
    import_id: MOCK_IMPORT_ID,
    valid: !current.invalid,
    issues: current.invalid ? INVALID_ISSUES.map((issue) => ({ ...issue })) : []
  };
}

export async function mockGetQuality(_importId: string, workspaceId: string): Promise<QualityResult> {
  const current = ensureState(workspaceId);
  if (current.cursor > INDEX.quality) return cloneQuality();
  return {
    import_id: MOCK_IMPORT_ID,
    not_available: true,
    score: 0,
    completeness: 0,
    uniqueness: 0,
    validity: 0,
    consistency: 0,
    issues: []
  };
}

export async function mockComputeQuality(_importId: string, workspaceId: string): Promise<QualityResult> {
  const current = ensureState(workspaceId);
  current.cursor = Math.max(current.cursor, INDEX.cleaning);
  return cloneQuality();
}

export async function mockPersistImport(_importId: string, workspaceId: string): Promise<PersistResult> {
  const current = ensureState(workspaceId);
  current.cursor = Math.max(current.cursor, INDEX.segmentation);
  return { import_id: MOCK_IMPORT_ID, status: "COMPLETED", persisted: { ...PERSISTED } };
}

export async function mockRunImport(_importId: string, workspaceId: string): Promise<ExecutionResult> {
  const current = ensureState(workspaceId);
  current.cursor = Math.max(current.cursor, INDEX.profiling);
  return buildExecution(current);
}

export async function mockRestartImport(_importId: string, workspaceId: string): Promise<ExecutionResult> {
  const current = ensureState(workspaceId);
  current.cursor = INDEX.mapping;
  current.completed = false;
  current.mapping = {};
  current.sheetMappings = {};
  return buildExecution(current);
}

export async function mockGetExecution(_importId: string, workspaceId: string): Promise<ExecutionResult> {
  return buildExecution(ensureState(workspaceId));
}

export async function mockRunAnalysis(
  workspaceId: string,
  _request: AnalysisRequest
): Promise<AnalysisRunResult> {
  const current = ensureState(workspaceId);
  current.cursor = Math.max(current.cursor, INDEX.churn);
  return {
    id: MOCK_ANALYSIS_ID,
    status: "COMPLETED",
    experimental: true,
    evaluation_status: "experimental_unvalidated",
    model_name: "RandomForestClassifier",
    model_version: "rfm-churn-v1",
    data_fingerprint: "mock-fingerprint"
  };
}

export async function mockGetAnalysisRun(workspaceId: string): Promise<AnalysisRunDetail> {
  ensureState(workspaceId);
  return {
    id: MOCK_ANALYSIS_ID,
    status: "COMPLETED",
    experimental: true,
    evaluation_status: "experimental_unvalidated",
    model_name: "RandomForestClassifier",
    model_version: "rfm-churn-v1",
    data_fingerprint: "mock-fingerprint",
    reference_date: "2025-06-30",
    configuration: { inactivity_days: 90, segment_count: 4 },
    error: null,
    source_import_ids: [MOCK_IMPORT_ID]
  };
}

export async function mockGetAnalysisHistory(
  workspaceId: string,
  _importId: string
): Promise<AnalysisRunHistoryItem[]> {
  const current = ensureState(workspaceId);
  if (current.cursor <= INDEX.segmentation) return [];
  return [
    {
      id: MOCK_ANALYSIS_ID,
      status: "COMPLETED",
      created_at: CREATED_AT,
      completed_at: "2025-06-30T10:00:00Z",
      error: null,
      configuration: { inactivity_days: 90, segment_count: 4 },
      data_fingerprint: "mock-fingerprint",
      source_import_ids: [MOCK_IMPORT_ID]
    },
    {
      id: "mock-analysis-earlier",
      status: "COMPLETED",
      created_at: "2025-05-12T14:20:00Z",
      completed_at: "2025-05-12T14:22:00Z",
      error: null,
      configuration: { inactivity_days: 120 },
      data_fingerprint: "mock-fingerprint-earlier",
      source_import_ids: [MOCK_IMPORT_ID]
    }
  ];
}

export async function mockGetSegments(workspaceId: string): Promise<SegmentResult[]> {
  const current = ensureState(workspaceId);
  return current.cursor > INDEX.segmentation ? SEGMENTS.map((item) => ({ ...item })) : [];
}

export async function mockGetChurnPredictions(workspaceId: string): Promise<ChurnPrediction[]> {
  const current = ensureState(workspaceId);
  return current.cursor > INDEX.segmentation ? PREDICTIONS.map((item) => ({ ...item })) : [];
}

export async function mockGetPredictionExplanation(
  workspaceId: string
): Promise<PredictionExplanation> {
  ensureState(workspaceId);
  return {
    prediction_id: "pred-1",
    customer_id: "CUST-0488",
    churn_probability: 0.91,
    risk_level: "High",
    main_factors: [
      { feature: "recency_days", value: 132, shap_value: 0.31, impact: "increases" },
      { feature: "order_frequency", value: 1, shap_value: 0.18, impact: "increases" },
      { feature: "monetary_value", value: 312.4, shap_value: -0.07, impact: "decreases" }
    ],
    inactivity_days: 132,
    model_name: "RandomForestClassifier",
    model_version: "rfm-churn-v1",
    experimental: true,
    evaluation_status: "experimental_unvalidated"
  };
}

export async function mockGetRecommendations(workspaceId: string): Promise<Recommendation[]> {
  const current = ensureState(workspaceId);
  return current.cursor > INDEX.segmentation
    ? RECOMMENDATIONS.map((item) => ({ ...item }))
    : [];
}

export async function mockGetAnalyticsDashboard(workspaceId: string): Promise<AnalyticsDashboard> {
  const current = ensureState(workspaceId);
  return { ...DASHBOARD, analysis_run_id: current.cursor > INDEX.segmentation ? MOCK_ANALYSIS_ID : null };
}
