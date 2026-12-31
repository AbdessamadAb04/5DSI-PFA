import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import type { ReactNode } from "react";
import { Leftbar } from "@/modules/dashboard/components/Leftbar";
import { WorkspaceImportsPage } from "@/modules/data-import/pages/WorkspaceImportsPage";
import { getWorkspaceDashboardSummary, type WorkspaceDashboardSummary } from "@/modules/dashboard/services/workspace-dashboard-service";
import { LoadingMessage } from "@/shared/components/feedback/LoadingMessage";
import { apiClient } from "@/shared/services/api-client";
import { useSession } from "@/shared/session/SessionContext";
import { DEMO_WORKSPACE_ID, DEMO_WORKSPACE_NAME, DEMO_STATS } from "@/modules/demo/demoData";
import { DemoAnalyticsPage } from "@/modules/demo/pages/DemoAnalyticsPage";
import { DemoPredictivePage } from "@/modules/demo/pages/DemoPredictivePage";
import { DemoOverview } from "@/modules/demo/components/DemoOverview";
import { DemoDatasetPage } from "@/modules/demo/pages/DemoDatasetPage";
import { DemoAiCopilot } from "@/modules/demo/components/DemoAiCopilot";

type Workspace = {
  id: string;
  name: string;
};

const workspaceSections = ["overview", "dataset", "imports", "analytics", "predictive", "settings"];

