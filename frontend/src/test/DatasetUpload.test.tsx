import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DatasetUpload } from "@/modules/data-import/components/DatasetUpload";

describe("DatasetUpload", () => {
  it("shows a supported selected file and allows it to be removed", () => {
    render(<DatasetUpload onUpload={vi.fn()} />);
    const input = screen.getByLabelText("Dataset file");
    const file = new File(["customer_id,name"], "customers.csv", { type: "text/csv" });

    fireEvent.change(input, { target: { files: [file] } });

    expect(screen.getByText("customers.csv")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Remove customers.csv" }));
    expect(screen.queryByText("customers.csv")).toBeNull();
  });

  it("rejects unsupported files", () => {
    render(<DatasetUpload onUpload={vi.fn()} />);
    const input = screen.getByLabelText("Dataset file");
    const file = new File(["not a dataset"], "notes.txt", { type: "text/plain" });

    fireEvent.change(input, { target: { files: [file] } });

    expect(screen.getByRole("alert").textContent).toContain("Choose a CSV or XLSX file.");
  });

  it("lists multiple dropped files as cards in the file rail", () => {
    render(<DatasetUpload onUpload={vi.fn()} />);
    const input = screen.getByLabelText("Dataset file");
    const first = new File(["customer_id,name"], "customers.csv", { type: "text/csv" });
    const second = new File(["order_id"], "orders.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    });

    fireEvent.change(input, { target: { files: [first, second] } });

    expect(screen.getByRole("complementary", { name: "Selected files" })).toBeTruthy();
    expect(screen.getByText("customers.csv")).toBeTruthy();
    expect(screen.getByText("orders.xlsx")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "2 files ready to upload" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Remove orders.xlsx" }));

    expect(screen.queryByText("orders.xlsx")).toBeNull();
    expect(screen.getByText("customers.csv")).toBeTruthy();
  });
});
