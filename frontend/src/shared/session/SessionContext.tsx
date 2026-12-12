import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from "react";
import {
  clearSession,
  getCurrentSession,
  SESSION_INVALIDATED_EVENT,
  registerAccount,
  selectWorkspace as selectWorkspaceSession,
  signIn,
  updateSessionProfile,
  validateStoredSession,
  type Session
} from "@/shared/auth/session-service";

type SessionStatus = "loading" | "unauthenticated" | "ready" | "error";

type SessionContextValue = {
  workspaceId: string | null;
  email: string | null;
  name: string | null;
  token: string | null;
  status: SessionStatus;
  error: string | null;
  ensureSession: () => Promise<Session>;
  signIn: (email: string, password: string, rememberMe?: boolean) => Promise<Session>;
  register: (name: string, email: string, password: string) => Promise<Session>;
  signOut: () => void;
  updateProfile: (profile: Pick<Session, "email" | "name">) => void;
  selectWorkspace: (workspaceId: string) => void;
  retry: () => Promise<Session | null>;
};

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [status, setStatus] = useState<SessionStatus>(() =>
    getCurrentSession() ? "loading" : "unauthenticated"
  );
  const [error, setError] = useState<string | null>(null);

  const validate = useCallback(async () => {
    setStatus("loading");
    setError(null);
    try {
      const verifiedSession = await validateStoredSession();
      setSession(verifiedSession);
      setStatus(verifiedSession ? "ready" : "unauthenticated");
      return verifiedSession;
    } catch (caught) {
      setSession(null);
      setError(caught instanceof Error ? caught.message : "Could not verify your account.");
      setStatus("error");
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    void validateStoredSession()
      .then((verifiedSession) => {
        if (!active) return;
        setSession(verifiedSession);
        setStatus(verifiedSession ? "ready" : "unauthenticated");
      })
      .catch((caught: unknown) => {
        if (!active) return;
        setSession(null);
        setError(caught instanceof Error ? caught.message : "Could not verify your account.");
        setStatus("error");
      });

    const handleInvalidated = () => {
      setSession(null);
      setStatus("unauthenticated");
      setError("Your session expired. Please sign in again.");
    };
    window.addEventListener(SESSION_INVALIDATED_EVENT, handleInvalidated);
    return () => {
      active = false;
      window.removeEventListener(SESSION_INVALIDATED_EVENT, handleInvalidated);
    };
  }, []);

  const authenticate = useCallback(
    async (operation: () => Promise<Session>) => {
      setStatus("loading");
      setError(null);
      try {
        const authenticatedSession = await operation();
        setSession(authenticatedSession);
        setStatus("ready");
        return authenticatedSession;
      } catch (caught) {
        setSession(null);
        setError(caught instanceof Error ? caught.message : "Authentication failed.");
        setStatus("unauthenticated");
        throw caught;
      }
    },
    []
  );

  const signInWithCredentials = useCallback(
    (email: string, password: string, rememberMe = false) =>
      authenticate(() => signIn(email, password, rememberMe)),
    [authenticate]
  );

  const register = useCallback(
    (name: string, email: string, password: string) =>
      authenticate(() => registerAccount(name, email, password)),
    [authenticate]
  );

  const ensure = useCallback(async () => {
    if (status === "ready" && session) return session;
    throw new Error("Please sign in before using the workflow.");
  }, [session, status]);

  const signOut = useCallback(() => {
    clearSession();
    setSession(null);
    setError(null);
    setStatus("unauthenticated");
  }, []);

  const updateProfile = useCallback((profile: Pick<Session, "email" | "name">) => {
    const updatedSession = updateSessionProfile(profile);
    if (updatedSession) setSession(updatedSession);
  }, []);

  const selectWorkspace = useCallback((workspaceId: string) => {
    setSession(selectWorkspaceSession(workspaceId));
  }, []);

  const value = useMemo<SessionContextValue>(
    () => ({
      workspaceId: session?.workspaceId ?? null,
      email: session?.email ?? null,
      name: session?.name ?? null,
      token: session?.accessToken ?? null,
      status,
      error,
      ensureSession: ensure,
      signIn: signInWithCredentials,
      register,
      signOut,
      updateProfile,
      selectWorkspace,
      retry: validate
    }),
    [session, status, error, ensure, signInWithCredentials, register, signOut, updateProfile, selectWorkspace, validate]
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const context = useContext(SessionContext);
  if (!context) {
    throw new Error("useSession must be used within a SessionProvider");
  }
  return context;
}
