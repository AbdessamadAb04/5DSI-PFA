import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { WorkspaceImportsPage } from "@/modules/data-import/pages/WorkspaceImportsPage";

vi.mock("@/app/config/environment", () => ({
  environment: { apiBaseUrl: "http://localhost:8000/api/v1" }
}));

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" }
  });
}

function ImportWorkflowRoute() {
  const location = useLocation();
  const state = location.state as { startWorkflowPlayback?: boolean } | null;
  return (
    <h1>
      {state?.startWorkflowPlayback ? "Workflow playback requested" : "Import workflow"}
    </h1>
  );
}

describe("WorkspaceImportsPage", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(jsonResponse([
      {
        id: "import-1",
        name: "customers.csv",
        status: "AWAITING_MAPPING",
        created_at: "2026-12-01T10:00:00Z",
        workflow_phase: "data_ingestion",
        workflow_status: "IN_PROGRESS",
        current_step: "data_ingestion.data_validation"
      }
    ]));
    vi.stubGlobal("fetch", fetchMock);
  });

  it("lists workspace files and continues a selected import", async () => {
    render(
      <MemoryRouter initialEntries={["/dashboard/workspace/workspace-1/imports"]}>
        <Routes>
          <Route
            path="/dashboard/workspace/:workspaceId/imports"
            element={<WorkspaceImportsPage workspaceId="workspace-1" />}
          />
          <Route
            path="/dashboard/workspace/:workspaceId/imports/:importId"
            element={<h1>Import workflow</h1>}
          />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText("customers.csv")).toBeTruthy();
    expect(screen.getByText("Data Ingestion · Data Validation")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:8000/api/v1/workspaces/workspace-1/imports",
      expect.objectContaining({ method: "GET" })
    );
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));

    expect(await screen.findByRole("heading", { name: "Import workflow" })).toBeTruthy();
  });

  it("requests guided playback after a successful new upload", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse({
        id: "new-import",
        name: "customers.csv",
        status: "UPLOADED"
      }));

    render(
      <MemoryRouter initialEntries={["/dashboard/workspace/workspace-1/imports"]}>
        <Routes>
          <Route
            path="/dashboard/workspace/:workspaceId/imports"
            element={<WorkspaceImportsPage workspaceId="workspace-1" />}
          />
          <Route
            path="/dashboard/workspace/:workspaceId/imports/:importId"
            element={<ImportWorkflowRoute />}
          />
        </Routes>
      </MemoryRouter>
    );

    await screen.findByText("No files imported yet. Upload a file above to begin.");
    fireEvent.change(screen.getByLabelText("Dataset file"), {
      target: {
        files: [new File(["customer_id"], "customers.csv", { type: "text/csv" })]
      }
    });
    fireEvent.click(screen.getByRole("button", { name: "Upload And Next" }));

    expect(await screen.findByRole("heading", { name: "Workflow playback requested" })).toBeTruthy();
  });

  it("deletes an imported file and its saved workflow after confirmation", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse([
        {
          id: "import-1",
          name: "customers.csv",
          status: "AWAITING_MAPPING",
          created_at: "2026-12-01T10:00:00Z",
          workflow_phase: "data_ingestion",
          workflow_status: "IN_PROGRESS",
          current_step: "data_ingestion.data_validation"
        }
      ]))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    render(
      <MemoryRouter initialEntries={["/dashboard/workspace/workspace-1/imports"]}>
        <Routes>
          <Route
            path="/dashboard/workspace/:workspaceId/imports"
            element={<WorkspaceImportsPage workspaceId="workspace-1" />}
          />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText("customers.csv")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Delete customers.csv" }));
    expect(await screen.findByRole("alertdialog")).toBeTruthy();
    expect(screen.getByText(/permanently delete/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Delete permanently" }));

    expect(await screen.findByText("No files imported yet. Upload a file above to begin.")).toBeTruthy();
    expect(fetchMock.mock.calls.map(([url, options]) => [
      String(url).replace("http://localhost:8000/api/v1", ""),
      (options as RequestInit).method
    ])).toEqual([
      ["/workspaces/workspace-1/imports", "GET"],
      ["/workspaces/workspace-1/imports/import-1", "DELETE"]
    ]);
  });

  it("does not delete an imported file when the confirmation is cancelled", async () => {
    render(
      <MemoryRouter initialEntries={["/dashboard/workspace/workspace-1/imports"]}>
        <Routes>
          <Route
            path="/dashboard/workspace/:workspaceId/imports"
            element={<WorkspaceImportsPage workspaceId="workspace-1" />}
          />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText("customers.csv")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Delete customers.csv" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.getByText("customers.csv")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("shows a delete failure and keeps the import when the server refuses deletion", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse([
        {
          id: "import-1",
          name: "customers.csv",
          status: "AWAITING_MAPPING",
          created_at: "2026-12-01T10:00:00Z",
          workflow_phase: "data_ingestion",
          workflow_status: "IN_PROGRESS",
          current_step: "data_ingestion.data_validation"
        }
      ]))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        detail: "This import is still processing and cannot be exited yet."
      }), {
        status: 409,
        headers: { "Content-Type": "application/json" }
      }));

    render(
      <MemoryRouter initialEntries={["/dashboard/workspace/workspace-1/imports"]}>
        <Routes>
          <Route
            path="/dashboard/workspace/:workspaceId/imports"
            element={<WorkspaceImportsPage workspaceId="workspace-1" />}
          />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText("customers.csv")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Delete customers.csv" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete permanently" }));

    expect((await screen.findByRole("alert")).textContent).toContain(
      "This import is still processing and cannot be exited yet."
    );
    expect(screen.getByRole("button", { name: "Delete customers.csv" })).toBeTruthy();
    expect(screen.getByRole("alertdialog")).toBeTruthy();
  });
});
