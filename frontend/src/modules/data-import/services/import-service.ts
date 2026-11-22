import { apiClient } from "@/shared/services/api-client";

export type ImportResponse = {
  id: string;
  status: string;
  filename?: string;
};

export function uploadDataset(file: File, workspaceId: string): Promise<ImportResponse> {
  const formData = new FormData();
  formData.append("file", file);

  return apiClient.post<ImportResponse>(
    `/imports?workspace_id=${encodeURIComponent(workspaceId)}`,
    formData
  );
}
