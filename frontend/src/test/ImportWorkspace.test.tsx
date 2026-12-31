import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ImportWorkspace } from "@/modules/data-import/pages/ImportWorkspace";
import * as importService from "@/modules/data-import/services/import-service";
import * as intelligenceService from "@/modules/data-import/services/intelligence-service";
import type {
  ExecutionResult,
  ProfileResult,
  QualityResult,
  WorkflowSummary
} from "@/modules/data-import/types/import";
import { WORKFLOW_STEPS } from "@/modules/data-import/importPhases";
import { SessionProvider } from "@/shared/session/SessionContext";
import {
  ACCESS_TOKEN_STORAGE_KEY,
  WORKSPACE_ID_STORAGE_KEY,
  clearSession
} from "@/shared/auth/session-service";

vi.mock("@/app/config/environment", () => ({
  environment: { apiBaseUrl: "http://localhost:8000/api/v1" }
}));

vi.mock("@/modules/data-import/services/import-service", () => ({
  RESTART_WORKFLOW_EVENT: "nextlytics:restart-workflow",
  restartImport: vi.fn(),
  getImport: vi.fn(),
  getProfile: vi.fn(),
  getMapping: vi.fn(),
  getQuality: vi.fn(),
  getExecution: vi.fn(),
  getWorkflow: vi.fn(),
  computeProfile: vi.fn(),
  confirmMapping: vi.fn(),
  validateImport: vi.fn(),
  computeQuality: vi.fn(),
  deleteImport: vi.fn(),
  persistImport: vi.fn(),
  runImport: vi.fn(),
  completeWorkflow: vi.fn()
}));

vi.mock("@/modules/data-import/services/intelligence-service", () => ({
  getAnalysisHistory: vi.fn().mockResolvedValue([]),
  getAnalysisRun: vi.fn().mockResolvedValue({
    id: "analysis-1",
    status: "COMPLETED",
    experimental: true,
    evaluation_status: "experimental_unvalidated",
    model_name: "RandomForestClassifier",
    model_version: "rfm-churn-v1",
    data_fingerprint: "fingerprint",
    reference_date: "2024-03-15",
    configuration: { inactivity_days: 45, segment_count: 3 },
    error: null,
    source_import_ids: ["import-1"]
  }),
  getSegments: vi.fn().mockResolvedValue([]),
  getChurnPredictions: vi.fn().mockResolvedValue([]),
  getRecommendations: vi.fn().mockResolvedValue([]),
  getAnalyticsDashboard: vi.fn().mockResolvedValue({
    analysis_run_id: "analysis-1",
    total_customers: 0,
    total_orders: 0,
    total_revenue: 0,
    average_order_value: 0,
    at_risk_customers: 0,
    last_updated: "2026-12-01T10:00:00Z",
    experimental: true,
    evaluation_status: "experimental_unvalidated"
  }),
  runAnalysis: vi.fn().mockResolvedValue({
    id: "analysis-1",
    status: "COMPLETED",
    experimental: true,
    evaluation_status: "experimental_unvalidated",
    model_name: "RandomForestClassifier",
    model_version: "rfm-churn-v1",
    data_fingerprint: "fingerprint"
  })
}));

const profile: ProfileResult = {
  import_id: "import-1",
  rows: 60,
  sheets: ["Sheet1"],
  sheet_columns: { Sheet1: ["CustomerID", "OrderID", "OrderDate"] },
  columns: [
    {
      original_name: "CustomerID",
      inferred_type: "string",
      null_percentage: 0,
      unique_count: 12,
      sample_values: ["CUST-0001"],
      suggested_field: "customer_external_id",
      suggestions: ["customer_external_id"],
      suggestion_confidences: { customer_external_id: 0.95 }
    },
    {
      original_name: "OrderID",
      inferred_type: "string",
      null_percentage: 0,
      unique_count: 60,
      sample_values: ["ORD-1001"],
      suggested_field: "order_external_id",
      suggestions: ["order_external_id"],
      suggestion_confidences: { order_external_id: 0.95 }
    },
    {
      original_name: "OrderDate",
      inferred_type: "date",
      null_percentage: 0,
      unique_count: 60,
      sample_values: ["2025-01-06"],
      suggested_field: "order_date",
      suggestions: ["order_date"],
      suggestion_confidences: { order_date: 0.9 }
    }
  ],
  dataset_structure: {
    grain: "order",
    confidence: "HIGH",
    signals: [],
    potential_duplicate_rows: 0
  }
};

