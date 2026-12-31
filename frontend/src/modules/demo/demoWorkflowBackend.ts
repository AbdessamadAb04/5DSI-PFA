import {
  DEMO_CUSTOMERS,
  DEMO_FEATURE_IMPORTANCE,
  DEMO_FILE_MIME,
  DEMO_FILE_NAME,
  DEMO_FILE_SIZE,
  DEMO_IMPORT_ID,
  DEMO_PREDICTIONS,
  DEMO_STATS,
  DEMO_WORKSPACE_ID
} from "@/modules/demo/demoData";
import {
  REVIEW_STEP_ID,
  WORKFLOW_STEPS
} from "@/modules/data-import/importPhases";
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
  ValidationResult,
  WorkflowStepState,
  WorkflowSummary
} from "@/modules/data-import/types/import";
import type { WorkflowServices } from "@/modules/data-import/types/workflowServices";

const DEMO_EXECUTION_ID = "demo-execution-1";
const DEMO_ANALYSIS_ID = "demo-analysis-1";
const DEMO_FINGERPRINT = "demo-mapping-v1";
const DEMO_CREATED_AT = "2026-12-15T10:30:00.000Z";
const DEMO_COMPLETED_AT = "2026-12-15T10:31:00.000Z";
const DEMO_STARTED_AT = "2026-12-15T10:30:01.000Z";
const DEMO_MODEL_NAME = "Demo RFM Churn Scoring";
const DEMO_MODEL_VERSION = "demo-v1";
const DEMO_EVALUATION_STATUS = "simulated_demo";

const PROFILE_COLUMNS: ProfileColumn[] = [
  {
    original_name: "Order_ID",
    inferred_type: "string",
    null_percentage: 0,
    unique_count: 52,
    sample_values: ["ORD-9101", "POS-4012", "ORD-9102"],
    suggested_field: "order_external_id",
    suggestions: ["order_external_id"],
    suggestion_confidences: { order_external_id: 0.99 }
  },
  {
    original_name: "Customer_ID",
    inferred_type: "string",
    null_percentage: 0,
    unique_count: 28,
    sample_values: ["CUST-1001", "CUST-1002", "CUST-1003"],
    suggested_field: "customer_external_id",
    suggestions: ["customer_external_id"],
    suggestion_confidences: { customer_external_id: 0.99 }
  },
  {
    original_name: "Customer_Name",
    inferred_type: "string",
    null_percentage: 0,
    unique_count: 28,
    sample_values: ["Sarah Mitchell", "James Anderson", "Emily Carter"],
    suggested_field: "name",
    suggestions: ["name"],
    suggestion_confidences: { name: 0.94 }
  },
  {
    original_name: "Customer_Email",
    inferred_type: "string",
    null_percentage: 25,
    unique_count: 18,
    sample_values: ["sarah.mitchell@email.com", "james.anderson@email.com", "emily.carter@email.com"],
    suggested_field: "email",
    suggestions: ["email"],
    suggestion_confidences: { email: 0.97 }
  },
  {
    original_name: "Transaction_Date",
    inferred_type: "date",
    null_percentage: 0,
    unique_count: 52,
    sample_values: ["2025-01-12", "2025-01-18", "2025-01-25"],
    suggested_field: "order_date",
    suggestions: ["order_date"],
    suggestion_confidences: { order_date: 0.98 }
  },
  {
    original_name: "Channel",
    inferred_type: "string",
    null_percentage: 0,
    unique_count: 3,
    sample_values: ["Shopify_Online", "POS_Downtown", "POS_Suburbs"],
    suggested_field: null,
    suggestions: [],
    suggestion_confidences: {}
  },
  {
    original_name: "Product_SKU",
    inferred_type: "string",
    null_percentage: 0,
    unique_count: 7,
    sample_values: ["OIL-LAV-30", "SUP-BLK-500", "OIL-PEP-30"],
    suggested_field: "sku",
    suggestions: ["sku"],
    suggestion_confidences: { sku: 0.96 }
  },
  {
    original_name: "Product_Name",
    inferred_type: "string",
    null_percentage: 0,
    unique_count: 7,
    sample_values: ["Organic Lavender Oil 30ml", "Cold-Pressed Black Seed Oil 500ml", "Organic Peppermint Oil 30ml"],
    suggested_field: null,
    suggestions: [],
    suggestion_confidences: {}
  },
  {
    original_name: "Product_Category",
    inferred_type: "string",
    null_percentage: 0,
    unique_count: 3,
    sample_values: ["Essential Oils", "Supplements", "Skincare"],
    suggested_field: "category",
    suggestions: ["category"],
    suggestion_confidences: { category: 0.92 }
  },
  {
    original_name: "Quantity",
    inferred_type: "integer",
    null_percentage: 0,
    unique_count: 3,
    sample_values: ["2", "1", "3"],
    suggested_field: "quantity",
    suggestions: ["quantity"],
    suggestion_confidences: { quantity: 0.97 }
  },
  {
    original_name: "Unit_Price_USD",
    inferred_type: "float",
    null_percentage: 0,
    unique_count: 7,
    sample_values: ["18.00", "38.50", "16.00"],
    suggested_field: "unit_price",
    suggestions: ["unit_price"],
    suggestion_confidences: { unit_price: 0.95 }
  },
  {
    original_name: "Discount_Applied_USD",
    inferred_type: "float",
    null_percentage: 0,
    unique_count: 4,
    sample_values: ["0.00", "5.00", "10.00"],
    suggested_field: null,
    suggestions: [],
    suggestion_confidences: {}
  },
  {
    original_name: "Total_Amount_USD",
    inferred_type: "float",
    null_percentage: 0,
    unique_count: 20,
    sample_values: ["36.00", "38.50", "43.00"],
    suggested_field: "total_amount",
    suggestions: ["total_amount"],
    suggestion_confidences: { total_amount: 0.94 }
  },
  {
    original_name: "Payment_Method",
    inferred_type: "string",
    null_percentage: 0,
    unique_count: 4,
    sample_values: ["Shop Pay", "Cash", "Credit Card"],
    suggested_field: null,
    suggestions: [],
    suggestion_confidences: {}
  }
];

