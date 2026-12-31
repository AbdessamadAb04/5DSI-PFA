import { environment } from "@/app/config/environment";
import { apiClient } from "@/shared/services/api-client";
import {
  mockCompleteWorkflow,
  mockComputeProfile,
  mockComputeQuality,
  mockConfirmMapping,
  mockDeleteImport,
  mockGetExecution,
  mockGetImport,
  mockGetMapping,
  mockGetProfile,
  mockGetQuality,
  mockGetWorkflow,
  mockListImports,
  mockPersistImport,
  mockRestartImport,
  mockRunImport,
  mockUploadDataset,
  mockValidateImport
} from "@/modules/data-import/mocks/mockBackend";
import type {
  ExecutionResult,
  ImportListItem,
  ImportResponse,
  MappingConfirmation,
  MappingPayload,
  MappingSnapshot,
  PersistResult,
  ProfileResult,
  QualityResult,
  ValidationResult,
  WorkflowSummary
} from "@/modules/data-import/types/import";

function workspaceImportsPath(workspaceId: string): string {
  return `/workspaces/${encodeURIComponent(workspaceId)}/imports`;
}

function importPath(workspaceId: string, importId: string, suffix = ""): string {
  return `${workspaceImportsPath(workspaceId)}/${encodeURIComponent(importId)}${suffix}`;
}

export function uploadDataset(file: File, workspaceId: string): Promise<ImportResponse> {
  if (environment.useMockData) return mockUploadDataset(file, workspaceId);
  const formData = new FormData();
  formData.append("file", file);

  return apiClient.post<ImportResponse>(
    workspaceImportsPath(workspaceId),
    formData
  );
}

export function listImports(workspaceId: string): Promise<ImportListItem[]> {
  if (environment.useMockData) return mockListImports(workspaceId);
  return apiClient.get<ImportListItem[]>(workspaceImportsPath(workspaceId));
}

export function deleteImport(importId: string, workspaceId: string): Promise<void> {
  if (environment.useMockData) return mockDeleteImport();
  return apiClient.delete<void>(importPath(workspaceId, importId));
}

export function getImport(importId: string, workspaceId: string): Promise<ImportResponse> {
  if (environment.useMockData) return mockGetImport(importId, workspaceId);
  return apiClient.get<ImportResponse>(importPath(workspaceId, importId));
}

export function getWorkflow(importId: string, workspaceId: string): Promise<WorkflowSummary> {
  if (environment.useMockData) return mockGetWorkflow(importId, workspaceId);
  return apiClient.get<WorkflowSummary>(
    importPath(workspaceId, importId, "/workflow")
  );
}

export function completeWorkflow(
  importId: string,
  workspaceId: string,
  analysisRunId: string
): Promise<WorkflowSummary> {
  if (environment.useMockData) return mockCompleteWorkflow(importId, workspaceId);
  return apiClient.post<WorkflowSummary>(
    importPath(workspaceId, importId, "/workflow/complete"),
    { analysis_run_id: analysisRunId }
  );
}

export function computeProfile(importId: string, workspaceId: string): Promise<ProfileResult> {
  if (environment.useMockData) return mockComputeProfile(importId, workspaceId);
  return apiClient.post<ProfileResult>(
    importPath(workspaceId, importId, "/profile")
  );
}

export function getProfile(importId: string, workspaceId: string): Promise<ProfileResult> {
  if (environment.useMockData) return mockGetProfile(importId, workspaceId);
  return apiClient.get<ProfileResult>(
    importPath(workspaceId, importId, "/profile")
  );
}

export function getMapping(importId: string, workspaceId: string): Promise<MappingSnapshot> {
  if (environment.useMockData) return mockGetMapping(importId, workspaceId);
  return apiClient.get<MappingSnapshot>(
    importPath(workspaceId, importId, "/mapping")
  );
}

export function confirmMapping(
  importId: string,
  workspaceId: string,
  payload: MappingPayload
): Promise<MappingConfirmation> {
  if (environment.useMockData) return mockConfirmMapping(importId, workspaceId, payload);
  return apiClient.put<MappingConfirmation>(
    importPath(workspaceId, importId, "/mapping"),
    payload
  );
}

export function validateImport(importId: string, workspaceId: string): Promise<ValidationResult> {
  if (environment.useMockData) return mockValidateImport(importId, workspaceId);
  return apiClient.post<ValidationResult>(
    importPath(workspaceId, importId, "/validate")
  );
}

export function getQuality(
  importId: string,
  workspaceId: string,
  scope?: "staged_mapped" | "prepared"
): Promise<QualityResult> {
  if (environment.useMockData) return mockGetQuality(importId, workspaceId);
  const query = scope ? `?scope=${encodeURIComponent(scope)}` : "";
  return apiClient.get<QualityResult>(
    `${importPath(workspaceId, importId, "/quality")}${query}`
  );
}

export function computeQuality(importId: string, workspaceId: string): Promise<QualityResult> {
  if (environment.useMockData) return mockComputeQuality(importId, workspaceId);
  return apiClient.post<QualityResult>(
    importPath(workspaceId, importId, "/quality")
  );
}

export function persistImport(importId: string, workspaceId: string): Promise<PersistResult> {
  if (environment.useMockData) return mockPersistImport(importId, workspaceId);
  return apiClient.post<PersistResult>(
    importPath(workspaceId, importId, "/clean")
  );
}

export function runImport(importId: string, workspaceId: string): Promise<ExecutionResult> {
  if (environment.useMockData) return mockRunImport(importId, workspaceId);
  return apiClient.post<ExecutionResult>(
    importPath(workspaceId, importId, "/run")
  );
}

export function restartImport(importId: string, workspaceId: string): Promise<ExecutionResult> {
  if (environment.useMockData) return mockRestartImport(importId, workspaceId);
  return apiClient.post<ExecutionResult>(
    importPath(workspaceId, importId, "/restart")
  );
}

export function getExecution(importId: string, workspaceId: string): Promise<ExecutionResult> {
  if (environment.useMockData) return mockGetExecution(importId, workspaceId);
  return apiClient.get<ExecutionResult>(
    importPath(workspaceId, importId, "/execution")
  );
}

export type { ImportResponse };
