export const acceptedDatasetExtensions = [".csv", ".xlsx"] as const;
export const maxDatasetSizeBytes = 25 * 1024 * 1024;

export type UploadState = "idle" | "uploading" | "success" | "error";

export type DatasetUploadProps = {
  onUpload?: (files: File[]) => Promise<void>;
  ready?: boolean;
  unavailableReason?: string | null;
  requiresSignIn?: boolean;
};