const SUGGESTED_MAPPING: Record<string, string> = Object.fromEntries(
  PROFILE_COLUMNS.map((column) => [column.original_name, column.suggested_field ?? ""]).filter(
    ([, target]) => Boolean(target)
  )
);

const PROFILE: ProfileResult = {
  import_id: DEMO_IMPORT_ID,
  rows: DEMO_STATS.totalRows,
  columns: PROFILE_COLUMNS,
  sheets: ["sarah_oil_health_products_raw"],
  sheet_columns: {
    sarah_oil_health_products_raw: PROFILE_COLUMNS.map((column) => column.original_name)
  },
  dataset_structure: {
    grain: "order",
    confidence: "HIGH",
    signals: [
      "unique order identifiers",
      "customer identifiers repeat across orders",
      "monetary amount column"
    ],
    potential_duplicate_rows: 0
  }
};

const VALIDATION: ValidationResult = {
  import_id: DEMO_IMPORT_ID,
  valid: true,
  issues: [
    {
      field: "Customer_Email",
      severity: "warning",
      count: 13,
      description: "Missing email values in 13 rows",
      suggested_correction: "Email is optional; these orders remain valid."
    }
  ]
};

const QUALITY: QualityResult = {
  import_id: DEMO_IMPORT_ID,
  not_available: false,
  score: DEMO_STATS.qualityScore,
  completeness: 98,
  uniqueness: 100,
  validity: 100,
  consistency: 96,
  rule_set_version: "demo-v1",
  scope: "staged_mapped",
  dataset_version: "demo-sarah-oil-v1",
  mapping_fingerprint: DEMO_FINGERPRINT,
  attempt: 1,
  classification: {
    total_rows: DEMO_STATS.totalRows,
    valid: DEMO_STATS.totalRows - 13,
    warning: 13,
    rejected: 0,
    duplicate_already_processed: 0
  },
  gate: { can_proceed: true, blocking_codes: [] },
  rejection_artifact: null,
  issues: [
    {
      dimension: "Completeness",
      severity: "warning",
      count: 13,
      description: "Missing customer email addresses",
      suggested_correction: "Email is optional; keep these rows for order-level analysis."
    },
    {
      dimension: "Consistency",
      severity: "info",
      count: 11,
      description: "POS and Shopify channel labels normalized",
      suggested_correction: "Channel values folded to a consistent set."
    }
  ]
};

