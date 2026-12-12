import { environment } from "@/app/config/environment";

export const ACCESS_TOKEN_STORAGE_KEY = "nextlytics.accessToken";
export const WORKSPACE_ID_STORAGE_KEY = "nextlytics.workspaceId";
export const SESSION_INVALIDATED_EVENT = "nextlytics:session-invalidated";

const MOCK_ACCESS_TOKEN = "mock-access-token";
export const MOCK_SESSION_WORKSPACE_ID = "mock-workspace";

export type Session = {
  accessToken: string;
  workspaceId: string;
  userId: string;
  email: string;
  name: string | null;
};

type UserResponse = {
  id: string;
  email: string;
  name?: string | null;
};

type WorkspaceResponse = {
  id: string;
  name: string;
};

type TokenResponse = {
  access_token: string;
};

class SessionApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "SessionApiError";
  }
}

let activeSession: Session | null = null;
type SessionPersistence = "local" | "session";
let activePersistence: SessionPersistence | null = null;

function storage(type: SessionPersistence): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return type === "local" ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

function storedSession(): {
  accessToken: string;
  workspaceId: string | null;
  persistence: SessionPersistence;
} | null {
  for (const persistence of ["local", "session"] as const) {
    const store = storage(persistence);
    const accessToken = store?.getItem(ACCESS_TOKEN_STORAGE_KEY);
    const workspaceId = store?.getItem(WORKSPACE_ID_STORAGE_KEY);
    if (accessToken) {
      return { accessToken, workspaceId: workspaceId ?? null, persistence };
    }
  }
  return null;
}

function mockSession(): Session {
  const workspaceId =
    activeSession?.workspaceId ?? storedSession()?.workspaceId ?? MOCK_SESSION_WORKSPACE_ID;
  return {
    accessToken: MOCK_ACCESS_TOKEN,
    workspaceId,
    userId: "mock-user",
    email: "demo@nextlytics.dev",
    name: "Demo User"
  };
}

export function getSessionToken(): string | null {
  if (environment.useMockData) {
    return activeSession?.accessToken ?? storedSession()?.accessToken ?? MOCK_ACCESS_TOKEN;
  }
  return activeSession?.accessToken ?? storedSession()?.accessToken ?? null;
}

export function getWorkspaceId(): string | null {
  if (environment.useMockData) {
    return activeSession?.workspaceId ?? storedSession()?.workspaceId ?? MOCK_SESSION_WORKSPACE_ID;
  }
  return activeSession?.workspaceId ?? storedSession()?.workspaceId ?? null;
}

export function getCurrentSession(): Session | null {
  if (environment.useMockData) return mockSession();
  const accessToken = getSessionToken();
  const workspaceId = getWorkspaceId();
  if (!accessToken || !workspaceId) return null;
  return {
    accessToken,
    workspaceId,
    userId: activeSession?.userId ?? "",
    email: activeSession?.email ?? "",
    name: activeSession?.name ?? null
  };
}

function persistSession(session: Session, persistence: SessionPersistence) {
  activeSession = session;
  activePersistence = persistence;
  const target = storage(persistence);
  const other = storage(persistence === "local" ? "session" : "local");
  other?.removeItem(ACCESS_TOKEN_STORAGE_KEY);
  other?.removeItem(WORKSPACE_ID_STORAGE_KEY);
  target?.setItem(ACCESS_TOKEN_STORAGE_KEY, session.accessToken);
  target?.setItem(WORKSPACE_ID_STORAGE_KEY, session.workspaceId);
}

export function clearSession() {
  activeSession = null;
  activePersistence = null;
  for (const persistence of ["local", "session"] as const) {
    const store = storage(persistence);
    store?.removeItem(ACCESS_TOKEN_STORAGE_KEY);
    store?.removeItem(WORKSPACE_ID_STORAGE_KEY);
  }
}

export function updateSessionProfile(profile: Pick<Session, "email" | "name">): Session | null {
  const session = getCurrentSession();
  if (!session) return null;
  const updated = { ...session, ...profile };
  persistSession(updated, activePersistence ?? storedSession()?.persistence ?? "session");
  return updated;
}

