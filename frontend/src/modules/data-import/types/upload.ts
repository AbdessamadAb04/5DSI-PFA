export const acceptedDatasetExtensions = [".csv", ".xlsx", ".xls"] as const;
export const maxDatasetSizeBytes = 25 * 1024 * 1024;

export type UploadState = "idle" | "uploading" | "success" | "error";

export type DatasetUploadProps = {
  onUpload?: (file: File) => Promise<void>;
};
