import { environment } from "@/app/config/environment";
import { mockApiResponse } from "@/modules/data-import/mocks/mockBackend";
import {
  ACCESS_TOKEN_STORAGE_KEY,
  getSessionToken,
  invalidateSession
} from "@/shared/auth/session-service";

export { ACCESS_TOKEN_STORAGE_KEY };

export class ApiError extends Error {
  readonly status: number;
  readonly detail: unknown;

  constructor(message: string, status: number, detail: unknown = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
}

type RequestOptions = Omit<RequestInit, "body"> & {
  body?: BodyInit | Record<string, unknown> | null;
};

function messageFromDetail(detail: unknown, fallback: string): string {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    const descriptions = detail
      .map((item) => {
        if (item && typeof item === "object" && "description" in item) {
          return String((item as { description: unknown }).description);
        }
        return String(item);
      })
      .filter(Boolean);
    return descriptions.join("; ") || fallback;
  }
  if (detail && typeof detail === "object" && "error" in detail) {
    return String((detail as { error: unknown }).error);
  }
  return fallback;
}

async function request<T>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  if (environment.useMockData) {
    const mocked = mockApiResponse(path, options.method ?? "GET");
    if (mocked !== undefined) return mocked as T;
  }

  const headers = new Headers(options.headers);
  headers.set("Accept", "application/json");

  const token = getSessionToken();
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  let body = options.body;
  if (body && typeof body === "object" && !(body instanceof FormData) && !(body instanceof Blob)) {
    headers.set("Content-Type", "application/json");
    body = JSON.stringify(body);
  }

  const response = await fetch(`${environment.apiBaseUrl}${path}`, {
    ...options,
    headers,
    body
  });

  if (!response.ok) {
    if (response.status === 401 && token) invalidateSession();
    const text = await response.text();
    let payload: unknown = text;
    try {
      payload = text ? JSON.parse(text) : null;
    } catch {
      payload = text;
    }
    const detail =
      payload && typeof payload === "object" && "detail" in payload
        ? (payload as { detail: unknown }).detail
        : payload;
    const message = messageFromDetail(detail, "The API request failed.");
    throw new ApiError(message, response.status, detail);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

export const apiClient = {
  get: <T>(path: string, options?: RequestOptions) => request<T>(path, { ...options, method: "GET" }),
  post: <T>(path: string, body?: RequestOptions["body"], options?: RequestOptions) =>
    request<T>(path, { ...options, method: "POST", body }),
  put: <T>(path: string, body?: RequestOptions["body"], options?: RequestOptions) =>
    request<T>(path, { ...options, method: "PUT", body }),
  delete: <T>(path: string, options?: RequestOptions) =>
    request<T>(path, { ...options, method: "DELETE" }),
  patch: <T>(path: string, body?: RequestOptions["body"], options?: RequestOptions) =>
    request<T>(path, { ...options, method: "PATCH", body })
};
