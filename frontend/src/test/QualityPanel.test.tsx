import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { QualityPanel } from "@/modules/data-import/components/QualityPanel";
import type { QualityResult } from "@/modules/data-import/types/import";

function quality(overrides: Partial<QualityResult> = {}): QualityResult {
  return {
    import_id: "import-1",
    not_available: false,
    score: 91,
    completeness: 97,
    uniqueness: 88,
    validity: 95,
    consistency: 86,
    issues: [],
    rule_set_version: "v0.1",
    scope: "staged_mapped",
    classification: {
      total_rows: 12500,
      valid: 11883,
      warning: 580,
      rejected: 0,
      duplicate_already_processed: 37
    },
    gate: { can_proceed: true, blocking_codes: [] },
    ...overrides
  };
}

function renderPanel(result: QualityResult | null, extra: Record<string, unknown> = {}) {
  return render(
    <QualityPanel quality={result} onCompute={vi.fn()} {...extra} />
  );
}

describe("QualityPanel", () => {
  it("shows an empty state before any assessment", () => {
    renderPanel(null);
    expect(screen.getByText("Quality has not been checked yet.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Check quality" })).toBeTruthy();
  });

  it("surfaces a loading state while checking", () => {
    renderPanel(null, { busy: true });
    expect(screen.getByText("Checking quality…")).toBeTruthy();
  });

  it("surfaces fetch errors through the error prop", () => {
    renderPanel(null, { error: "Quality report is unavailable." });
    expect(screen.getByRole("alert").textContent).toContain(
      "Quality report is unavailable."
    );
  });

  it("renders gauges, classification strip and scope metadata", () => {
    renderPanel(quality());
    expect(screen.getByText("Overall score").parentElement?.querySelector("strong")?.textContent)
      .toBe("91%");
    expect(screen.getByRole("meter", { name: "Completeness" })).toBeTruthy();
    expect(screen.getByText("Rejected")).toBeTruthy();
    expect(screen.getByText("Duplicates")).toBeTruthy();
    expect(screen.getByText(/Scope: staged_mapped/)).toBeTruthy();
    expect(screen.getByText(/rules v0\.1/)).toBeTruthy();
  });

  it("shows a partial-acceptance callout when rows are rejected but eligible remain", () => {
    renderPanel(
      quality({
        classification: {
          total_rows: 100,
          valid: 90,
          warning: 5,
          rejected: 5,
          duplicate_already_processed: 0
        },
        gate: { can_proceed: true, blocking_codes: ["REQUIRED_ATTRIBUTE_MISSING"] }
      })
    );
    expect(screen.getByText("Partial acceptance.")).toBeTruthy();
    expect(screen.getByText(/5 records rejected/)).toBeTruthy();
  });

  it("shows a blocking callout when no eligible records remain", () => {
    renderPanel(
      quality({
        classification: {
          total_rows: 10,
          valid: 0,
          warning: 0,
          rejected: 10,
          duplicate_already_processed: 0
        },
        gate: { can_proceed: false, blocking_codes: ["IDENTIFIER_MISSING"] }
      })
    );
    expect(screen.getByText("Integration blocked.")).toBeTruthy();
    expect(screen.getByText(/No eligible records remain/)).toBeTruthy();
  });

  it("renders issue codes, row references and suggested corrections", () => {
    renderPanel(
      quality({
        issues: [
          {
            dimension: "integrity",
            severity: "BLOCKER",
            count: 3,
            description: "Required attribute is missing.",
            suggested_correction: "Fill the required value in the source file.",
            code: "REQUIRED_ATTRIBUTE_MISSING",
            entity: "dataset",
            field: "dataset.required",
            row_refs: [
              { sheet: "Sheet1", row_number: 4, external_id: "O1|C1" },
              { sheet: "Sheet1", row_number: 9, external_id: "O2|C2" }
            ]
          }
        ]
      })
    );
    expect(screen.getByText("REQUIRED_ATTRIBUTE_MISSING")).toBeTruthy();
    expect(screen.getByText(/dataset · dataset\.required/)).toBeTruthy();
    expect(screen.getByText(/sheet “Sheet1” · row 4/)).toBeTruthy();
    expect(screen.getByText("+1 more")).toBeTruthy();
    expect(
      screen.getByText("Fill the required value in the source file.")
    ).toBeTruthy();
  });

  it("invokes onCompute when the action button is clicked", () => {
    const onCompute = vi.fn();
    renderPanel(quality(), { onCompute });
    fireEvent.click(screen.getByRole("button", { name: "Recheck quality" }));
    expect(onCompute).toHaveBeenCalledTimes(1);
  });
});
