export const environment = {
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000/api/v1",
  workspaceId: import.meta.env.VITE_WORKSPACE_ID
} as const;
