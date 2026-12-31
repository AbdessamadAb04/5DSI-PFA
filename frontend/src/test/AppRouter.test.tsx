import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/app/config/environment", () => ({
  environment: { apiBaseUrl: "http://localhost:8000/api/v1" }
}));

import { AppRouter } from "@/app/router/AppRouter";
import {
  ACCESS_TOKEN_STORAGE_KEY,
  WORKSPACE_ID_STORAGE_KEY,
  clearSession,
  getWorkspaceId
} from "@/shared/auth/session-service";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

describe("AppRouter", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    clearSession();
    localStorage.clear();
    sessionStorage.clear();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    window.history.pushState({}, "", "/");
  });

  it("renders the public home page and blocks upload until sign-in", () => {
    render(<AppRouter />);

    expect(screen.getByRole("heading", { name: /Turn Customer Data Into/i })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "How Nextlytics works" })).toBeNull();
    expect(screen.queryByLabelText("Dataset file")).toBeNull();
    expect(screen.queryByRole("button", { name: "Upload And Next" })).toBeNull();
    expect(screen.queryByText("Start with your customer data")).toBeNull();
    expect(screen.getAllByRole("link", { name: "Sign in" }).length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: "Get started" })).toBeTruthy();
  });

  it("navigates home when the navbar logo is clicked", () => {
    window.history.pushState({}, "", "/pricing");
    render(<AppRouter />);

    fireEvent.click(screen.getByRole("link", { name: "Nextlytics home" }));

    expect(screen.getByRole("heading", { name: /Turn Customer Data Into/i })).toBeTruthy();
  });

  it("redirects protected workspace pages to sign-in", () => {
    render(<AppRouter />);
    fireEvent.click(screen.getByRole("menuitem", { name: "Overview" }));

    expect(screen.getByRole("heading", { name: "Sign in to Nextlytics" })).toBeTruthy();
  });

  it("protects direct import deep links while signed out", () => {
    window.history.pushState({}, "", "/imports/import-1");
    render(<AppRouter />);

    expect(screen.getByRole("heading", { name: "Sign in to Nextlytics" })).toBeTruthy();
  });

  it("protects workspace-scoped import deep links while signed out", () => {
    window.history.pushState(
      {},
      "",
      "/dashboard/workspace/workspace-1/imports/import-1"
    );
    render(<AppRouter />);

    expect(screen.getByRole("heading", { name: "Sign in to Nextlytics" })).toBeTruthy();
  });

  it("protects the dashboard route while signed out", () => {
    window.history.pushState({}, "", "/dashboard");
    render(<AppRouter />);

    expect(screen.getByRole("heading", { name: "Sign in to Nextlytics" })).toBeTruthy();
  });

  it("shows Remember me only on the login form and leaves it unchecked by default", () => {
    window.history.pushState({}, "", "/login");
    render(<AppRouter />);

    const rememberMe = screen.getByRole("checkbox", { name: "Remember me" }) as HTMLInputElement;
    expect(rememberMe.checked).toBe(false);

    fireEvent.click(screen.getByRole("link", { name: "Create an account" }));

    expect(screen.queryByRole("checkbox", { name: "Remember me" })).toBeNull();
  });

  it("lists workspaces and opens the workspace layout with its sidebar", async () => {
    localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, "account-token");
    localStorage.setItem(WORKSPACE_ID_STORAGE_KEY, "workspace-1");
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ id: "user-1", email: "person@example.com" }))
      .mockResolvedValueOnce(jsonResponse([{ id: "workspace-1", name: "My workspace" }]))
      .mockResolvedValueOnce(
        jsonResponse([
          { id: "workspace-1", name: "My workspace" },
          { id: "workspace-2", name: "Research workspace" }
        ])
      )
      .mockResolvedValueOnce(jsonResponse({
        total_customers: 3,
        total_orders: 2,
        total_revenue: 125,
        average_order_value: 62.5,
        at_risk_customers: 0
      }))
      .mockResolvedValueOnce(jsonResponse({
        total_customers: 0,
        total_orders: 0,
        total_revenue: 0,
        average_order_value: 0,
        at_risk_customers: 0
      }))
      .mockResolvedValueOnce(jsonResponse([
        { id: "workspace-1", name: "My workspace" },
        { id: "workspace-2", name: "Research workspace" }
      ]))
      .mockResolvedValueOnce(jsonResponse({
        total_customers: 0,
        total_orders: 0,
        total_revenue: 0,
        average_order_value: 0,
        at_risk_customers: 0
      }))
      .mockResolvedValueOnce(jsonResponse([
        { id: "workspace-1", name: "My workspace" },
        { id: "workspace-2", name: "Research workspace" }
      ]))
      .mockResolvedValueOnce(jsonResponse({
        total_customers: 3,
        total_orders: 2,
        total_revenue: 125,
        average_order_value: 62.5,
        at_risk_customers: 0
      }))
      .mockResolvedValueOnce(jsonResponse({
        total_customers: 0,
        total_orders: 0,
        total_revenue: 0,
        average_order_value: 0,
        at_risk_customers: 0
      }));
    window.history.pushState({}, "", "/dashboard");

    render(<AppRouter />);

    expect(await screen.findByRole("heading", { name: "My workspace" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Your Workspaces" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Research workspace" })).toBeTruthy();
    expect(screen.getByText("Current")).toBeTruthy();
    expect(screen.getByText("3 workspaces")).toBeTruthy();
    expect(screen.getAllByText("Free plan")).toHaveLength(3);
    expect(screen.getByText("3 customers · 2 orders")).toBeTruthy();
    expect(screen.getByText("0 customers · 0 orders")).toBeTruthy();
    expect(screen.getByRole("searchbox", { name: "Search workspaces" })).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "Primary navigation" })).toBeNull();
    expect(screen.queryByRole("contentinfo")).toBeNull();
    expect(screen.getByRole("button", { name: /Open account menu/ })).toBeTruthy();
    expect(document.querySelector(".app-header--dashboard")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Nextlytics dashboard" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Dashboard" })).toBeNull();
    expect(fetchMock.mock.calls.map(([url]) => url)).toContain(
      "http://localhost:8000/api/v1/workspaces"
    );
    fireEvent.change(screen.getByRole("searchbox", { name: "Search workspaces" }), {
      target: { value: "Research" }
    });
    expect(screen.getByRole("heading", { name: "Research workspace" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "My workspace" })).toBeNull();
    expect(screen.getByText("1 of 3 workspaces")).toBeTruthy();
    fireEvent.click(screen.getByRole("link", { name: "Open workspace Research workspace" }));

    const workspaceTitle = await screen.findByRole("heading", { name: "Research workspace" });
    expect(workspaceTitle.closest(".workspace-health")).toBeTruthy();
    expect(workspaceTitle.closest(".workspace-page-header")).toBeNull();
    expect(window.location.pathname).toBe("/dashboard/workspace/workspace-2/overview");
    expect(screen.getByRole("navigation", { name: "Workspace sections" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Overview" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Dataset" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Imports" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Analytics" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Settings" })).toBeTruthy();
    expect(await screen.findByText("Awaiting dataset")).toBeTruthy();
    expect(screen.getByRole("region", { name: "Workspace health" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Database schema" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Workspace health" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Database schematisation" })).toBeNull();
    expect(screen.queryByText("DATA MODEL")).toBeNull();
    expect(screen.getByText("DATA STATUS").closest(".workspace-stat")).toBeTruthy();
    expect(screen.getByText("Workspace status").closest(".workspace-stat")).toBeTruthy();
    expect(screen.getByText("Active")).toBeTruthy();
    const statLabels = Array.from(
      document.querySelectorAll(".workspace-health-stats .workspace-stat-label"),
      (label) => label.textContent
    );
    expect(statLabels).toEqual([
      "DATA STATUS",
      "Workspace status",
      "Orders",
      "Revenue",
      "At-risk customers",
      "Customers"
    ]);
    expect(document.querySelector(".workspace-schema-empty")).toBeNull();
    expect(screen.getByText("Start with your customer data")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Imported data summary" })).toBeNull();
    const sidebar = document.querySelector(".workspace-leftbar") as HTMLElement;
    expect(sidebar.lastElementChild).toBe(
      screen.getByRole("button", { name: "Lock workspace sidebar" })
    );
    fireEvent.click(screen.getByRole("button", { name: "Lock workspace sidebar" }));
    expect(sidebar.classList.contains("is-locked")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Unlock workspace sidebar" }));
    expect(sidebar.classList.contains("is-locked")).toBe(false);
    expect(screen.queryByRole("navigation", { name: "Primary navigation" })).toBeNull();
    expect(screen.queryByRole("contentinfo")).toBeNull();
    expect(screen.getByRole("button", { name: /Open account menu/ })).toBeTruthy();
    const dashboardLogo = screen.getByRole("link", { name: "Nextlytics dashboard" });
    expect(dashboardLogo.getAttribute("href")).toBe("/dashboard");
    expect(dashboardLogo.querySelector("img")?.getAttribute("src")).toContain("Nextlytics_logo");
    fireEvent.click(screen.getByRole("link", { name: "Dataset" }));

    expect(await screen.findByText("Start with your customer data")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Research workspace" })).toBeNull();
    expect(document.querySelector(".workspace-page-header")).toBeNull();
    expect(screen.getByRole("button", { name: "Go to Imports" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Upload And Next" })).toBeNull();
    expect(window.location.pathname).toBe("/dashboard/workspace/workspace-2/dataset");
    fireEvent.click(screen.getByRole("link", { name: "Analytics" }));
    expect(await screen.findByRole("heading", { name: "Analytics" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Research workspace" })).toBeNull();
    expect(window.location.pathname).toBe("/dashboard/workspace/workspace-2/analytics");
    fireEvent.click(screen.getByRole("link", { name: "Settings" }));
    expect(await screen.findByRole("heading", { name: "Workspace Settings" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Research workspace" })).toBeNull();
    fireEvent.click(screen.getByRole("link", { name: "Nextlytics dashboard" }));
    expect(await screen.findByRole("heading", { name: "Your Workspaces" })).toBeTruthy();
    expect(window.location.pathname).toBe("/dashboard");
    expect(getWorkspaceId()).toBe("workspace-2");
  });

  it("shows workspace health and schema visualization when opening a workspace with data", async () => {
    localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, "account-token");
    localStorage.setItem(WORKSPACE_ID_STORAGE_KEY, "workspace-1");
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ id: "user-1", email: "person@example.com" }))
      .mockResolvedValueOnce(jsonResponse([{ id: "workspace-1", name: "My workspace" }]))
      .mockResolvedValueOnce(jsonResponse([{ id: "workspace-1", name: "My workspace" }]))
      .mockResolvedValueOnce(jsonResponse({
        total_customers: 12,
        total_orders: 8,
        total_revenue: 1250,
        average_order_value: 156.25,
        at_risk_customers: 2
      }))
      .mockResolvedValueOnce(jsonResponse([{ id: "workspace-1", name: "My workspace" }]))
      .mockResolvedValueOnce(jsonResponse({
        total_customers: 12,
        total_orders: 8,
        total_revenue: 1250,
        average_order_value: 156.25,
        at_risk_customers: 2
      }));
    window.history.pushState({}, "", "/dashboard");

    render(<AppRouter />);
    fireEvent.click(await screen.findByRole("link", { name: "Open workspace My workspace" }));

    const workspaceTitle = await screen.findByRole("heading", { name: "My workspace" });
    expect(workspaceTitle.closest(".workspace-health")).toBeTruthy();
    expect(screen.getByText("12")).toBeTruthy();
    expect(screen.getByText("8")).toBeTruthy();
    expect(screen.getByText("Healthy")).toBeTruthy();
    expect(screen.getByText("Workspace status").closest(".workspace-stat")).toBeTruthy();
    expect(screen.getByText("Active")).toBeTruthy();
    expect(screen.getByRole("region", { name: "Workspace health" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Database schema" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Workspace health" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Database schematisation" })).toBeNull();
    expect(screen.queryByText("DATA MODEL")).toBeNull();
    expect(screen.getByText("DATA STATUS").closest(".workspace-stat")).toBeTruthy();
    expect(screen.getByText("12 records")).toBeTruthy();
    expect(screen.getByText("8 records")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Imported data summary" })).toBeNull();
    expect(screen.queryByText("Start with your customer data")).toBeNull();
  });

  it("opens the account menu, updates the profile, and signs out", async () => {
    localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, "account-token");
    localStorage.setItem(WORKSPACE_ID_STORAGE_KEY, "workspace-1");
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({ id: "user-1", email: "person@example.com", name: "Abdessamad" })
      )
      .mockResolvedValueOnce(jsonResponse([{ id: "workspace-1", name: "My workspace" }]))
      .mockResolvedValueOnce(jsonResponse([{ id: "workspace-1", name: "My workspace" }]))
      .mockResolvedValueOnce(jsonResponse({
        total_customers: 0,
        total_orders: 0,
        total_revenue: 0,
        average_order_value: 0,
        at_risk_customers: 0
      }))
      .mockResolvedValueOnce(
        jsonResponse({ id: "user-1", email: "updated@example.com", name: "Updated Name" })
      );
    window.history.pushState({}, "", "/dashboard");

    render(<AppRouter />);

    const accountButton = await screen.findByRole("button", {
      name: "Open account menu for Abdessamad"
    });
    const headerActions = accountButton.closest(".app-header-actions");
    expect(headerActions?.querySelector('a[href="/dashboard"]')).toBeNull();
    fireEvent.click(accountButton);
    expect(accountButton.parentElement?.querySelectorAll('[role="menuitem"]').length).toBe(2);
    expect(screen.getByRole("menuitem", { name: "Profile" })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "Sign out" })).toBeTruthy();
    fireEvent.click(screen.getByRole("menuitem", { name: "Profile" }));

    expect(await screen.findByRole("heading", { name: "Your profile" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Display name"), {
      target: { value: "Updated Name" }
    });
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "updated@example.com" }
    });
    fireEvent.change(screen.getByLabelText("Current password"), {
      target: { value: "secure-password" }
    });
    fireEvent.change(screen.getByLabelText("New password"), {
      target: { value: "updated-password" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Save profile" }));

    expect((await screen.findByRole("status")).textContent).toBe("Your profile has been updated.");
    const [, patchOptions] = fetchMock.mock.calls[4] as [string, RequestInit];
    expect(JSON.parse(patchOptions.body as string)).toEqual({
      name: "Updated Name",
      email: "updated@example.com",
      current_password: "secure-password",
      new_password: "updated-password"
    });

    fireEvent.click(screen.getByRole("button", { name: "Open account menu for Updated Name" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Sign out" }));
    expect(await screen.findByRole("heading", { name: "Sign in to Nextlytics" })).toBeTruthy();
  });

  it("redirects to the dashboard after successful sign-in", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ access_token: "account-token" }))
      .mockResolvedValueOnce(jsonResponse({ id: "user-1", email: "person@example.com" }))
      .mockResolvedValueOnce(jsonResponse([{ id: "workspace-1", name: "My workspace" }]));

    render(<AppRouter />);
    fireEvent.click(screen.getByRole("menuitem", { name: "Overview" }));
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "person@example.com" }
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "secure-password" }
    });
    fireEvent.click(screen.getByRole("checkbox", { name: "Remember me" }));
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Your Workspaces" })).toBeTruthy();
    });
    expect(window.location.pathname).toBe("/dashboard");
    expect(localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY)).toBe("account-token");
    expect(sessionStorage.getItem(ACCESS_TOKEN_STORAGE_KEY)).toBeNull();
  });

  it("toggles password visibility on the sign-in form", () => {
    render(<AppRouter />);
    fireEvent.click(screen.getAllByRole("link", { name: "Sign in" })[0]);

    const password = screen.getByLabelText("Password") as HTMLInputElement;
    expect(password.type).toBe("password");

    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(password.type).toBe("text");
    expect(screen.getByRole("button", { name: "Hide password" }).getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "Hide password" }));
    expect(password.type).toBe("password");
  });

  it("routes the dataset shortcut to the workspace Imports page", async () => {
    localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, "account-token");
    localStorage.setItem(WORKSPACE_ID_STORAGE_KEY, "workspace-1");
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ id: "user-1", email: "person@example.com" }))
      .mockResolvedValueOnce(jsonResponse([{ id: "workspace-1", name: "My workspace" }]))
      .mockResolvedValueOnce(jsonResponse([{ id: "workspace-1", name: "My workspace" }]))
      .mockResolvedValueOnce(jsonResponse({
        total_customers: 0,
        total_orders: 0,
        total_revenue: 0,
        average_order_value: 0,
        at_risk_customers: 0
      }))
      .mockResolvedValueOnce(jsonResponse([]));
    window.history.pushState({}, "", "/dashboard/workspace/workspace-1/dataset");

    render(<AppRouter />);
    await screen.findByText("Start with your customer data");
    expect(screen.queryByLabelText("Dataset file")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Go to Imports" }));
    expect(await screen.findByRole("heading", { name: "Imports" })).toBeTruthy();
    expect(window.location.pathname).toBe("/dashboard/workspace/workspace-1/imports");
  });

  it("uploads to the route workspace and opens its import workflow", async () => {
    localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, "account-token");
    localStorage.setItem(WORKSPACE_ID_STORAGE_KEY, "workspace-1");
    const profile = {
      import_id: "import-1",
      not_available: false,
      rows: 1,
      columns: [
        {
          original_name: "CustomerID",
          inferred_type: "string",
          null_percentage: 0,
          unique_count: 1,
          sample_values: ["C-1"],
          suggested_field: "customer_external_id",
          suggestions: ["customer_external_id"],
          suggestion_confidences: { customer_external_id: 0.9 }
        },
        {
          original_name: "OrderID",
          inferred_type: "string",
          null_percentage: 0,
          unique_count: 1,
          sample_values: ["O-1"],
          suggested_field: "order_external_id",
          suggestions: ["order_external_id"],
          suggestion_confidences: { order_external_id: 0.9 }
        },
        {
          original_name: "OrderDate",
          inferred_type: "date",
          null_percentage: 0,
          unique_count: 1,
          sample_values: ["2026-01-01"],
          suggested_field: "order_date",
          suggestions: ["order_date"],
          suggestion_confidences: { order_date: 0.9 }
        }
      ],
      sheets: ["Sheet1"],
      sheet_columns: { Sheet1: ["CustomerID", "OrderID", "OrderDate"] },
      dataset_structure: {
        grain: "order",
        confidence: "HIGH",
        signals: [],
        potential_duplicate_rows: 0
      }
    };
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (url.endsWith("/auth/me")) {
        return Promise.resolve(jsonResponse({ id: "user-1", email: "person@example.com" }));
      }
      if (url.endsWith("/workspaces")) {
        return Promise.resolve(jsonResponse([
          { id: "workspace-1", name: "First workspace" },
          { id: "workspace-2", name: "Route workspace" }
        ]));
      }
      if (url.includes("/analytics/dashboard?")) {
        return Promise.resolve(jsonResponse({
          total_customers: 0,
          total_orders: 0,
          total_revenue: 0,
          average_order_value: 0,
          at_risk_customers: 0
        }));
      }
      if (url.includes("/analytics/runs?")) {
        return Promise.resolve(jsonResponse([]));
      }
      if (url.endsWith("/workspaces/workspace-2/imports") && method === "GET") {
        return Promise.resolve(jsonResponse([{
          id: "previous-import",
          name: "previous-customers.csv",
          status: "AWAITING_MAPPING",
          created_at: "2026-12-01T10:00:00Z",
          workflow_phase: "data_ingestion",
          workflow_status: "IN_PROGRESS",
          current_step: "data_ingestion.schema_column_mapping"
        }]));
      }
      if (url.endsWith("/workspaces/workspace-2/imports") && method === "POST") {
        return Promise.resolve(jsonResponse({
          id: "import-1",
          name: "customers.csv",
          status: "UPLOADED"
        }, 201));
      }
      if (url.endsWith("/workspaces/workspace-2/imports/import-1")) {
        return Promise.resolve(jsonResponse({
          id: "import-1",
          name: "customers.csv",
          status: "UPLOADED"
        }));
      }
      if (url.endsWith("/profile") && method === "GET") {
        return Promise.resolve(jsonResponse({
          ...profile,
          not_available: true,
          rows: 0,
          columns: [],
          sheets: [],
          sheet_columns: {}
        }));
      }
      if (url.endsWith("/profile") && method === "POST") {
        return Promise.resolve(jsonResponse(profile));
      }
      if (url.endsWith("/mapping")) {
        return Promise.resolve(jsonResponse({
          import_id: "import-1",
          suggestions: {},
          mapping: {},
          sheet_mappings: {},
          not_available: false,
          artifacts: {}
        }));
      }
      if (url.endsWith("/quality")) {
        return Promise.resolve(jsonResponse({
          import_id: "import-1",
          not_available: true,
          score: 0,
          completeness: 0,
          uniqueness: 0,
          validity: 0,
          consistency: 0,
          issues: []
        }));
      }
      if (url.endsWith("/execution")) {
        return Promise.resolve(jsonResponse({
          import_id: "import-1",
          execution_id: "execution-1",
          workspace_id: "workspace-2",
          state: "AWAITING_MAPPING",
          current_stage: "awaiting_mapping",
          import_status: "MAPPING_REQUIRED",
          started_at: null,
          finished_at: null,
          error: null,
          stages: {},
          artifacts: {},
          reports: {}
        }));
      }
      if (url.endsWith("/workflow")) {
        return Promise.resolve(jsonResponse({
          import_id: "import-1",
          workspace_id: "workspace-2",
          workflow_status: "IN_PROGRESS",
          workflow_phase: "data_ingestion",
          current_step: "data_ingestion.schema_column_mapping",
          phase_states: {
            data_ingestion: "current",
            data_engineering: "upcoming",
            data_intelligence: "upcoming"
          },
          step_states: {
            "data_ingestion.file_import_extraction": "complete",
            "data_ingestion.data_profiling": "complete",
            "data_ingestion.schema_column_mapping": "current",
            "data_ingestion.data_validation": "upcoming",
            "data_engineering.data_quality_assessment": "upcoming",
            "data_engineering.data_cleaning": "upcoming",
            "data_engineering.data_normalization_deduplication": "upcoming",
            "data_engineering.canonical_data_integration": "upcoming",
            "data_intelligence.customer_segmentation": "upcoming",
            "data_intelligence.churn_prediction": "upcoming",
            "data_intelligence.explainable_ai": "upcoming",
            "data_intelligence.ai_recommendations": "upcoming",
            "data_intelligence.customer_intelligence_dashboard": "upcoming"
          },
          analysis_run_id: null,
          analysis_status: null,
          analysis_error: null,
          workflow_completed_at: null,
          etl_execution_id: "execution-1",
          etl_state: "AWAITING_MAPPING",
          etl_current_stage: "awaiting_mapping",
          source_file: { name: "customers.csv", mime_type: "text/csv", size_bytes: 32 },
          persisted: null,
          quality: null
        }));
      }
      return Promise.resolve(jsonResponse({ detail: `Unexpected request: ${method} ${url}` }, 404));
    });
    window.history.pushState({}, "", "/dashboard/workspace/workspace-2/dataset");

    render(<AppRouter />);
    await screen.findByText("Start with your customer data");
    fireEvent.click(screen.getByRole("button", { name: "Go to Imports" }));
    await screen.findByRole("heading", { name: "Imports" });
    expect(await screen.findByText("previous-customers.csv")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Continue" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Dataset file"), {
      target: { files: [new File(["CustomerID,OrderID,OrderDate\nC-1,O-1,2026-01-01"], "customers.csv", { type: "text/csv" })] }
    });
    fireEvent.click(screen.getByRole("button", { name: "Upload And Next" }));

    expect(await screen.findByRole("heading", {
      name: "File Import & Extraction"
    })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Map fields" })).toBeNull();
    const ingestionPhase = screen.getByRole("button", {
      name: /Data Ingestion, current/
    });
    await waitFor(
      () => expect((ingestionPhase as HTMLButtonElement).disabled).toBe(false),
      { timeout: 8000 }
    );
    fireEvent.click(ingestionPhase);
    expect(await screen.findByRole("heading", { name: "Map fields" }, {
      timeout: 6000
    })).toBeTruthy();
    expect(window.location.pathname).toBe(
      "/dashboard/workspace/workspace-2/imports/import-1"
    );
    const uploadCall = fetchMock.mock.calls.find(([url, options]) =>
      String(url).endsWith("/workspaces/workspace-2/imports") &&
      (options as RequestInit | undefined)?.method === "POST"
    );
    expect(uploadCall).toBeTruthy();
    expect(fetchMock.mock.calls.some(([url, options]) =>
      String(url).endsWith("/workspaces/workspace-2/imports/import-1/profile") &&
      (options as RequestInit | undefined)?.method === "POST"
    )).toBe(true);
  }, 20000);

  it.each([
    ["Developers", "Developers"],
    ["Customers", "Customers"],
    ["Pricing", "Pricing"]
  ])("routes the public %s link to its page", (link, heading) => {
    render(<AppRouter />);
    fireEvent.click(screen.getByRole("link", { name: link }));

    expect(screen.getByRole("heading", { name: heading })).toBeTruthy();
  });
});
