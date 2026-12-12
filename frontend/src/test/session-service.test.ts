import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/app/config/environment", () => ({
  environment: { apiBaseUrl: "http://localhost:8000/api/v1" }
}));

import {
  ACCESS_TOKEN_STORAGE_KEY,
  WORKSPACE_ID_STORAGE_KEY,
  clearSession,
  getSessionToken,
  getWorkspaceId,
  registerAccount,
  signIn,
  validateStoredSession
} from "@/shared/auth/session-service";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

describe("session-service", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    clearSession();
    localStorage.clear();
    sessionStorage.clear();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  it("signs in, validates the user, and persists an authorized workspace", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ access_token: "account-token" }))
      .mockResolvedValueOnce(jsonResponse({ id: "user-1", email: "person@example.com" }))
      .mockResolvedValueOnce(jsonResponse([{ id: "workspace-1", name: "My workspace" }]));

    const session = await signIn("person@example.com", "password", true);

    expect(session).toMatchObject({
      accessToken: "account-token",
      workspaceId: "workspace-1",
      userId: "user-1",
      email: "person@example.com"
    });
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "http://localhost:8000/api/v1/auth/login",
      "http://localhost:8000/api/v1/auth/me",
      "http://localhost:8000/api/v1/workspaces"
    ]);
    expect(localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY)).toBe("account-token");
    expect(localStorage.getItem(WORKSPACE_ID_STORAGE_KEY)).toBe("workspace-1");
    expect(sessionStorage.getItem(ACCESS_TOKEN_STORAGE_KEY)).toBeNull();
    expect(getSessionToken()).toBe("account-token");
    expect(getWorkspaceId()).toBe("workspace-1");
  });

  it("uses session storage when Remember me is not selected", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ access_token: "session-token" }))
      .mockResolvedValueOnce(jsonResponse({ id: "user-1", email: "person@example.com" }))
      .mockResolvedValueOnce(jsonResponse([{ id: "workspace-1", name: "My workspace" }]));

    await signIn("person@example.com", "password", false);

    expect(sessionStorage.getItem(ACCESS_TOKEN_STORAGE_KEY)).toBe("session-token");
    expect(sessionStorage.getItem(WORKSPACE_ID_STORAGE_KEY)).toBe("workspace-1");
    expect(localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(WORKSPACE_ID_STORAGE_KEY)).toBeNull();
  });

  it("clears a remembered session when a new session-only sign-in succeeds", async () => {
    localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, "old-token");
    localStorage.setItem(WORKSPACE_ID_STORAGE_KEY, "old-workspace");
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ access_token: "session-token" }))
      .mockResolvedValueOnce(jsonResponse({ id: "user-1", email: "person@example.com" }))
      .mockResolvedValueOnce(jsonResponse([{ id: "workspace-1", name: "My workspace" }]));

    await signIn("person@example.com", "password", false);

    expect(localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(WORKSPACE_ID_STORAGE_KEY)).toBeNull();
    expect(sessionStorage.getItem(ACCESS_TOKEN_STORAGE_KEY)).toBe("session-token");
  });

  it("registers, signs in, and resolves the new user's workspace", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ id: "user-2", email: "new@example.com" }, 201))
      .mockResolvedValueOnce(jsonResponse({ access_token: "new-token" }))
      .mockResolvedValueOnce(jsonResponse({ id: "user-2", email: "new@example.com" }))
      .mockResolvedValueOnce(jsonResponse([{ id: "workspace-2", name: "New workspace" }]));

    const session = await registerAccount("New User", "new@example.com", "secure-password");

    expect(session).toMatchObject({
      accessToken: "new-token",
      workspaceId: "workspace-2",
      userId: "user-2"
    });
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(sessionStorage.getItem(ACCESS_TOKEN_STORAGE_KEY)).toBe("new-token");
    expect(localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY)).toBeNull();
  });

  it("validates stored credentials and clears rejected legacy sessions", async () => {
    localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, "legacy-token");
    localStorage.setItem(WORKSPACE_ID_STORAGE_KEY, "legacy-workspace");
    fetchMock.mockResolvedValueOnce(jsonResponse({ detail: "Authentication required" }, 401));

    await expect(validateStoredSession()).resolves.toBeNull();
    expect(getSessionToken()).toBeNull();
    expect(localStorage.getItem(WORKSPACE_ID_STORAGE_KEY)).toBeNull();
  });

  it("restores a valid legacy token even when no workspace id was stored", async () => {
    localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, "legacy-token");
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ id: "user-1", email: "person@example.com" }))
      .mockResolvedValueOnce(jsonResponse([{ id: "workspace-1", name: "My workspace" }]));

    await expect(validateStoredSession()).resolves.toMatchObject({
      accessToken: "legacy-token",
      workspaceId: "workspace-1"
    });
    expect(localStorage.getItem(WORKSPACE_ID_STORAGE_KEY)).toBe("workspace-1");
  });

  it("clears credentials from both browser stores", () => {
    localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, "persistent-token");
    localStorage.setItem(WORKSPACE_ID_STORAGE_KEY, "persistent-workspace");
    sessionStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, "session-token");
    sessionStorage.setItem(WORKSPACE_ID_STORAGE_KEY, "session-workspace");

    clearSession();

    expect(localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(WORKSPACE_ID_STORAGE_KEY)).toBeNull();
    expect(sessionStorage.getItem(ACCESS_TOKEN_STORAGE_KEY)).toBeNull();
    expect(sessionStorage.getItem(WORKSPACE_ID_STORAGE_KEY)).toBeNull();
  });

  it("does not create or request a session when signed out", async () => {
    await expect(validateStoredSession()).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
