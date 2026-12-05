import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ImportWorkspace } from "@/modules/data-import/pages/ImportWorkspace";
import * as importService from "@/modules/data-import/services/import-service";
import type { ProfileResult } from "@/modules/data-import/types/import";

vi.mock("@/app/config/environment", () => ({
  environment: {
    apiBaseUrl: "http://localhost:8000/api/v1",
    workspaceId: "workspace-1"
  }
}));

vi.mock("@/modules/data-import/services/import-service", () => ({
  getImport: vi.fn(),
  getProfile: vi.fn(),
  getMapping: vi.fn(),
  getQuality: vi.fn(),
  getExecution: vi.fn(),
  computeProfile: vi.fn(),
  confirmMapping: vi.fn(),
  validateImport: vi.fn(),
  computeQuality: vi.fn(),
  persistImport: vi.fn(),
  runImport: vi.fn()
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

function renderWorkspace() {
  return render(
    <MemoryRouter initialEntries={["/imports/import-1"]}>
      <Routes>
        <Route path="/imports/:importId" element={<ImportWorkspace />} />
      </Routes>
    </MemoryRouter>
  );
}

describe("ImportWorkspace", () => {
  beforeEach(() => {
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
  });

  it("hydrates the profile and seeds the mapping from suggestions", async () => {
    renderWorkspace();

    expect(await screen.findByRole("heading", { name: "Map fields" })).toBeTruthy();
    expect(screen.getByText("crm_clean.csv")).toBeTruthy();

    const customerSelect = screen.getByLabelText(
      "Canonical field for CustomerID"
    ) as HTMLSelectElement;
    expect(customerSelect.value).toBe("customer_external_id");

    const orderDateSelect = screen.getByLabelText(
      "Canonical field for OrderDate"
    ) as HTMLSelectElement;
    expect(orderDateSelect.value).toBe("order_date");
  });

  it("restores current validation and displays quality percentages on refresh", async () => {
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
    vi.mocked(importService.getQuality).mockResolvedValue({
      import_id: "import-1",
      not_available: false,
      score: 90,
      completeness: 100,
      uniqueness: 75,
      validity: 90,
      consistency: 95,
      issues: []
    });
    vi.mocked(importService.getExecution).mockResolvedValue({
      import_id: "import-1",
      execution_id: "execution-1",
      workspace_id: "workspace-1",
      state: "VALIDATING",
      current_stage: "validating",
      import_status: "VALIDATING",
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
    });

    renderWorkspace();

    expect(
      await screen.findByText("Validation passed. You can now review data quality and save to your workspace.")
    ).toBeTruthy();
    expect((screen.getByRole("button", { name: "Save to workspace" }) as HTMLButtonElement).disabled).toBe(false);
    expect(
      screen.getByText("Overall score").parentElement?.querySelector("strong")?.textContent
    ).toBe("90%");
    expect(screen.getByRole("meter", { name: "Completeness" }).getAttribute("aria-valuenow")).toBe("100");
  });

  it("shows the data preparation reports from the execution", async () => {
    vi.mocked(importService.getExecution).mockResolvedValue({
      import_id: "import-1",
      execution_id: "execution-1",
      workspace_id: "workspace-1",
      state: "COMPLETED",
      current_stage: "completed",
      import_status: "COMPLETED",
      started_at: "2026-12-01T09:00:00Z",
      finished_at: "2026-12-01T09:01:00Z",
      error: null,
      stages: {},
      artifacts: {},
      reports: {
        cleaning: { sheets: {}, totals: { rows_in: 3, rows_out: 3, duplicates_removed: 0 } },
        deduplication: {
          sheets: {
            Sheet1: {
              flagged_groups: [{ email: "same@example.com", customer_external_ids: ["C1", "C2"] }]
            }
          },
          totals: { rows_in: 3, kept: 2, removed: 1, unkeyed: 0, flagged: 2, conflicts: 0 }
        }
      }
    });

    renderWorkspace();

    expect(await screen.findByRole("heading", { name: "Data preparation" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Deduplication" })).toBeTruthy();
    expect(screen.getByText(/same@example\.com · customer IDs C1, C2/)).toBeTruthy();
  });

  it("shows a placeholder when the execution has no preparation reports", async () => {
    renderWorkspace();

    expect(await screen.findByRole("heading", { name: "Data preparation" })).toBeTruthy();
    expect(screen.getByText("Preparation details appear here after the import runs.")).toBeTruthy();
  });

  it.each([
    ["mapping fingerprint", "mapping-stale", 2],
    ["execution attempt", "mapping-current", 1]
  ])("does not restore validation with a stale %s", async (_reason, validationFingerprint, validationAttempt) => {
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
      artifacts: { mapping_fingerprint: "mapping-current" },
      reports: {
        attempt: 2,
        validation: {
          valid: true,
          issues: [],
          mapping_fingerprint: validationFingerprint,
          attempt: validationAttempt
        }
      }
    });

    renderWorkspace();

    expect(await screen.findByText("No validation results yet.")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Save to workspace" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
