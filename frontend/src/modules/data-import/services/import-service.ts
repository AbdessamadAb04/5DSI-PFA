import { apiClient } from "@/shared/services/api-client";
import type {
  ExecutionResult,
  ImportResponse,
  MappingConfirmation,
  MappingPayload,
  MappingSnapshot,
  PersistResult,
  ProfileResult,
  QualityResult,
  ValidationResult
} from "@/modules/data-import/types/import";

function workspacePath(path: string, workspaceId: string): string {
  const separator = path.includes("?") ? "&" : "?";
  return `${path}${separator}workspace_id=${encodeURIComponent(workspaceId)}`;
}

function importPath(importId: string, suffix = ""): string {
  return `/imports/${encodeURIComponent(importId)}${suffix}`;
}

export function uploadDataset(file: File, workspaceId: string): Promise<ImportResponse> {
  const formData = new FormData();
  formData.append("file", file);

  return apiClient.post<ImportResponse>(
    workspacePath("/imports", workspaceId),
    formData
  );
}

export function getImport(importId: string, workspaceId: string): Promise<ImportResponse> {
  return apiClient.get<ImportResponse>(
    workspacePath(importPath(importId), workspaceId)
  );
}

export function computeProfile(importId: string, workspaceId: string): Promise<ProfileResult> {
  return apiClient.post<ProfileResult>(
    workspacePath(importPath(importId, "/profile"), workspaceId)
  );
}

export function getProfile(importId: string, workspaceId: string): Promise<ProfileResult> {
  return apiClient.get<ProfileResult>(
    workspacePath(importPath(importId, "/profile"), workspaceId)
  );
}

export function getMapping(importId: string, workspaceId: string): Promise<MappingSnapshot> {
  return apiClient.get<MappingSnapshot>(
    workspacePath(importPath(importId, "/mapping"), workspaceId)
  );
}

export function confirmMapping(
  importId: string,
  workspaceId: string,
  payload: MappingPayload
): Promise<MappingConfirmation> {
  return apiClient.put<MappingConfirmation>(
    workspacePath(importPath(importId, "/mapping"), workspaceId),
    payload
  );
}

export function validateImport(importId: string, workspaceId: string): Promise<ValidationResult> {
  return apiClient.post<ValidationResult>(
    workspacePath(importPath(importId, "/validate"), workspaceId)
  );
}

export function getQuality(importId: string, workspaceId: string): Promise<QualityResult> {
  return apiClient.get<QualityResult>(
    workspacePath(importPath(importId, "/quality"), workspaceId)
  );
}

export function computeQuality(importId: string, workspaceId: string): Promise<QualityResult> {
  return apiClient.post<QualityResult>(
    workspacePath(importPath(importId, "/quality"), workspaceId)
  );
}

export function persistImport(importId: string, workspaceId: string): Promise<PersistResult> {
  return apiClient.post<PersistResult>(
    workspacePath(importPath(importId, "/clean"), workspaceId)
  );
}

export function runImport(importId: string, workspaceId: string): Promise<ExecutionResult> {
  return apiClient.post<ExecutionResult>(
    workspacePath(importPath(importId, "/run"), workspaceId)
  );
}

export function getExecution(importId: string, workspaceId: string): Promise<ExecutionResult> {
  return apiClient.get<ExecutionResult>(
    workspacePath(importPath(importId, "/execution"), workspaceId)
  );
}

export type { ImportResponse };
