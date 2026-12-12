import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/app/config/environment", () => ({
  environment: { apiBaseUrl: "http://localhost:8000/api/v1" }
}));

import { apiClient } from "@/shared/services/api-client";
import {
  computeProfile,
  computeQuality,
  confirmMapping,
  deleteImport,
  getExecution,
  getImport,
  getMapping,
  getProfile,
  getQuality,
  listImports,
  persistImport,
  runImport,
  uploadDataset,
  validateImport
} from "@/modules/data-import/services/import-service";
import {
  ACCESS_TOKEN_STORAGE_KEY,
  clearSession
} from "@/shared/auth/session-service";

describe("api-client authentication", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    clearSession();
    localStorage.clear();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  it("clears a rejected token and surfaces the unauthorized response without retrying", async () => {
    localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, "expired-token");
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ detail: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json" }
      })
    );

    await expect(
      apiClient.get("/workspaces/workspace-1/imports/import-1")
    ).rejects.toMatchObject({
      status: 401
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY)).toBeNull();
  });

  it("uses workspace-nested URLs for every import operation", async () => {
    localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, "workspace-token");
    fetchMock.mockImplementation(() =>
      Promise.resolve(new Response("{}", {
        status: 200,
        headers: { "Content-Type": "application/json" }
      }))
    );
    const workspaceId = "workspace 1";
    const importId = "import 1";

    await uploadDataset(new File(["id\n1"], "customers.csv"), workspaceId);
    await getImport(importId, workspaceId);
    await getProfile(importId, workspaceId);
    await computeProfile(importId, workspaceId);
    await getMapping(importId, workspaceId);
    await confirmMapping(importId, workspaceId, { mappings: {} });
    await getQuality(importId, workspaceId);
    await computeQuality(importId, workspaceId);
    await validateImport(importId, workspaceId);
    await persistImport(importId, workspaceId);
    await getExecution(importId, workspaceId);
    await runImport(importId, workspaceId);

    const paths = fetchMock.mock.calls.map(([url]) =>
      String(url).replace("http://localhost:8000/api/v1", "")
    );
    expect(paths[0]).toBe("/workspaces/workspace%201/imports");
    expect(paths.slice(1)).toEqual([
      "/workspaces/workspace%201/imports/import%201",
      "/workspaces/workspace%201/imports/import%201/profile",
      "/workspaces/workspace%201/imports/import%201/profile",
      "/workspaces/workspace%201/imports/import%201/mapping",
      "/workspaces/workspace%201/imports/import%201/mapping",
      "/workspaces/workspace%201/imports/import%201/quality",
      "/workspaces/workspace%201/imports/import%201/quality",
      "/workspaces/workspace%201/imports/import%201/validate",
      "/workspaces/workspace%201/imports/import%201/clean",
      "/workspaces/workspace%201/imports/import%201/execution",
      "/workspaces/workspace%201/imports/import%201/run"
    ]);
  });

  it("lists imports within the workspace and deletes only a scoped import", async () => {
    localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, "workspace-token");
    fetchMock
      .mockResolvedValueOnce(new Response("[]", {
        status: 200,
        headers: { "Content-Type": "application/json" }
      }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    await listImports("workspace 1");
    await deleteImport("import 1", "workspace 1");

    expect(fetchMock.mock.calls.map(([url, options]) => [
      String(url).replace("http://localhost:8000/api/v1", ""),
      (options as RequestInit).method
    ])).toEqual([
      ["/workspaces/workspace%201/imports", "GET"],
      ["/workspaces/workspace%201/imports/import%201", "DELETE"]
    ]);
  });
});
