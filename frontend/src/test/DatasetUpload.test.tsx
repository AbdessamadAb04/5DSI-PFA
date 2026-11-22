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
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(screen.queryByText("customers.csv")).toBeNull();
  });

  it("rejects unsupported files", () => {
    render(<DatasetUpload onUpload={vi.fn()} />);
    const input = screen.getByLabelText("Dataset file");
    const file = new File(["not a dataset"], "notes.txt", { type: "text/plain" });

    fireEvent.change(input, { target: { files: [file] } });

    expect(screen.getByRole("alert").textContent).toContain("Choose a CSV, XLSX or XLS file.");
  });
});