const PERSISTED: Record<string, number> = {
  customers: DEMO_STATS.totalCustomers,
  orders: DEMO_STATS.totalOrders,
  products: 7,
  order_items: DEMO_STATS.totalRows
};

const PREPARATION_REPORTS: Record<string, unknown> = {
  cleaning: {
    totals: {
      rows_in: DEMO_STATS.totalRows,
      rows_out: DEMO_STATS.totalRows,
      duplicates_removed: 0,
      trimmed: 13,
      blank_to_null: 13,
      invalid_to_null: 0
    }
  },
  normalization: {
    totals: {
      email: { changed: 0, failed: 0 },
      date: { changed: 0, failed: 0 },
      category: { changed: 11, failed: 0 },
      channel: { changed: 11, failed: 0 }
    }
  },
  deduplication: {
    totals: {
      rows_in: DEMO_STATS.totalRows,
      kept: DEMO_STATS.totalRows,
      removed: 0,
      unkeyed: 0,
      conflicts: 0,
      flagged: 0
    }
  },
  quality: {
    score: 91,
    completeness: 96,
    uniqueness: 100,
    validity: 100,
    consistency: 94
  },
  quality_prepared: {
    score: DEMO_STATS.qualityScore,
    completeness: 98,
    uniqueness: 100,
    validity: 100,
    consistency: 96
  }
};

function completedStage() {
  return {
    started_at: DEMO_STARTED_AT,
    finished_at: DEMO_COMPLETED_AT,
    state: "COMPLETED",
    status: "COMPLETED"
  };
}

const EXECUTION: ExecutionResult = {
  import_id: DEMO_IMPORT_ID,
  execution_id: DEMO_EXECUTION_ID,
  workspace_id: DEMO_WORKSPACE_ID,
  state: "COMPLETED",
  current_stage: "completed",
  import_status: "READY_FOR_ANALYSIS",
  started_at: DEMO_STARTED_AT,
  finished_at: DEMO_COMPLETED_AT,
  error: null,
  stages: {
    extracting: completedStage(),
    profiling: completedStage(),
    validating: completedStage(),
    cleaning: completedStage(),
    normalization: completedStage(),
    deduplication: completedStage(),
    loading: completedStage()
  },
  artifacts: {
    raw_path: `imports/${DEMO_IMPORT_ID}/raw/${DEMO_FILE_NAME}`,
    staging: ["sarah_oil_health_products_raw.parquet"],
    mapping_fingerprint: DEMO_FINGERPRINT
  },
  reports: {
    attempt: 1,
    validation: {
      valid: true,
      issues: VALIDATION.issues,
      mapping_fingerprint: DEMO_FINGERPRINT,
      attempt: 1
    },
    ...PREPARATION_REPORTS,
    load: {
      ...PERSISTED,
      attempt: 1,
      mapping_fingerprint: DEMO_FINGERPRINT
    }
  }
};

function completeStepStates(): Record<string, WorkflowStepState> {
  return Object.fromEntries(WORKFLOW_STEPS.map((step) => [step.id, "complete"]));
}

function buildWorkflow(overrides: Partial<WorkflowSummary> = {}): WorkflowSummary {
  return {
    import_id: DEMO_IMPORT_ID,
    workspace_id: DEMO_WORKSPACE_ID,
    workflow_status: "IN_PROGRESS",
    workflow_phase: "complete",
    current_step: REVIEW_STEP_ID,
    phase_states: {
      data_ingestion: "complete",
      data_engineering: "complete",
      data_intelligence: "complete"
    },
    step_states: completeStepStates(),
    analysis_run_id: DEMO_ANALYSIS_ID,
    analysis_status: "COMPLETED",
    analysis_error: null,
    workflow_completed_at: null,
    etl_execution_id: DEMO_EXECUTION_ID,
    etl_state: "COMPLETED",
    etl_current_stage: "completed",
    source_file: {
      name: DEMO_FILE_NAME,
      mime_type: DEMO_FILE_MIME,
      size_bytes: DEMO_FILE_SIZE
    },
    persisted: { ...PERSISTED },
    quality: { ...QUALITY },
    ...overrides
  };
}