export function selectWorkspace(workspaceId: string): Session {
  if (!workspaceId.trim()) {
    throw new Error("Choose a valid workspace.");
  }
  const session = getCurrentSession();
  if (!session) {
    throw new Error("Please sign in before selecting a workspace.");
  }
  const updated = { ...session, workspaceId };
  persistSession(updated, activePersistence ?? storedSession()?.persistence ?? "session");
  return updated;
}

export function invalidateSession() {
  clearSession();
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(SESSION_INVALIDATED_EVENT));
  }
}

async function errorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const body = (await response.json()) as { detail?: unknown };
    if (typeof body.detail === "string") return body.detail;
    if (Array.isArray(body.detail)) {
      return body.detail
        .map((item) =>
          item && typeof item === "object" && "msg" in item
            ? String((item as { msg: unknown }).msg)
            : String(item)
        )
        .join("; ");
    }
  } catch {
    // Non-JSON API responses use the fallback below.
  }
  return fallback;
}

async function authenticatedJson<T>(path: string, accessToken: string): Promise<T> {
  const response = await fetch(`${environment.apiBaseUrl}${path}`, {
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${accessToken}`
    }
  });
  if (!response.ok) {
    throw new SessionApiError(
      await errorMessage(response, `Could not verify the account (HTTP ${response.status}).`),
      response.status
    );
  }
  return (await response.json()) as T;
}

async function sessionForToken(
  accessToken: string,
  persistence: SessionPersistence
): Promise<Session> {
  const user = await authenticatedJson<UserResponse>("/auth/me", accessToken);
  if (user.email.toLowerCase().endsWith("@nextlytics.local")) {
    throw new Error("This legacy guest account cannot access Nextlytics. Please register a user account.");
  }

  const workspaces = await authenticatedJson<WorkspaceResponse[]>("/workspaces", accessToken);
  const preferredId = getWorkspaceId();
  const workspace =
    workspaces.find((candidate) => candidate.id === preferredId) ?? workspaces[0];
  if (!workspace) {
    throw new Error("Your account has no workspace available. Contact support to continue.");
  }

  const session: Session = {
    accessToken,
    workspaceId: workspace.id,
    userId: user.id,
    email: user.email,
    name: user.name ?? null
  };
  persistSession(session, persistence);
  return session;
}

async function tokenForCredentials(path: string, payload: Record<string, string>): Promise<string> {
  const response = await fetch(`${environment.apiBaseUrl}${path}`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });
  if (!response.ok) {
    throw new Error(await errorMessage(response, `Authentication failed (HTTP ${response.status}).`));
  }
  const body = (await response.json()) as TokenResponse;
  return body.access_token;
}

export async function signIn(
  email: string,
  password: string,
  rememberMe = false
): Promise<Session> {
  if (environment.useMockData) {
    const session = mockSession();
    persistSession(session, rememberMe ? "local" : "session");
    return session;
  }
  const accessToken = await tokenForCredentials("/auth/login", { email, password });
  return sessionForToken(accessToken, rememberMe ? "local" : "session");
}

export async function registerAccount(
  name: string,
  email: string,
  password: string
): Promise<Session> {
  if (environment.useMockData) {
    return signIn(email, password, false);
  }
  const response = await fetch(`${environment.apiBaseUrl}/auth/register`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ name, email, password })
  });
  if (!response.ok) {
    throw new Error(await errorMessage(response, `Registration failed (HTTP ${response.status}).`));
  }
  return signIn(email, password, false);
}

export async function validateStoredSession(): Promise<Session | null> {
  if (environment.useMockData) {
    const session = mockSession();
    persistSession(session, storedSession()?.persistence ?? "session");
    return session;
  }
  const stored = storedSession();
  const accessToken = activeSession?.accessToken ?? stored?.accessToken ?? null;
  if (!accessToken) {
    clearSession();
    return null;
  }

  try {
    return await sessionForToken(
      accessToken,
      activePersistence ?? stored?.persistence ?? "session"
    );
  } catch (error) {
    if (error instanceof SessionApiError && (error.status === 401 || error.status === 403)) {
      clearSession();
      return null;
    }
    throw error;
  }
}
