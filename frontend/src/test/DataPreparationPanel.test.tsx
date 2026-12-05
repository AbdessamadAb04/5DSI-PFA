import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DataPreparationPanel } from "@/modules/data-import/components/DataPreparationPanel";
import { readPreparation } from "@/modules/data-import/preparation";
import type { ExecutionResult } from "@/modules/data-import/types/import";

const REPORTS = {
  cleaning: {
    sheets: {},
    totals: {
      rows_in: 120,
      rows_out: 118,
      duplicates_removed: 2,
      trimmed: 14,
      blank_to_null: 3,
      invalid_to_null: 1
    }
  },
  normalization: {
    sheets: {},
    totals: {
      email: { changed: 9, failed: 1 },
      phone: { changed: 4, failed: 0 },
      status: { changed: 0, failed: 0 },
      name: { changed: 2, failed: 0 },
      date: { changed: 5, failed: 2 }
    }
  },
  deduplication: {
    sheets: {
      Sheet1: {
        key: ["order_external_id", "sku"],
        flagged_groups: [
          { email: "shared@example.com", customer_external_ids: ["C1", "C7"] }
        ]
      }
    },
    totals: { rows_in: 118, kept: 115, removed: 3, unkeyed: 0, flagged: 2, conflicts: 1 }
  }
};

function execution(reports: Record<string, unknown>): ExecutionResult {
  return {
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
    reports
  };
}

function countIn(step: string, label: string): string | null | undefined {
  const group = screen.getByRole("group", { name: step });
  return within(group).getByText(label).parentElement?.querySelector("dd")?.textContent;
}

describe("readPreparation", () => {
  it("returns null when no preparation report exists", () => {
    expect(readPreparation(undefined)).toBeNull();
    expect(readPreparation({})).toBeNull();
    expect(readPreparation({ cleaning: "broken", deduplication: { totals: [] } })).toBeNull();
  });

  it("sums normalization rules and skips counts an older report lacks", () => {
    const summary = readPreparation({
      normalization: REPORTS.normalization,
      deduplication: { sheets: {}, totals: { rows_in: 4, kept: 4, removed: 0, unkeyed: 0, flagged: 0 } }
    });

    expect(summary?.steps.map((step) => step.key)).toEqual(["normalization", "deduplication"]);
    expect(summary?.steps[0].counts).toEqual([
      { label: "Values changed", value: 20 },
      { label: "Values failed", value: 3 }
    ]);
    expect(summary?.steps[1].counts.map((count) => count.label)).not.toContain("Conflicting duplicates");
    expect(summary?.flaggedCustomers).toEqual([]);
  });
});

describe("DataPreparationPanel", () => {
  it("shows a placeholder for imports without preparation reports", () => {
    render(<DataPreparationPanel execution={execution({ attempt: 1 })} />);

    expect(screen.getByText("Preparation details appear here after the import runs.")).toBeTruthy();
  });

  it("shows a placeholder when there is no execution", () => {
    render(<DataPreparationPanel execution={null} />);

    expect(screen.getByText("Preparation details appear here after the import runs.")).toBeTruthy();
  });

  it("shows per-step counts", () => {
    render(<DataPreparationPanel execution={execution(REPORTS)} />);

    expect(countIn("Cleaning", "Rows in")).toBe("120");
    expect(countIn("Cleaning", "Rows out")).toBe("118");
    expect(countIn("Cleaning", "Duplicates removed")).toBe("2");
    expect(countIn("Normalization", "Values changed")).toBe("20");
    expect(countIn("Normalization", "Values failed")).toBe("3");
    expect(screen.getByText("Dates: 5 changed, 2 failed")).toBeTruthy();
    expect(countIn("Deduplication", "Duplicates removed")).toBe("3");
    expect(countIn("Deduplication", "Conflicting duplicates")).toBe("1");
    expect(countIn("Deduplication", "Flagged customers")).toBe("2");
  });

  it("lists flagged customers read-only, without a merge action", () => {
    render(<DataPreparationPanel execution={execution(REPORTS)} />);

    const flagged = screen.getByRole("region", { name: "Flagged customers" });
    expect(within(flagged).getByText(/shared@example\.com · customer IDs C1, C7/)).toBeTruthy();
    expect(within(flagged).getByText(/not merged/)).toBeTruthy();
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });

  it("renders the steps that exist when others are missing", () => {
    render(<DataPreparationPanel execution={execution({ cleaning: REPORTS.cleaning })} />);

    expect(countIn("Cleaning", "Rows out")).toBe("118");
    expect(screen.queryByRole("group", { name: "Normalization" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Flagged customers" })).toBeNull();
  });
});

const WORKBOOK_REPORTS = {
  ...REPORTS,
  quality: { score: 95.07, completeness: 99.05, uniqueness: 90.91, validity: 99.21, consistency: 91.11 },
  quality_prepared: { score: 99.52, completeness: 98.08, uniqueness: 100, validity: 100, consistency: 100 },
  deduplication: {
    sheets: {
      January: {
        key: ["order_external_id", "sku"],
        flagged_groups: [],
        conflict_samples: [
          {
            key: ["O1", "SKU1"],
            fields: ["quantity"],
            kept: { quantity: 2, unit_price: 10 },
            removed: [{ quantity: 3, unit_price: 10 }]
          }
        ]
      }
    },
    totals: { rows_in: 10, kept: 9, removed: 1, unkeyed: 0, flagged: 0, conflicts: 1 },
    workbook: {
      sheets_compared: 2,
      cross_sheet_duplicates: 1,
      cross_sheet_samples: [{ key: ["order_external_id", "sku"], values: ["O7", "SKU2"], sheets: ["January", "February"] }],
      flagged: 2,
      flagged_groups: [
        { email: "split@example.com", customer_external_ids: ["C1", "C9"], sheets: ["January", "February"] }
      ]
    }
  }
};

describe("DataPreparationPanel workbook and quality details", () => {
  it("compares quality before and after preparation", () => {
    render(<DataPreparationPanel execution={execution(WORKBOOK_REPORTS)} />);

    expect(countIn("Quality after preparation", "Overall score")).toBe("95% → 100%");
    expect(countIn("Quality after preparation", "Uniqueness")).toBe("91% → 100%");
  });

  it("shows conflict examples with kept and removed values", () => {
    render(<DataPreparationPanel execution={execution(WORKBOOK_REPORTS)} />);

    const region = screen.getByRole("region", { name: "Conflicting duplicates" });
    expect(within(region).getByText("O1 / SKU1 (January): quantity kept 2, removed 3")).toBeTruthy();
  });

  it("uses workbook-level results for flagged customers and cross-sheet keys", () => {
    render(<DataPreparationPanel execution={execution(WORKBOOK_REPORTS)} />);

    expect(countIn("Deduplication", "Flagged customers")).toBe("2");
    expect(countIn("Deduplication", "Keys repeated across sheets")).toBe("1");
    const flagged = screen.getByRole("region", { name: "Flagged customers" });
    expect(within(flagged).getByText(/split@example\.com · customer IDs C1, C9/)).toBeTruthy();
    expect(within(flagged).getByText("(January, February)")).toBeTruthy();
    const repeated = screen.getByRole("region", { name: "Keys repeated across sheets" });
    expect(within(repeated).getByText("O7 / SKU2 · January, February")).toBeTruthy();
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });

  it("shows prepared quality alone when the raw score is missing", () => {
    const { quality: _raw, ...reports } = WORKBOOK_REPORTS;
    render(<DataPreparationPanel execution={execution(reports)} />);

    expect(countIn("Quality after preparation", "Overall score")).toBe("100%");
  });
});