export function WorkspacePage() {
  const { workspaceId: routeWorkspaceId, section: routeSection } =
    useParams<{ workspaceId: string; section?: string }>();
  const { selectWorkspace } = useSession();
  const navigate = useNavigate();
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [summary, setSummary] = useState<WorkspaceDashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const workspacePath = routeWorkspaceId
    ? `/dashboard/workspace/${encodeURIComponent(routeWorkspaceId)}`
    : "/dashboard";
  const section = routeSection ?? "overview";
  const hasImportedData = Boolean(
    summary && (summary.total_customers > 0 || summary.total_orders > 0)
  );

  useEffect(() => {
    if (!routeSection) {
      navigate(`${workspacePath}/overview`, { replace: true });
    } else if (!workspaceSections.includes(routeSection)) {
      navigate(`${workspacePath}/overview`, { replace: true });
    }
  }, [navigate, routeSection, workspacePath]);

  useEffect(() => {
    let active = true;

    async function loadWorkspace() {
      setLoading(true);
      setError(null);
      try {
        if (!routeWorkspaceId) {
          throw new Error("Workspace not found.");
        }

        if (routeWorkspaceId === DEMO_WORKSPACE_ID) {
          if (active) {
            selectWorkspace(DEMO_WORKSPACE_ID);
            setWorkspace({ id: DEMO_WORKSPACE_ID, name: DEMO_WORKSPACE_NAME });
            setSummary({
              total_customers: DEMO_STATS.totalCustomers,
              total_orders: DEMO_STATS.totalOrders,
              total_revenue: DEMO_STATS.totalRevenue,
              average_order_value: DEMO_STATS.avgOrderValue,
              at_risk_customers: DEMO_STATS.atRiskCustomers,
            });
          }
          return;
        }

        const workspaces = await apiClient.get<Workspace[]>("/workspaces");
        const selectedWorkspace = workspaces.find((item) => item.id === routeWorkspaceId);
        if (!selectedWorkspace) {
          throw new Error("Workspace not found or you do not have access.");
        }

        const workspaceSummary = await getWorkspaceDashboardSummary(selectedWorkspace.id);
        if (active) {
          selectWorkspace(selectedWorkspace.id);
          setWorkspace(selectedWorkspace);
          setSummary(workspaceSummary);
        }
      } catch (caught) {
        if (active) {
          setError(caught instanceof Error ? caught.message : "Could not load this workspace.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadWorkspace();
    return () => {
      active = false;
    };
  }, [routeWorkspaceId, selectWorkspace]);

  function openImports() {
    navigate(`${workspacePath}/imports`);
  }

  return (
    <div className="workspace-layout">
      {routeWorkspaceId ? <Leftbar workspaceId={routeWorkspaceId} /> : null}
      <div className="workspace-page-content">
        {loading ? (
          <LoadingMessage label="Loading workspace" />
        ) : error || !workspace || !summary ? (
          <section className="workspace-page-state">
            <p className="workspace-page-error" role="alert">
              {error ?? "Could not load this workspace."}
            </p>
            <Link to="/dashboard">Back to workspaces</Link>
          </section>
        ) : (
          <section className="workspace-page">
            {section === "overview" ? (
              routeWorkspaceId === DEMO_WORKSPACE_ID ? (
                <DemoOverview workspaceName={workspace.name} onOpenImports={openImports} />
              ) : (
              <div className="workspace-overview">
                <section className="workspace-health" aria-label="Workspace health">
                  <div className="workspace-overview-heading">
                    <h2 id="workspace-page-title">{workspace.name}</h2>
                    <span className="workspace-plan-badge">Free plan</span>
                  </div>
                  <div className="workspace-health-stats" aria-label="Workspace statistics">
                    <div className="workspace-stat">
                      <span className="workspace-stat-icon" aria-hidden="true">
                        <span className={`workspace-health-indicator${hasImportedData ? " is-healthy" : ""}`} />
                      </span>
                      <div className="workspace-stat-copy">
                        <span className="workspace-stat-label">DATA STATUS</span>
                        <strong>{hasImportedData ? "Healthy" : "Awaiting dataset"}</strong>
                      </div>
                    </div>
                    <WorkspaceStat
                      label="Workspace status"
                      value="Active"
                      icon={<><rect x="3" y="7" width="18" height="14" rx="2" /><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18M10 12v2h4v-2" /></>}
                    />
                    <WorkspaceStat
                      label="Orders"
                      value={summary.total_orders.toLocaleString()}
                      icon={<><path d="M4 5h16l-1.5 15h-13L4 5Z" /><path d="M9 9a3 3 0 0 0 6 0M3 5h18" /></>}
                    />
                    <WorkspaceStat
                      label="Revenue"
                      value={summary.total_revenue.toLocaleString(undefined, {
                        style: "currency",
                        currency: "USD",
                        maximumFractionDigits: 0
                      })}
                      icon={<><circle cx="12" cy="12" r="9" /><path d="M15 8.5c-.6-.6-1.5-1-2.7-1-1.4 0-2.4.7-2.4 1.8 0 2.8 5.4 1.1 5.4 4.1 0 1.2-1.1 2.1-2.7 2.1-1.2 0-2.3-.4-3-1.2M12 5.5v13" /></>}
                    />
                    <WorkspaceStat
                      label="At-risk customers"
                      value={summary.at_risk_customers.toLocaleString()}
                      icon={<><path d="M12 3 2.8 19h18.4L12 3Z" /><path d="M12 9v4M12 16h.01" /></>}
                    />
                    <WorkspaceStat
                      label="Customers"
                      value={summary.total_customers.toLocaleString()}
                      icon={<><circle cx="9" cy="8" r="3" /><path d="M3 19v-1a6 6 0 0 1 12 0v1M16 5.5a3 3 0 0 1 0 5.8M18 14a5 5 0 0 1 3 4.5V19" /></>}
                    />
                  </div>
                </section>

                <section className="workspace-schema-panel" aria-label="Database schema">
                  {hasImportedData ? (
                    <>
                      <div className="workspace-schema-header">
                        <span className="workspace-schema-live">Connected</span>
                      </div>
                      <div className="workspace-schema-canvas" aria-label="Workspace database entities">
                        <div className="workspace-schema-relationships" aria-hidden="true">
                          <span className="workspace-schema-relationship workspace-schema-relationship--customer-order" />
                          <span className="workspace-schema-relationship workspace-schema-relationship--order-item" />
                          <span className="workspace-schema-relationship workspace-schema-relationship--product-item" />
                        </div>
                        <div className="workspace-schema-entities">
                          <SchemaEntity name="Customers" count={summary.total_customers} />
                          <SchemaEntity name="Orders" count={summary.total_orders} />
                          <SchemaEntity name="Order Items" />
                          <SchemaEntity name="Products" />
                        </div>
                      </div>
                    </>
                  ) : (
                    <ImportShortcut onOpen={openImports} />
                  )}
                </section>
              </div>
              )
            ) : section === "dataset" ? (
              routeWorkspaceId === DEMO_WORKSPACE_ID ? <DemoDatasetPage /> : (
              <section className="workspace-dataset" aria-label="Dataset">
                <h3>Dataset</h3>
                <ImportShortcut onOpen={openImports} />
              </section>
              )
            ) : section === "imports" ? (
              <WorkspaceImportsPage workspaceId={workspace.id} />
            ) : section === "analytics" ? (
              routeWorkspaceId === DEMO_WORKSPACE_ID ? <DemoAnalyticsPage /> : (
              <section className="workspace-section-placeholder" aria-labelledby="workspace-analytics-title">
                <h3 id="workspace-analytics-title">Analytics</h3>
                <p>Workspace analytics will be available here.</p>
              </section>
              )
            ) : section === "predictive" ? (
              routeWorkspaceId === DEMO_WORKSPACE_ID ? <DemoPredictivePage /> : (
              <section className="workspace-section-placeholder" aria-labelledby="workspace-predictive-title">
                <h3 id="workspace-predictive-title">Predictive Analytics</h3>
                <p>Predictive analytics will be available here.</p>
              </section>
              )
            ) : (
              <section className="workspace-section-placeholder" aria-labelledby="workspace-settings-title">
                <h3 id="workspace-settings-title">Workspace Settings</h3>
                <p>Workspace settings will be available here.</p>
              </section>
            )}
          </section>
        )}
      </div>
      {routeWorkspaceId === DEMO_WORKSPACE_ID ? <DemoAiCopilot /> : null}
    </div>
  );
}

function ImportShortcut({ onOpen }: { onOpen: () => void }) {
  return (
    <div className="workspace-import-shortcut">
      <span className="workspace-import-shortcut-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <path d="M12 16V4m0 0L7 9m5-5 5 5M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" />
        </svg>
      </span>
      <h3>Start with your customer data</h3>
      <p>Open Imports to add a file or continue an existing workflow.</p>
      <button type="button" className="button button-primary" onClick={onOpen}>
        Go to Imports
      </button>
    </div>
  );
}

function WorkspaceStat({
  label,
  value,
  icon
}: {
  label: string;
  value: string;
  icon: ReactNode;
}) {
  return (
    <div className="workspace-stat">
      <span className="workspace-stat-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24">{icon}</svg>
      </span>
      <div className="workspace-stat-copy">
        <span className="workspace-stat-label">{label}</span>
        <strong>{value}</strong>
      </div>
    </div>
  );
}

function SchemaEntity({ name, count }: { name: string; count?: number }) {
  return (
    <div className="workspace-schema-entity">
      <span className="workspace-schema-entity-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <ellipse cx="12" cy="5" rx="8" ry="3" />
          <path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" />
        </svg>
      </span>
      <span className="workspace-schema-entity-copy">
        <strong>{name}</strong>
        {count !== undefined ? <small>{count.toLocaleString()} records</small> : null}
      </span>
    </div>
  );
}
