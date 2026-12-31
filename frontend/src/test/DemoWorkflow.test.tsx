import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ImportWorkspace } from "@/modules/data-import/pages/ImportWorkspace";
import { WORKFLOW_STEPS, REVIEW_STEP_ID } from "@/modules/data-import/importPhases";
import { buildMappingPayload, validateMappingDraft } from "@/modules/data-import/mapping";
import { demoWorkflowServices } from "@/modules/demo/demoWorkflowBackend";
import { DEMO_FILE_NAME, DEMO_IMPORT_ID, DEMO_STATS, DEMO_WORKSPACE_ID } from "@/modules/demo/demoData";
import { SessionProvider } from "@/shared/session/SessionContext";
import { clearSession } from "@/shared/auth/session-service";

vi.mock("@/app/config/environment", () => ({
  environment: { apiBaseUrl: "http://localhost:8000/api/v1" }
}));

function renderDemoWorkflow() {
  return render(
    <SessionProvider>
      <MemoryRouter
        initialEntries={[
          `/dashboard/workspace/${DEMO_WORKSPACE_ID}/imports/${DEMO_IMPORT_ID}`
        ]}
      >
        <Routes>
          <Route
            path="/dashboard/workspace/:workspaceId/imports/:importId"
            element={<ImportWorkspace services={demoWorkflowServices} allowUnauthenticated />}
          />
        </Routes>
      </MemoryRouter>
    </SessionProvider>
  );
}

describe("demo workflow", () => {
  beforeEach(() => {
    clearSession();
    sessionStorage.clear();
  });

  it("uses the real three-phase workflow contract with predefined CSV fixtures", async () => {
    const [workflow, profile, mapping, quality, validation, execution, dashboard] =
      await Promise.all([
        demoWorkflowServices.getWorkflow(DEMO_IMPORT_ID, DEMO_WORKSPACE_ID),
        demoWorkflowServices.getProfile(DEMO_IMPORT_ID, DEMO_WORKSPACE_ID),
        demoWorkflowServices.getMapping(DEMO_IMPORT_ID, DEMO_WORKSPACE_ID),
        demoWorkflowServices.getQuality(DEMO_IMPORT_ID, DEMO_WORKSPACE_ID),
        demoWorkflowServices.validateImport(DEMO_IMPORT_ID, DEMO_WORKSPACE_ID),
        demoWorkflowServices.getExecution(DEMO_IMPORT_ID, DEMO_WORKSPACE_ID),
        demoWorkflowServices.getAnalyticsDashboard(DEMO_WORKSPACE_ID, "demo-analysis-1")
      ]);

    expect(workflow.workflow_status).toBe("IN_PROGRESS");
    expect(workflow.current_step).toBe(REVIEW_STEP_ID);
    expect(workflow.phase_states).toEqual({
      data_ingestion: "complete",
      data_engineering: "complete",
      data_intelligence: "complete"
    });
    expect(WORKFLOW_STEPS.every((step) => workflow.step_states[step.id] === "complete")).toBe(true);

    expect(profile.rows).toBe(52);
    expect(profile.columns).toHaveLength(14);
    expect(profile.columns.find((column) => column.original_name === "Customer_Email")?.null_percentage).toBe(25);
    expect(validateMappingDraft({ __single_sheet__: mapping.mapping ?? {} })).toEqual([]);
    expect(quality.score).toBe(DEMO_STATS.qualityScore);
    expect(validation.valid).toBe(true);
    expect(execution.state).toBe("COMPLETED");
    expect(execution.reports.load).toMatchObject({
      customers: 28,
      orders: 52,
      products: 7,
      order_items: 52
    });
    expect(dashboard.total_revenue).toBe(2164);
  });

  it("plays the real progressive workflow for the demo without sign-in", async () => {
    renderDemoWorkflow();

    expect(await screen.findByRole("button", { name: "Skip playback" })).toBeTruthy();
    expect(screen.getAllByText("Data Ingestion").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Data Engineering").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Data Intelligence").length).toBeGreaterThan(0);
    expect(screen.getAllByText(DEMO_FILE_NAME).length).toBeGreaterThan(0);
    expect(screen.queryByText("Sign in with an account that has an available workspace to continue.")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Skip playback" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Complete Workflow" })).toBeTruthy();
    });
    expect(screen.getByText("Summary")).toBeTruthy();
    expect(screen.getByText("Workspace destinations")).toBeTruthy();
    expect(screen.getByText("28")).toBeTruthy();
    expect(screen.getAllByText("52")).toHaveLength(2);
  });

  it("replays on every entry and supplies static prediction explanations", async () => {
    renderDemoWorkflow();
    expect(await screen.findByRole("button", { name: "Skip playback" })).toBeTruthy();
    expect(sessionStorage.getItem(`nextlytics.playback.${DEMO_IMPORT_ID}`)).toBe("1");

    const predictions = await demoWorkflowServices.getChurnPredictions(DEMO_WORKSPACE_ID, "demo-analysis-1");
    const explanation = await demoWorkflowServices.getPredictionExplanation(
      DEMO_WORKSPACE_ID,
      predictions[0].prediction_id
    );
    expect(explanation.main_factors).toHaveLength(3);
    expect(explanation.model_name).toBe("Demo RFM Churn Scoring");
  });
});
