import { describe, expect, it } from "vitest";
import {
  SINGLE_SHEET_KEY,
  buildMappingPayload,
  buildTabs,
  initialMappingDraft,
  validateMappingDraft
} from "@/modules/data-import/mapping";
import type { ProfileResult } from "@/modules/data-import/types/import";

function column(name: string, suggested: string | null, confidence = 0.9) {
  return {
    original_name: name,
    inferred_type: "string",
    null_percentage: 0,
    unique_count: 10,
    sample_values: ["a"],
    suggested_field: suggested,
    suggestions: suggested ? [suggested] : [],
    suggestion_confidences: suggested ? { [suggested]: confidence } : {}
  };
}

const singleSheetProfile: ProfileResult = {
  import_id: "import-1",
  rows: 10,
  columns: [
    column("CustomerID", "customer_external_id"),
    column("OrderID", "order_external_id"),
    column("OrderDate", "order_date"),
    column("Amount", "total_amount")
  ],
  sheets: ["Sheet1"],
  dataset_structure: {
    grain: "order",
    confidence: "HIGH",
    signals: [],
    potential_duplicate_rows: 0
  }
};

const multiSheetProfile: ProfileResult = {
  ...singleSheetProfile,
  sheets: ["Customers", "Orders"],
  sheet_columns: {
    Customers: ["CustomerID", "Name"],
    Orders: ["OrderID", "OrderDate"]
  },
  columns: [
    ...singleSheetProfile.columns,
    column("Name", "name")
  ]
};

describe("mapping helpers", () => {
  it("builds a single tab with all columns", () => {
    const tabs = buildTabs(singleSheetProfile);
    expect(tabs).toHaveLength(1);
    expect(tabs[0].key).toBe(SINGLE_SHEET_KEY);
    expect(tabs[0].columns).toContain("OrderDate");
  });

  it("creates per-sheet tabs when sheet columns are available", () => {
    const tabs = buildTabs(multiSheetProfile);
    expect(tabs.map((tab) => tab.key)).toEqual(["Customers", "Orders"]);
    expect(tabs[1].columns).toEqual(["OrderID", "OrderDate"]);
  });

  it("seeds the draft from suggestions", () => {
    const tabs = buildTabs(singleSheetProfile);
    const draft = initialMappingDraft(singleSheetProfile, tabs, {}, undefined);
    expect(draft[SINGLE_SHEET_KEY].CustomerID).toBe("customer_external_id");
    expect(draft[SINGLE_SHEET_KEY].Amount).toBe("total_amount");
  });

  it("preserves saved sheet mappings", () => {
    const tabs = buildTabs(multiSheetProfile);
    const draft = initialMappingDraft(
      multiSheetProfile,
      tabs,
      {},
      { Customers: { CustomerID: "customer_external_id" } }
    );
    expect(draft.Customers).toEqual({ CustomerID: "customer_external_id" });
  });

  it("reports missing required fields and duplicate targets", () => {
    const errors = validateMappingDraft({
      [SINGLE_SHEET_KEY]: {
        CustomerID: "customer_external_id",
        OrderID: "customer_external_id"
      }
    });
    expect(errors.join(" ")).toContain("mapped more than once");
    expect(errors.join(" ")).toContain("order_external_id");
    expect(errors.join(" ")).toContain("order_date");
  });

  it("builds flat and per-sheet payloads without empty mappings", () => {
    const single = buildMappingPayload(
      { [SINGLE_SHEET_KEY]: { CustomerID: "customer_external_id", Name: "" } },
      buildTabs(singleSheetProfile)
    );
    expect(single).toEqual({ mappings: { CustomerID: "customer_external_id" } });

    const multi = buildMappingPayload(
      {
        Customers: { CustomerID: "customer_external_id" },
        Orders: { OrderID: "order_external_id" }
      },
      buildTabs(multiSheetProfile)
    );
    expect(multi.mappings).toEqual({ CustomerID: "customer_external_id" });
    expect(multi.sheet_mappings).toEqual({
      Customers: { CustomerID: "customer_external_id" },
      Orders: { OrderID: "order_external_id" }
    });
  });
});