function buildImportResponse(
  workflow: WorkflowSummary,
  overrides: Partial<ImportResponse> = {}
): ImportResponse {
  return {
    id: workflow.import_id,
    name: workflow.source_file?.name ?? DEMO_FILE_NAME,
    status: "READY_FOR_ANALYSIS",
    workflow_status: workflow.workflow_status,
    workflow_phase: workflow.workflow_phase,
    current_step: workflow.current_step,
    analysis_run_id: workflow.analysis_run_id,
    workflow_completed_at: workflow.workflow_completed_at,
    source_mime_type: workflow.source_file?.mime_type ?? DEMO_FILE_MIME,
    source_size_bytes: workflow.source_file?.size_bytes ?? DEMO_FILE_SIZE,
    ...overrides
  } as ImportResponse;
}

const ANALYSIS_RUN: AnalysisRunDetail = {
  id: DEMO_ANALYSIS_ID,
  status: "COMPLETED",
  experimental: true,
  evaluation_status: DEMO_EVALUATION_STATUS,
  model_name: DEMO_MODEL_NAME,
  model_version: DEMO_MODEL_VERSION,
  data_fingerprint: DEMO_FINGERPRINT,
  reference_date: "2026-12-15",
  configuration: { inactivity_days: 90, segment_count: 5 },
  error: null,
  source_import_ids: [DEMO_IMPORT_ID]
};

const ANALYSIS_HISTORY: AnalysisRunHistoryItem[] = [
  {
    id: DEMO_ANALYSIS_ID,
    status: "COMPLETED",
    created_at: DEMO_COMPLETED_AT,
    completed_at: DEMO_COMPLETED_AT,
    error: null,
    configuration: { inactivity_days: 90, segment_count: 5 },
    data_fingerprint: DEMO_FINGERPRINT,
    source_import_ids: [DEMO_IMPORT_ID]
  }
];

const SEGMENTS: SegmentResult[] = DEMO_CUSTOMERS.map((customer) => ({
  analysis_run_id: DEMO_ANALYSIS_ID,
  customer_id: customer.id,
  cluster: customer.cluster,
  label: customer.segment
}));

const PREDICTIONS: ChurnPrediction[] = DEMO_PREDICTIONS.map((prediction, index) => ({
  analysis_run_id: DEMO_ANALYSIS_ID,
  prediction_id: `demo-pred-${index + 1}`,
  customer_id: prediction.customerId,
  probability: prediction.probability,
  risk_level: prediction.risk,
  model_name: DEMO_MODEL_NAME,
  experimental: true,
  calibrated: false,
  evaluation_status: DEMO_EVALUATION_STATUS
}));

const RECOMMENDATIONS: Recommendation[] = DEMO_PREDICTIONS.filter(
  (prediction) => prediction.risk === "High"
).map((prediction, index) => ({
  id: `demo-rec-${index + 1}`,
  analysis_run_id: DEMO_ANALYSIS_ID,
  customer_id: prediction.customerId,
  recommendation_type: "Win-back offer",
  priority: "High",
  reason: prediction.recommendation,
  evidence: {
    recency_days: prediction.recencyDays,
    frequency: prediction.frequency,
    monetary: prediction.monetary,
    top_factor: prediction.topFactor
  },
  status: "open",
  created_at: DEMO_COMPLETED_AT
}));

const DASHBOARD: AnalyticsDashboard = {
  analysis_run_id: DEMO_ANALYSIS_ID,
  total_customers: DEMO_STATS.totalCustomers,
  total_orders: DEMO_STATS.totalOrders,
  total_revenue: DEMO_STATS.totalRevenue,
  average_order_value: DEMO_STATS.avgOrderValue,
  at_risk_customers: DEMO_CUSTOMERS.filter((customer) => customer.risk === "High").length,
  last_updated: DEMO_COMPLETED_AT,
  experimental: true,
  evaluation_status: DEMO_EVALUATION_STATUS
};

