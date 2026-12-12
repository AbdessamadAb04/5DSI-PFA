import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/app/config/environment", () => ({
  environment: { apiBaseUrl: "http://localhost:8000/api/v1" }
}));

import { SessionProvider, useSession } from "@/shared/session/SessionContext";
import {
  ACCESS_TOKEN_STORAGE_KEY,
  WORKSPACE_ID_STORAGE_KEY,
  clearSession
} from "@/shared/auth/session-service";
import { apiClient } from "@/shared/services/api-client";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

function Probe() {
  const { status, workspaceId, error, retry } = useSession();
  return (
    <div>
      <span data-testid="status">{status}</span>
      <span data-testid="workspace">{workspaceId ?? "none"}</span>
      {error ? <span data-testid="error">{error}</span> : null}
      <button type="button" onClick={() => void retry()}>Retry</button>
      <button type="button" onClick={() => void apiClient.get("/protected").catch(() => undefined)}>
        Make protected request
      </button>
    </div>
  );
}

function renderProvider() {
  return render(
    <SessionProvider>
      <Probe />
    </SessionProvider>
  );
}

describe("SessionProvider", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    clearSession();
    localStorage.clear();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  it("starts unauthenticated without creating a guest session", async () => {
    renderProvider();

    expect(screen.getByTestId("status").textContent).toBe("unauthenticated");
    await waitFor(() => expect(fetchMock).not.toHaveBeenCalled());
  });

  it("validates a stored token and loads an authorized workspace", async () => {
    localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, "stored-token");
    localStorage.setItem(WORKSPACE_ID_STORAGE_KEY, "stored-workspace");
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ id: "user-1", email: "person@example.com" }))
      .mockResolvedValueOnce(jsonResponse([{ id: "stored-workspace", name: "My workspace" }]));

    renderProvider();

    await waitFor(() => expect(screen.getByTestId("status").textContent).toBe("ready"));
    expect(screen.getByTestId("workspace").textContent).toBe("stored-workspace");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("surfaces API verification errors and lets the user retry", async () => {
    localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, "stored-token");
    localStorage.setItem(WORKSPACE_ID_STORAGE_KEY, "stored-workspace");
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ detail: "API temporarily unavailable" }, 503))
      .mockResolvedValueOnce(jsonResponse({ id: "user-1", email: "person@example.com" }))
      .mockResolvedValueOnce(jsonResponse([{ id: "stored-workspace", name: "My workspace" }]));

    renderProvider();

    await waitFor(() => expect(screen.getByTestId("status").textContent).toBe("error"));
    expect(screen.getByTestId("error").textContent).toBe("API temporarily unavailable");

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(screen.getByTestId("status").textContent).toBe("ready"));
  });

  it("clears the session and returns to unauthenticated after a protected request returns 401", async () => {
    localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, "stored-token");
    localStorage.setItem(WORKSPACE_ID_STORAGE_KEY, "stored-workspace");
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ id: "user-1", email: "person@example.com" }))
      .mockResolvedValueOnce(jsonResponse([{ id: "stored-workspace", name: "My workspace" }]))
      .mockResolvedValueOnce(jsonResponse({ detail: "Unauthorized" }, 401));

    renderProvider();
    await waitFor(() => expect(screen.getByTestId("status").textContent).toBe("ready"));
    fireEvent.click(screen.getByRole("button", { name: "Make protected request" }));

    await waitFor(() => expect(screen.getByTestId("status").textContent).toBe("unauthenticated"));
    expect(localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(WORKSPACE_ID_STORAGE_KEY)).toBeNull();
  });
});
