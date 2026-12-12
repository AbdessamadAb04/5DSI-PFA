export const environment = {
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000/api/v1",
  useMockData: (import.meta.env.VITE_USE_MOCK_DATA ?? "").toLowerCase() === "true"
} as const;