const ANALYSIS_RUN_RESULT: AnalysisRunResult = {
  id: DEMO_ANALYSIS_ID,
  status: "COMPLETED",
  experimental: true,
  evaluation_status: DEMO_EVALUATION_STATUS,
  model_name: DEMO_MODEL_NAME,
  model_version: DEMO_MODEL_VERSION,
  data_fingerprint: DEMO_FINGERPRINT
};

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export const demoWorkflowServices: WorkflowServices = {
  uploadDataset: async (file) =>
    buildImportResponse(buildWorkflow(), {
      name: file.name || DEMO_FILE_NAME,
      source_mime_type: file.type || DEMO_FILE_MIME,
      source_size_bytes: file.size || DEMO_FILE_SIZE
    }),

  listImports: async (): Promise<ImportListItem[]> => {
    const item = buildImportResponse(buildWorkflow());
    return [
      {
        ...item,
        created_at: DEMO_CREATED_AT,
        workflow_status: item.workflow_status ?? "IN_PROGRESS",
        workflow_phase: item.workflow_phase ?? "complete",
        current_step: item.current_step ?? REVIEW_STEP_ID,
        workflow_completed_at: item.workflow_completed_at ?? null
      }
    ];
  },

  deleteImport: async () => undefined,

  getImport: async (importId) =>
    buildImportResponse(buildWorkflow(), { id: importId || DEMO_IMPORT_ID }),

  getWorkflow: async () => buildWorkflow(),

  completeWorkflow: async () =>
    buildWorkflow({
      workflow_status: "COMPLETED",
      workflow_completed_at: DEMO_COMPLETED_AT
    }),

  computeProfile: async () => clone(PROFILE),

  getProfile: async () => clone(PROFILE),

  getMapping: async (): Promise<MappingSnapshot> => ({
    import_id: DEMO_IMPORT_ID,
    suggestions: { ...SUGGESTED_MAPPING },
    mapping: { ...SUGGESTED_MAPPING },
    sheet_mappings: {},
    not_available: false,
    artifacts: {}
  }),

  confirmMapping: async (
    _importId,
    _workspaceId,
    payload: MappingPayload
  ): Promise<MappingConfirmation> => ({
    import_id: DEMO_IMPORT_ID,
    confirmed: true,
    mapping: { ...(payload.mappings ?? SUGGESTED_MAPPING) },
    sheet_mappings: { ...(payload.sheet_mappings ?? {}) }
  }),

  validateImport: async () => clone(VALIDATION),

  getQuality: async () => clone(QUALITY),

  computeQuality: async () => clone(QUALITY),

  persistImport: async (): Promise<PersistResult> => ({
    import_id: DEMO_IMPORT_ID,
    status: "COMPLETED",
    persisted: { ...PERSISTED }
  }),

  runImport: async () => clone(EXECUTION),

  restartImport: async () => clone(EXECUTION),

  getExecution: async () => clone(EXECUTION),

  runAnalysis: async (_workspaceId, _request: AnalysisRequest) => ({
    ...ANALYSIS_RUN_RESULT
  }),

  getAnalysisRun: async () => clone(ANALYSIS_RUN),

  getAnalysisHistory: async () => clone(ANALYSIS_HISTORY),

  getSegments: async () => clone(SEGMENTS),

  getChurnPredictions: async () => clone(PREDICTIONS),

  getRecommendations: async () => clone(RECOMMENDATIONS),

  getAnalyticsDashboard: async () => clone(DASHBOARD),

  getPredictionExplanation: async (
    _workspaceId,
    predictionId
  ): Promise<PredictionExplanation> => {
    const prediction =
      PREDICTIONS.find((item) => item.prediction_id === predictionId) ?? PREDICTIONS[0];
    const customer =
      DEMO_CUSTOMERS.find((item) => item.id === prediction.customer_id) ?? DEMO_CUSTOMERS[0];
    const values: Record<string, number> = {
      "Days since last purchase (Recency)": customer.recencyDays,
      "Order frequency": customer.frequency,
      "Total monetary value": customer.monetary
    };
    return {
      prediction_id: prediction.prediction_id,
      customer_id: prediction.customer_id,
      churn_probability: prediction.probability,
      risk_level: prediction.risk_level,
      main_factors: DEMO_FEATURE_IMPORTANCE.slice(0, 3).map((factor) => ({
        feature: factor.feature,
        value: values[factor.feature] ?? 0,
        shap_value: factor.importance,
        impact: factor.direction.includes("Higher recency") ||
          factor.direction.includes("Lower frequency") ||
          factor.direction.includes("Lower spend")
          ? "increases"
          : "decreases"
      })),
      inactivity_days: customer.recencyDays,
      model_name: DEMO_MODEL_NAME,
      model_version: DEMO_MODEL_VERSION,
      experimental: true,
      evaluation_status: DEMO_EVALUATION_STATUS
    };
  }
};
