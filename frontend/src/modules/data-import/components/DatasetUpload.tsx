import { ChangeEvent, DragEvent, FormEvent, useRef, useState } from "react";
import {
  acceptedDatasetExtensions,
  DatasetUploadProps,
  maxDatasetSizeBytes,
  UploadState
} from "@/modules/data-import/types/upload";

function extensionOf(file: File): string {
  const name = file.name.toLowerCase();
  const extension = name.lastIndexOf(".");
  return extension >= 0 ? name.slice(extension) : "";
}

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function validateFile(file: File): string | null {
  if (!acceptedDatasetExtensions.includes(extensionOf(file) as (typeof acceptedDatasetExtensions)[number])) {
    return "Choose a CSV, XLSX or XLS file.";
  }
  if (file.size > maxDatasetSizeBytes) {
    return "Files must be 25 MB or smaller.";
  }
  return null;
}

export function DatasetUpload({ onUpload }: DatasetUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [state, setState] = useState<UploadState>("idle");

  function selectFile(nextFile: File | undefined) {
    if (!nextFile) return;
    const validationError = validateFile(nextFile);
    setError(validationError);
    setState("idle");
    setFile(validationError ? null : nextFile);
  }

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    selectFile(event.target.files?.[0]);
    event.target.value = "";
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    selectFile(event.dataTransfer.files[0]);
  }

  function removeFile() {
    setFile(null);
    setError(null);
    setState("idle");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || !onUpload) return;

    setError(null);
    setState("uploading");
    try {
      await onUpload(file);
      setState("success");
    } catch (uploadError) {
      setState("error");
      setError(uploadError instanceof Error ? uploadError.message : "The upload could not be completed.");
    }
  }

  const isUploading = state === "uploading";

  return (
    <form className="upload-card" onSubmit={handleSubmit}>
      <div
        className={`upload-zone${isDragging ? " is-dragging" : ""}${file ? " has-file" : ""}`}
        onDragEnter={(event) => {
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={(event) => {
          if (event.currentTarget === event.target) setIsDragging(false);
        }}
        onDrop={handleDrop}
      >
        <input
          ref={inputRef}
          className="visually-hidden"
          type="file"
          aria-label="Dataset file"
          accept=".csv,.xlsx,.xls"
          onChange={handleInputChange}
          disabled={isUploading}
        />
        <div className="upload-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" role="presentation">
            <path d="M12 16V4m0 0L7 9m5-5 5 5M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" />
          </svg>
        </div>
        <h3>{file ? "Dataset ready to upload" : "Bring your customer data to life"}</h3>
        <p>Drag and drop your file here, or browse from your computer.</p>
        <button type="button" className="button button-secondary" onClick={() => inputRef.current?.click()} disabled={isUploading}>
          Browse files
        </button>
        <small>CSV, XLSX or XLS · Maximum 25 MB</small>
      </div>

      {file && (
        <div className="selected-file" aria-live="polite">
          <div>
            <strong>{file.name}</strong>
            <span>{formatSize(file.size)}</span>
          </div>
          <button type="button" className="text-button" onClick={removeFile} disabled={isUploading}>
            Remove
          </button>
        </div>
      )}

      {error && <p className="upload-feedback upload-feedback-error" role="alert">{error}</p>}
      {state === "success" && <p className="upload-feedback upload-feedback-success" role="status">Upload started. Your dataset is being prepared.</p>}
      {!onUpload && <p className="upload-feedback" role="status">Select a workspace to enable dataset uploads.</p>}

      <button className="button button-primary upload-submit" type="submit" disabled={!file || !onUpload || isUploading}>
        {isUploading ? "Uploading..." : "Start analysis"}
      </button>
    </form>
  );
}
