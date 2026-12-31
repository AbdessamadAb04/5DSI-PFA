import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from "react-router-dom";
import type { ReactNode } from "react";
import { AppLayout } from "@/app/layouts/AppLayout";
import { AuthPage } from "@/modules/auth/pages/AuthPage";
import { ProfilePage } from "@/modules/auth/pages/ProfilePage";
import { DashboardPage } from "@/modules/dashboard/pages/DashboardPage";
import { Home } from "@/modules/dashboard/pages/Home";
import { WorkspaceDashboardPage } from "@/modules/dashboard/pages/WorkspaceDashboardPage";
import { WorkspacePage } from "@/modules/dashboard/pages/WorkspacePage";
import { ImportWorkspace } from "@/modules/data-import/pages/ImportWorkspace";
import { DEMO_WORKSPACE_ID } from "@/modules/demo/demoData";
import { demoWorkflowServices } from "@/modules/demo/demoWorkflowBackend";
import { LoadingMessage } from "@/shared/components/feedback/LoadingMessage";
import { PlaceholderPage } from "@/shared/components/feedback/PlaceholderPage";
import { SessionProvider, useSession } from "@/shared/session/SessionContext";

const placeholderRoutes = [
  { path: "product/segmentation", title: "Customer segmentation" },
  { path: "product/predictions", title: "Churn signals" },
  { path: "product/intelligence", title: "Business intelligence" },
  { path: "solutions/retail", title: "For Retail" },
  { path: "solutions/ecommerce", title: "For E-commerce" },
  { path: "solutions/saas", title: "For SaaS" },
  { path: "solutions/finance", title: "For Financial Services" },
  { path: "solutions/healthcare", title: "For Healthcare" },
  { path: "resources/docs", title: "Documentation" },
  { path: "resources/api", title: "API reference" },
  { path: "resources/blog", title: "Blog" },
  { path: "resources/case-studies", title: "Case studies" },
  { path: "resources/help", title: "Help center" },
  { path: "developers", title: "Developers" },
  { path: "customers", title: "Customers" },
  { path: "pricing", title: "Pricing" },
] as const;

function RequireSession({ children }: { children: ReactNode }) {
  const { status, token, error } = useSession();
  const location = useLocation();
  const isDemo =
    location.pathname === `/dashboard/workspace/${DEMO_WORKSPACE_ID}` ||
    location.pathname.startsWith(`/dashboard/workspace/${DEMO_WORKSPACE_ID}/`);

  if (isDemo) return children;
  if (status === "loading") {
    return <LoadingMessage label="Checking your sign-in" />;
  }
  if (status !== "ready" || !token) {
    return <Navigate to="/login" replace state={{ from: location, message: error }} />;
  }
  return children;
}

function LegacyWorkspaceRedirect() {
  const { workspaceId, section } = useParams<{ workspaceId: string; section?: string }>();
  return workspaceId
    ? <Navigate
        to={`/dashboard/workspace/${encodeURIComponent(workspaceId)}/${section ?? "overview"}`}
        replace
      />
    : <Navigate to="/dashboard" replace />;
}

function LegacyImportsRedirect() {
  const { workspaceId } = useSession();
  return workspaceId
    ? <Navigate
        to={`/dashboard/workspace/${encodeURIComponent(workspaceId)}/imports`}
        replace
      />
    : <Navigate to="/dashboard" replace />;
}

function LegacyImportRedirect() {
  const { importId } = useParams<{ importId: string }>();
  const { workspaceId } = useSession();
  return workspaceId && importId
    ? <Navigate
        to={`/dashboard/workspace/${encodeURIComponent(workspaceId)}/imports/${encodeURIComponent(importId)}`}
        replace
      />
    : <Navigate to="/dashboard" replace />;
}

function DemoAwareImportWorkspace() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  return workspaceId === DEMO_WORKSPACE_ID
    ? <ImportWorkspace services={demoWorkflowServices} allowUnauthenticated />
    : <ImportWorkspace />;
}

export function AppRouter() {
  return (
    <SessionProvider>
      <BrowserRouter>
        <Routes>
          <Route
            path="dashboard/workspace/:workspaceId/imports/:importId"
            element={
              <RequireSession>
                <DemoAwareImportWorkspace />
              </RequireSession>
            }
          />
          <Route element={<AppLayout />}>
            <Route index element={<Home />} />
            <Route path="dashboard" element={<RequireSession><WorkspaceDashboardPage /></RequireSession>} />
            <Route path="dashboard/workspace/:workspaceId/:section?" element={<RequireSession><WorkspacePage /></RequireSession>} />
            <Route path="dashboard/workspaces/:workspaceId/:section?" element={<LegacyWorkspaceRedirect />} />
            <Route
              path="workspace/:workspaceId/:section?"
              element={<LegacyWorkspaceRedirect />}
            />
            <Route path="product/overview" element={<RequireSession><DashboardPage /></RequireSession>} />
            <Route path="product/data-import" element={<LegacyImportsRedirect />} />
            <Route path="imports" element={<LegacyImportsRedirect />} />
            <Route path="imports/:importId" element={<LegacyImportRedirect />} />
            <Route path="analytics" element={<RequireSession><PlaceholderPage title="Analytics" /></RequireSession>} />
            <Route path="settings" element={<RequireSession><PlaceholderPage title="Settings" /></RequireSession>} />
            <Route path="login" element={<AuthPage mode="login" />} />
            <Route path="register" element={<AuthPage mode="register" />} />
            <Route path="profile" element={<RequireSession><ProfilePage /></RequireSession>} />
            {placeholderRoutes.map((route) => (
              <Route
                key={route.path}
                path={route.path}
                element={<PlaceholderPage title={route.title} />}
              />
            ))}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </SessionProvider>
  );
}