function workflowAt(currentStep: string, completed = false): WorkflowSummary {
  const isReview = currentStep === "review_complete";
  const stepIndex = WORKFLOW_STEPS.findIndex((step) => step.id === currentStep);
  const stepStates = Object.fromEntries(
    WORKFLOW_STEPS.map((step, index) => [
      step.id,
      isReview
        ? step.id === "data_intelligence.explainable_ai" ? "needs_attention" : "complete"
        : index < stepIndex ? "complete" : index === stepIndex ? "current" : "upcoming"
    ])
  ) as WorkflowSummary["step_states"];
  const currentPhase = isReview ? "data_intelligence" : currentStep.startsWith("data_engineering.")
    ? "data_engineering"
    : currentStep.startsWith("data_intelligence.")
      ? "data_intelligence"
      : "data_ingestion";
  const phaseStates: WorkflowSummary["phase_states"] = {
    data_ingestion: currentPhase === "data_ingestion" ? "current" : "complete",
    data_engineering:
      currentPhase === "data_engineering" ? "current" : currentPhase === "data_intelligence" ? "complete" : "upcoming",
    data_intelligence: completed ? "complete" : currentPhase === "data_intelligence" ? "current" : "upcoming"
  };
  return {
    import_id: "import-1",
    workspace_id: "workspace-1",
    workflow_status: completed ? "COMPLETED" : "IN_PROGRESS",
    workflow_phase: completed ? "complete" : currentPhase,
    current_step: currentStep,
    phase_states: phaseStates,
    step_states: stepStates,
    analysis_run_id: isReview ? "analysis-1" : null,
    analysis_status: isReview ? "COMPLETED" : null,
    analysis_error: null,
    workflow_completed_at: completed ? "2026-12-01T10:00:00Z" : null,
    etl_execution_id: "execution-1",
    etl_state: "AWAITING_MAPPING",
    etl_current_stage: "awaiting_mapping",
    source_file: { name: "crm_clean.csv", mime_type: "text/csv", size_bytes: 4096 },
    persisted: null,
    quality: null
  };
}

const currentQuality: QualityResult = {
  import_id: "import-1",
  not_available: false,
  score: 90,
  completeness: 100,
  uniqueness: 75,
  validity: 90,
  consistency: 95,
  issues: []
};

function executionWithValidation(state = "VALIDATING"): ExecutionResult {
  return {
    import_id: "import-1",
    execution_id: "execution-1",
    workspace_id: "workspace-1",
    state,
    current_stage: "validating",
    import_status: state,
    started_at: "2026-12-01T09:00:00Z",
    finished_at: null,
    error: null,
    stages: {},
    artifacts: { mapping_fingerprint: "mapping-current" },
    reports: {
      attempt: 2,
      validation: {
        valid: true,
        issues: [],
        mapping_fingerprint: "mapping-current",
        attempt: 2
      }
    }
  };
}

function renderWorkspace(
  routeWorkspaceId = "workspace-1",
  selectedWorkspaceId = routeWorkspaceId,
  locationState: unknown = null
) {
  localStorage.setItem(WORKSPACE_ID_STORAGE_KEY, selectedWorkspaceId);
  return render(
    <SessionProvider>
      <MemoryRouter initialEntries={[{
        pathname: `/dashboard/workspace/${encodeURIComponent(routeWorkspaceId)}/imports/import-1`,
        state: locationState
      }]}>
        <Routes>
          <Route
            path="/dashboard/workspace/:workspaceId/imports/:importId"
            element={<ImportWorkspace />}
          />
          <Route
            path="/dashboard/workspace/:workspaceId/imports"
            element={<h1>Imports destination</h1>}
          />
        </Routes>
      </MemoryRouter>
    </SessionProvider>
  );
}

