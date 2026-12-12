import { apiClient } from "@/shared/services/api-client";

export type WorkspaceDashboardSummary = {
  total_customers: number;
  total_orders: number;
  total_revenue: number;
  average_order_value: number;
  at_risk_customers: number;
};

export function getWorkspaceDashboardSummary(workspaceId: string): Promise<WorkspaceDashboardSummary> {
  return apiClient.get<WorkspaceDashboardSummary>(
    `/analytics/dashboard?workspace_id=${encodeURIComponent(workspaceId)}`
  );
}
