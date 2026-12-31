import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  getWorkspaceDashboardSummary,
  type WorkspaceDashboardSummary
} from "@/modules/dashboard/services/workspace-dashboard-service";
import { LoadingMessage } from "@/shared/components/feedback/LoadingMessage";
import { useSession } from "@/shared/session/SessionContext";
import { apiClient } from "@/shared/services/api-client";
import { DEMO_WORKSPACE_ID, DEMO_WORKSPACE_NAME, DEMO_STATS } from "@/modules/demo/demoData";

type Workspace = {
  id: string;
  name: string;
};

type WorkspaceSummaryState = {
  summary?: WorkspaceDashboardSummary;
  error?: string;
};

const DEMO_WORKSPACE: Workspace = { id: DEMO_WORKSPACE_ID, name: DEMO_WORKSPACE_NAME };

export function WorkspaceDashboardPage() {
  const { workspaceId, selectWorkspace } = useSession();
  const [workspaces, setWorkspaces] = useState<Workspace[]>([DEMO_WORKSPACE]);
  const [summaries, setSummaries] = useState<Record<string, WorkspaceSummaryState>>({
    [DEMO_WORKSPACE_ID]: {
      summary: {
        total_customers: DEMO_STATS.totalCustomers,
        total_orders: DEMO_STATS.totalOrders,
        total_revenue: DEMO_STATS.totalRevenue,
        average_order_value: DEMO_STATS.avgOrderValue,
        at_risk_customers: DEMO_STATS.atRiskCustomers,
      },
    },
  });
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadWorkspaces() {
      try {
        const result = await apiClient.get<Workspace[]>("/workspaces");
        if (!active) return;
        const merged = [DEMO_WORKSPACE, ...result.filter((w) => w.id !== DEMO_WORKSPACE_ID)];
        setWorkspaces(merged);

        const summaryEntries = await Promise.all(
          result
            .filter((w) => w.id !== DEMO_WORKSPACE_ID)
            .map(async (workspace) => {
            try {
              const summary = await getWorkspaceDashboardSummary(workspace.id);
              return [workspace.id, { summary }] as const;
            } catch (caught) {
              return [
                workspace.id,
                {
                  error: caught instanceof Error
                    ? caught.message
                    : "Could not load imported data."
                }
              ] as const;
            }
          })
        );
        if (active) {
          setSummaries((prev) => ({
            ...prev,
            ...Object.fromEntries(summaryEntries),
            [DEMO_WORKSPACE_ID]: prev[DEMO_WORKSPACE_ID] ?? {
              summary: {
                total_customers: DEMO_STATS.totalCustomers,
                total_orders: DEMO_STATS.totalOrders,
                total_revenue: DEMO_STATS.totalRevenue,
                average_order_value: DEMO_STATS.avgOrderValue,
                at_risk_customers: DEMO_STATS.atRiskCustomers,
              },
            },
          }));
        }
      } catch {
        if (active) {
          // Keep demo workspace visible even when backend is unavailable.
          setWorkspaces([DEMO_WORKSPACE]);
          setError(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadWorkspaces();

    return () => {
      active = false;
    };
  }, []);

  const query = search.trim().toLocaleLowerCase();
  const filteredWorkspaces = workspaces.filter((workspace) =>
    workspace.name.toLocaleLowerCase().includes(query)
  );
  const countLabel = query
    ? `${filteredWorkspaces.length} of ${workspaces.length} workspaces`
    : `${workspaces.length} ${workspaces.length === 1 ? "workspace" : "workspaces"}`;

  return (
    <section className="workspace-dashboard" aria-labelledby="workspace-dashboard-title">
      <div className="workspace-dashboard-header">
        <h2 id="workspace-dashboard-title">Your Workspaces</h2>
      </div>

      <label className="workspace-search">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="10.8" cy="10.8" r="6.8" />
          <path d="m16 16 4.5 4.5" />
        </svg>
        <input
          type="search"
          aria-label="Search workspaces"
          placeholder="Search workspaces"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </label>

      {loading ? (
        <LoadingMessage label="Loading workspaces" />
      ) : error ? (
        <p className="workspace-dashboard-message workspace-dashboard-error" role="alert">
          {error}
        </p>
      ) : (
        <>
          <p className="workspace-dashboard-count" aria-live="polite">
            {countLabel}
          </p>
          {filteredWorkspaces.length > 0 ? (
            <ul className="workspace-list">
              {filteredWorkspaces.map((workspace) => {
                const workspaceSummary = summaries[workspace.id];
                return (
                  <li className="workspace-card" key={workspace.id}>
                    <Link
                      className="workspace-card-link"
                      to={`/dashboard/workspace/${encodeURIComponent(workspace.id)}`}
                      aria-label={`Open workspace ${workspace.name}`}
                      onClick={() => selectWorkspace(workspace.id)}
                    >
                      <span className="workspace-card-heading">
                        <h3>{workspace.name}</h3>
                        {workspace.id === workspaceId ? (
                          <span className="workspace-current-badge">Current</span>
                        ) : null}
                      </span>
                      <span className="workspace-card-meta">
                        <span className="workspace-plan-badge">Free plan</span>
                        {workspaceSummary?.summary ? (
                          <span className="workspace-data-index">
                            {workspaceSummary.summary.total_customers.toLocaleString()} customers
                            {" · "}
                            {workspaceSummary.summary.total_orders.toLocaleString()} orders
                          </span>
                        ) : workspaceSummary?.error ? (
                          <span className="workspace-data-index workspace-data-index--error">
                            Data index unavailable: {workspaceSummary.error}
                          </span>
                        ) : (
                          <span className="workspace-data-index" role="status">
                            Loading data index…
                          </span>
                        )}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="workspace-dashboard-message" role="status">
              {workspaces.length === 0
                ? "No workspaces found."
                : "No workspaces match your search."}
            </p>
          )}
        </>
      )}
    </section>
  );
}