describe("ImportWorkspace", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    clearSession();
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, "workspace-token");
    localStorage.setItem(WORKSPACE_ID_STORAGE_KEY, "workspace-1");
    fetchMock.mockReset();
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({
        id: "user-1",
        email: "person@example.com"
      }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify([
        { id: "workspace-1", name: "My workspace" }
      ]), { status: 200, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);
    vi.mocked(importService.getImport).mockResolvedValue({
      id: "import-1",
      name: "crm_clean.csv",
      status: "MAPPING_REQUIRED"
    });
    vi.mocked(importService.getProfile).mockResolvedValue(profile);
    vi.mocked(importService.getMapping).mockResolvedValue({
      import_id: "import-1",
      suggestions: {},
      mapping: {},
      sheet_mappings: {},
      not_available: false,
      artifacts: {}
    });
    vi.mocked(importService.getQuality).mockResolvedValue({
      import_id: "import-1",
      not_available: true,
      score: 0,
      completeness: 0,
      uniqueness: 0,
      validity: 0,
      consistency: 0,
      issues: []
    });
    vi.mocked(importService.getExecution).mockResolvedValue({
      import_id: "import-1",
      execution_id: "execution-1",
      workspace_id: "workspace-1",
      state: "AWAITING_MAPPING",
      current_stage: "awaiting_mapping",
      import_status: "MAPPING_REQUIRED",
      started_at: "2026-12-01T09:00:00Z",
      finished_at: null,
      error: null,
      stages: {},
      artifacts: {},
      reports: {}
    });
    vi.mocked(importService.getWorkflow).mockResolvedValue(
      workflowAt("data_ingestion.schema_column_mapping")
    );
    vi.mocked(importService.deleteImport).mockResolvedValue();
  });

  it("hydrates the profile into the unified three-phase workflow", async () => {
    renderWorkspace();

    expect(await screen.findByRole("heading", { name: "Map fields" })).toBeTruthy();
    expect(screen.getByText("crm_clean.csv")).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "Import workflow progress" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Data Ingestion/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Data Engineering/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Data Intelligence/ })).toBeTruthy();
    expect(screen.queryByText(/Reviewing saved results:/)).toBeNull();
    expect(screen.queryByRole("progressbar", { name: /Playback progress/ })).toBeNull();
    expect(screen.queryByRole("navigation", { name: "Primary navigation" })).toBeNull();
    expect(screen.getByRole("button", { name: "Exit workflow" })).toBeTruthy();
    const mappingItem = screen.getByRole("button", {
      name: "Schema & Column Mapping, current"
    }).closest("li") as HTMLLIElement;
    expect(mappingItem.className).toContain("is-processing");

    const customerSelect = screen.getByLabelText(
      "Canonical field for CustomerID"
    ) as HTMLSelectElement;
    expect(customerSelect.value).toBe("customer_external_id");
    expect(importService.getWorkflow).toHaveBeenCalledWith("import-1", "workspace-1");
  });

  it("plays saved extraction and profiling results before stopping at mapping", async () => {
    renderWorkspace("workspace-1", "workspace-1", { startWorkflowPlayback: true });

    expect(await screen.findByRole("heading", {
      name: "File Import & Extraction"
    })).toBeTruthy();
    expect(screen.getByRole("button", {
      name: /Schema & Column Mapping, upcoming/
    })).toBeTruthy();
    const profilingItem = screen.getByRole("button", {
      name: "Data Profiling, upcoming"
    }).closest("li") as HTMLLIElement;
    expect(profilingItem.className).not.toContain("is-line-filled");
    expect(screen.queryByRole("heading", { name: "Map fields" })).toBeNull();
    expect(importService.confirmMapping).not.toHaveBeenCalled();
    expect(importService.validateImport).not.toHaveBeenCalled();

    expect(await screen.findByText(
      "60 rows across 3 detected columns.",
      {},
      { timeout: 6000 }
    )).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Data Profiling" })).toBeTruthy();
    expect(screen.getByRole("button", {
      name: "Data Profiling, complete"
    }).closest("li")?.className).toContain("is-line-filled");

    expect(await screen.findByRole("heading", { name: "Map fields" }, {
      timeout: 8000
    })).toBeTruthy();
    expect(sessionStorage.getItem("nextlytics.playback.import-1")).toBe("1");
    expect(importService.confirmMapping).not.toHaveBeenCalled();
    expect(importService.validateImport).not.toHaveBeenCalled();
    expect(importService.computeQuality).not.toHaveBeenCalled();
    expect(importService.persistImport).not.toHaveBeenCalled();
    expect(importService.runImport).not.toHaveBeenCalled();
    expect(intelligenceService.runAnalysis).not.toHaveBeenCalled();
    expect(importService.completeWorkflow).not.toHaveBeenCalled();
  }, 12000);

  it("lets a user skip saved-result playback and resume at the backend current step", async () => {
    renderWorkspace("workspace-1", "workspace-1", { startWorkflowPlayback: true });

    expect(await screen.findByRole("heading", {
      name: "File Import & Extraction"
    })).toBeTruthy();
    fireEvent.click(await screen.findByRole("button", { name: "Skip playback" }));

    expect(await screen.findByRole("heading", { name: "Map fields" })).toBeTruthy();
    expect(importService.getWorkflow).toHaveBeenCalledTimes(1);
    expect(importService.confirmMapping).not.toHaveBeenCalled();
    expect(importService.validateImport).not.toHaveBeenCalled();
  }, 12000);

  it("allows worked-step navigation after playback is skipped", async () => {
    renderWorkspace("workspace-1", "workspace-1", { startWorkflowPlayback: true });

    expect(await screen.findByRole("heading", {
      name: "File Import & Extraction"
    })).toBeTruthy();
    fireEvent.click(await screen.findByRole("button", { name: "Skip playback" }));
    expect(await screen.findByRole("heading", { name: "Map fields" })).toBeTruthy();

    const profilingNav = screen.getByRole("button", {
      name: "Data Profiling, complete"
    });
    expect((profilingNav as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(profilingNav);

    expect(screen.getAllByRole("heading", { name: "Data Profiling" }).length)
      .toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Next" })).toBeTruthy();
    expect(importService.confirmMapping).not.toHaveBeenCalled();
    expect(importService.validateImport).not.toHaveBeenCalled();
  }, 12000);

  it("keeps playback progress isolated from navigation clicks", async () => {
    renderWorkspace("workspace-1", "workspace-1", { startWorkflowPlayback: true });

    expect(await screen.findByRole("heading", {
      name: "File Import & Extraction"
    })).toBeTruthy();
    expect(await screen.findByRole("heading", {
      name: "Data Profiling"
    }, { timeout: 6000 })).toBeTruthy();

    const extractionNav = screen.getByRole("button", {
      name: "File Import & Extraction, complete"
    });
    // Completed steps remain clickable during playback
    expect((extractionNav as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(extractionNav);

    // Clicking a completed step shows its content in the body
    expect(screen.getByRole("heading", { name: "File Import & Extraction" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Data Profiling" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Map fields" })).toBeNull();
    expect(screen.getByRole("button", { name: "Skip playback" })).toBeTruthy();

    // Playback continues in background; eventually reaches mapping
    expect(await screen.findByRole("heading", {
      name: "Map fields"
    }, { timeout: 8000 })).toBeTruthy();
    expect(importService.confirmMapping).not.toHaveBeenCalled();
    expect(importService.validateImport).not.toHaveBeenCalled();
  }, 12000);

  it("skips playback when reduced motion is preferred", async () => {
    const originalMatchMedia = Object.getOwnPropertyDescriptor(window, "matchMedia");
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn().mockReturnValue({ matches: true })
    });

    try {
      renderWorkspace("workspace-1", "workspace-1", { startWorkflowPlayback: true });

      expect(await screen.findByRole("heading", { name: "Map fields" })).toBeTruthy();
      expect(screen.queryByText(/Reviewing saved results:/)).toBeNull();
      expect(importService.confirmMapping).not.toHaveBeenCalled();
      expect(importService.validateImport).not.toHaveBeenCalled();
    } finally {
      if (originalMatchMedia) {
        Object.defineProperty(window, "matchMedia", originalMatchMedia);
      } else {
        Reflect.deleteProperty(window, "matchMedia");
      }
    }
  });

  it("keeps workflow navigation visible while presenting verified ingestion completion", async () => {
    const mappingStep = workflowAt("data_ingestion.schema_column_mapping");
    const validationStep = workflowAt("data_ingestion.data_validation");
    vi.mocked(importService.getWorkflow)
      .mockResolvedValueOnce(mappingStep)
      .mockResolvedValue(validationStep);
    vi.mocked(importService.confirmMapping).mockResolvedValue({
      import_id: "import-1",
      confirmed: true,
      mapping: {},
      sheet_mappings: {}
    });

    renderWorkspace();

    expect(await screen.findByRole("heading", { name: "Map fields" })).toBeTruthy();
    const workflowNavigation = screen.getByRole("navigation", {
      name: "Import workflow progress"
    });
    expect(screen.getByRole("button", {
      name: /Data Ingestion, current, 2 of 4 substeps complete/
    })).toBeTruthy();
    expect(within(screen.getByLabelText("Workflow navigation")).queryByText("Complete"))
      .toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Confirm Mapping" }));

    await waitFor(() => expect(importService.confirmMapping).toHaveBeenCalledWith(
      "import-1",
      "workspace-1",
      expect.any(Object)
    ));
    expect(screen.getByRole("heading", { name: "Data Validation" })).toBeTruthy();
    expect(screen.getByRole("navigation", {
      name: "Import workflow progress"
    })).toBe(workflowNavigation);
    expect(screen.getByRole("button", {
      name: /Data Ingestion, current, 3 of 4 substeps complete/
    })).toBeTruthy();
    expect(await within(screen.getByLabelText("Workflow navigation")).findByRole("button", {
      name: "Validate Data"
    })).toBeTruthy();
    expect((screen.getByRole("button", {
      name: "Data Validation, current"
    }) as HTMLButtonElement).disabled).toBe(false);

    expect(await screen.findByRole("heading", { name: "Validate" })).toBeTruthy();
    expect(screen.getByRole("navigation", {
      name: "Import workflow progress"
    })).toBe(workflowNavigation);
  });

  it("presents validation success before allowing progression to Data Engineering", async () => {
    const validationStep = workflowAt("data_ingestion.data_validation");
    const qualityStep = workflowAt("data_engineering.data_quality_assessment");
    vi.mocked(importService.getWorkflow)
      .mockResolvedValueOnce(validationStep)
      .mockResolvedValue(qualityStep);
    vi.mocked(importService.getMapping).mockResolvedValue({
      import_id: "import-1",
      suggestions: {},
      mapping: {
        CustomerID: "customer_external_id",
        OrderID: "order_external_id",
        OrderDate: "order_date"
      },
      sheet_mappings: {},
      not_available: false,
      artifacts: {}
    });
    vi.mocked(importService.validateImport).mockResolvedValue({
      import_id: "import-1",
      valid: true,
      issues: []
    });

    renderWorkspace();

    expect(await screen.findByRole("heading", { name: "Validate" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Validate Data" }));

    await waitFor(() => expect(importService.validateImport).toHaveBeenCalledWith(
      "import-1",
      "workspace-1"
    ));
    expect(screen.getByRole("heading", { name: "Validate" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Working…" })).toBeTruthy();
    const validationItem = screen.getByRole("button", {
      name: /Data Validation, current/
    }).closest("li") as HTMLLIElement;
    expect(validationItem.className).toContain("is-processing");
    expect(within(screen.getByLabelText("Workflow navigation")).queryByText("Complete"))
      .toBeNull();
    expect((screen.getByRole("button", {
      name: /Data Engineering, upcoming/
    }) as HTMLButtonElement).disabled).toBe(true);

    expect(await within(screen.getByLabelText("Workflow navigation")).findByRole("button", {
      name: "Generate Quality Report"
    }, {
      timeout: 3000
    })).toBeTruthy();
    expect(screen.getByRole("button", {
      name: /Data Engineering, current/
    })).toBeTruthy();

    expect(await screen.findByRole("heading", { name: "Quality" })).toBeTruthy();
  });

  it("does not report an incomplete resumed ingestion step as complete", async () => {
    vi.mocked(importService.getWorkflow).mockResolvedValue(
      workflowAt("data_ingestion.data_validation")
    );

    renderWorkspace();

    expect(await screen.findByRole("heading", { name: "Validate" })).toBeTruthy();
    expect(within(screen.getByLabelText("Workflow navigation")).queryByText("Complete"))
      .toBeNull();
    expect(importService.validateImport).not.toHaveBeenCalled();
  });

  it("replaces the ingestion substep navigation when a later phase is active", async () => {
    vi.mocked(importService.getWorkflow).mockResolvedValue(
      workflowAt("data_engineering.data_quality_assessment")
    );

    renderWorkspace();

    expect(await screen.findByRole("heading", { name: "Quality" })).toBeTruthy();
    expect(screen.queryByRole("list", {
      name: "data ingestion substeps"
    })).toBeNull();
    expect(screen.getByRole("list", {
      name: "data engineering substeps"
    })).toBeTruthy();
  });

  it("skips the reveal delay when reduced motion is preferred", async () => {
    const originalMatchMedia = Object.getOwnPropertyDescriptor(window, "matchMedia");
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn().mockReturnValue({ matches: true })
    });

    try {
      renderWorkspace();

      expect(await screen.findByRole("heading", { name: "Map fields" })).toBeTruthy();
      fireEvent.click(screen.getByRole("button", {
        name: "Data Profiling, complete"
      }));

      expect(await within(screen.getByLabelText("Workflow navigation")).findByText("Complete"))
        .toBeTruthy();
    } finally {
      if (originalMatchMedia) {
        Object.defineProperty(window, "matchMedia", originalMatchMedia);
      } else {
        Reflect.deleteProperty(window, "matchMedia");
      }
    }
  });

  it("uses the nested route workspace when restoring workflow data", async () => {
    vi.mocked(importService.getWorkflow).mockResolvedValue({
      ...workflowAt("data_ingestion.schema_column_mapping"),
      workspace_id: "workspace-2"
    });
    renderWorkspace("workspace-2", "workspace-1");

    expect(await screen.findByRole("heading", { name: "Map fields" })).toBeTruthy();
    expect(importService.getImport).toHaveBeenCalledWith("import-1", "workspace-2");
    expect(importService.getWorkflow).toHaveBeenCalledWith("import-1", "workspace-2");
  });

  it("returns to Imports without deleting the import", async () => {
    renderWorkspace();
    await screen.findByRole("heading", { name: "Map fields" });

    fireEvent.click(screen.getByRole("button", { name: "Exit workflow" }));

    expect(await screen.findByRole("heading", { name: "Imports destination" })).toBeTruthy();
    expect(importService.deleteImport).not.toHaveBeenCalled();
  });

  it("restores the current quality assessment and its persisted score", async () => {
    vi.mocked(importService.getMapping).mockResolvedValue({
      import_id: "import-1",
      suggestions: {},
      mapping: {
        CustomerID: "customer_external_id",
        OrderID: "order_external_id",
        OrderDate: "order_date"
      },
      sheet_mappings: {},
      not_available: false,
      artifacts: {}
    });
    vi.mocked(importService.getQuality).mockResolvedValue(currentQuality);
    vi.mocked(importService.getExecution).mockResolvedValue(executionWithValidation());
    vi.mocked(importService.getWorkflow).mockResolvedValue(
      workflowAt("data_engineering.data_quality_assessment")
    );

    renderWorkspace();

    expect(await screen.findByRole("heading", { name: "Quality" })).toBeTruthy();
    expect(screen.getByText("Overall score").parentElement?.querySelector("strong")?.textContent)
      .toBe("90%");
    expect(screen.getByRole("meter", { name: "Completeness" }).getAttribute("aria-valuenow"))
      .toBe("100");
  });

  it("uses the combined backend operation for preparation and integration", async () => {
    const initialWorkflow = workflowAt("data_engineering.data_cleaning");
    const nextWorkflow = workflowAt("data_intelligence.customer_segmentation");
    vi.mocked(importService.getMapping).mockResolvedValue({
      import_id: "import-1",
      suggestions: {},
      mapping: {
        CustomerID: "customer_external_id",
        OrderID: "order_external_id",
        OrderDate: "order_date"
      },
      sheet_mappings: {},
      not_available: false,
      artifacts: {}
    });
    vi.mocked(importService.getQuality).mockResolvedValue(currentQuality);
    vi.mocked(importService.getExecution).mockResolvedValue(executionWithValidation());
    vi.mocked(importService.getWorkflow)
      .mockResolvedValueOnce(initialWorkflow)
      .mockResolvedValue(nextWorkflow);
    vi.mocked(importService.persistImport).mockResolvedValue({
      import_id: "import-1",
      status: "COMPLETED",
      persisted: { customers: 3, orders: 4 }
    });

    renderWorkspace();

    expect(await screen.findByRole("heading", { name: "Data Cleaning" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Prepare & Integrate Data" }));

    await waitFor(() => expect(importService.persistImport).toHaveBeenCalledWith(
      "import-1",
      "workspace-1"
    ));
    expect(await screen.findByRole("heading", { name: "Customer Segmentation" })).toBeTruthy();
  });

  it("persists Review & Complete without repeating canonical integration", async () => {
    vi.mocked(importService.getWorkflow).mockResolvedValue(
      workflowAt("review_complete")
    );
    vi.mocked(importService.getMapping).mockResolvedValue({
      import_id: "import-1",
      suggestions: {},
      mapping: {
        CustomerID: "customer_external_id",
        OrderID: "order_external_id",
        OrderDate: "order_date"
      },
      sheet_mappings: {},
      not_available: false,
      artifacts: {}
    });
    vi.mocked(importService.getQuality).mockResolvedValue(currentQuality);
    vi.mocked(importService.getExecution).mockResolvedValue(executionWithValidation("COMPLETED"));
    vi.mocked(importService.completeWorkflow).mockResolvedValue(
      workflowAt("review_complete", true)
    );

    renderWorkspace();

    expect(await screen.findByRole("heading", { name: "Review & Complete" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Complete Workflow" }));

    await waitFor(() => expect(importService.completeWorkflow).toHaveBeenCalledWith(
      "import-1",
      "workspace-1",
      "analysis-1"
    ));
    expect(importService.persistImport).not.toHaveBeenCalled();
    expect(await screen.findByText(/Workflow complete\. Your data and results remain/)).toBeTruthy();
  });

  it("sends the configurable analysis settings and initiating import", async () => {
    const readyForAnalysis = workflowAt("data_intelligence.customer_segmentation");
    const analysisComplete = workflowAt("review_complete");
    vi.mocked(importService.getWorkflow)
      .mockResolvedValueOnce(readyForAnalysis)
      .mockResolvedValue(analysisComplete);
    vi.mocked(importService.getMapping).mockResolvedValue({
      import_id: "import-1",
      suggestions: {},
      mapping: {
        CustomerID: "customer_external_id",
        OrderID: "order_external_id",
        OrderDate: "order_date"
      },
      sheet_mappings: {},
      not_available: false,
      artifacts: {}
    });
    vi.mocked(importService.getQuality).mockResolvedValue(currentQuality);
    vi.mocked(importService.getExecution).mockResolvedValue(executionWithValidation("COMPLETED"));

    renderWorkspace();

    expect(await screen.findByRole("heading", { name: "Customer Segmentation" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Reference date/), {
      target: { value: "2024-03-15" }
    });
    fireEvent.change(screen.getByLabelText("Inactivity days"), {
      target: { value: "45" }
    });
    fireEvent.change(screen.getByLabelText(/Segment count/), {
      target: { value: "3" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Run intelligence analysis" }));

    await waitFor(() => expect(intelligenceService.runAnalysis).toHaveBeenCalledWith(
      "workspace-1",
      {
        import_id: "import-1",
        reference_date: "2024-03-15",
        inactivity_days: 45,
        segment_count: 3
      }
    ));
  });

  it("blocks mapping continuation when required canonical fields are missing", async () => {
    renderWorkspace();
    const orderDateSelect = (await screen.findByLabelText(
      "Canonical field for OrderDate"
    )) as HTMLSelectElement;
    fireEvent.change(orderDateSelect, { target: { value: "" } });

    expect((screen.getByRole("button", { name: "Confirm Mapping" }) as HTMLButtonElement).disabled)
      .toBe(true);
    expect(screen.getByText(/Required field "order_date" is not mapped/)).toBeTruthy();
  });

  function mockConfirmedMapping() {
    vi.mocked(importService.getMapping).mockResolvedValue({
      import_id: "import-1",
      suggestions: {},
      mapping: {
        CustomerID: "customer_external_id",
        OrderID: "order_external_id",
        OrderDate: "order_date"
      },
      sheet_mappings: {},
      not_available: false,
      artifacts: {}
    });
  }

  const allRejectedQuality: QualityResult = {
    ...currentQuality,
    classification: {
      total_rows: 4,
      valid: 0,
      warning: 0,
      rejected: 4,
      duplicate_already_processed: 0
    },
    gate: { can_proceed: false, blocking_codes: ["IDENTIFIER_MISSING"] }
  };

  it("blocks integration when quality rejects every record", async () => {
    mockConfirmedMapping();
    vi.mocked(importService.getQuality).mockResolvedValue(allRejectedQuality);
    vi.mocked(importService.getExecution).mockResolvedValue(executionWithValidation());
    vi.mocked(importService.getWorkflow).mockResolvedValue(
      workflowAt("data_engineering.data_cleaning")
    );

    renderWorkspace();

    expect(await screen.findByText(/No eligible records remain/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Prepare & Integrate Data" }));
    expect(importService.persistImport).not.toHaveBeenCalled();
  });

  it("proceeds with partial acceptance when eligible records remain", async () => {
    mockConfirmedMapping();
    vi.mocked(importService.getQuality).mockResolvedValue({
      ...currentQuality,
      classification: {
        total_rows: 100,
        valid: 90,
        warning: 5,
        rejected: 5,
        duplicate_already_processed: 0
      },
      gate: { can_proceed: true, blocking_codes: ["REQUIRED_ATTRIBUTE_MISSING"] }
    });
    vi.mocked(importService.getExecution).mockResolvedValue(executionWithValidation());
    const initialWorkflow = workflowAt("data_engineering.data_cleaning");
    vi.mocked(importService.getWorkflow)
      .mockResolvedValueOnce(initialWorkflow)
      .mockResolvedValue(workflowAt("data_intelligence.customer_segmentation"));
    vi.mocked(importService.persistImport).mockResolvedValue({
      import_id: "import-1",
      status: "COMPLETED",
      persisted: { customers: 3, orders: 4 }
    });

    renderWorkspace();

    expect(await screen.findByRole("heading", { name: "Data Cleaning" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Prepare & Integrate Data" }));

    await waitFor(() => expect(importService.persistImport).toHaveBeenCalledWith(
      "import-1",
      "workspace-1"
    ));
  });

  it("surfaces quality report fetch errors in the panel", async () => {
    mockConfirmedMapping();
    vi.mocked(importService.getQuality).mockRejectedValue(new Error("quality backend down"));
    vi.mocked(importService.getExecution).mockResolvedValue(executionWithValidation());
    vi.mocked(importService.getWorkflow).mockResolvedValue(
      workflowAt("data_engineering.data_quality_assessment")
    );

    renderWorkspace();

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("quality backend down");
  });

  it("does not compute quality while validation has not passed", async () => {
    mockConfirmedMapping();
    vi.mocked(importService.getQuality).mockResolvedValue({
      import_id: "import-1",
      not_available: true,
      score: 0,
      completeness: 0,
      uniqueness: 0,
      validity: 0,
      consistency: 0,
      issues: []
    });
    const execution = executionWithValidation();
    execution.reports = {
      ...execution.reports,
      validation: { valid: false, issues: [], attempt: 2 }
    };
    vi.mocked(importService.getExecution).mockResolvedValue(execution);
    vi.mocked(importService.getWorkflow).mockResolvedValue(
      workflowAt("data_engineering.data_quality_assessment")
    );

    renderWorkspace();

    const button = (await screen.findByRole("button", {
      name: "Check quality"
    })) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.click(button);
    expect(importService.computeQuality).not.toHaveBeenCalled();
    expect(screen.getByText(/Current validation must pass/)).toBeTruthy();
  });
});
