import { ChangeEvent, DragEvent, FormEvent, useRef, useState } from "react";
import { Link } from "react-router-dom";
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

function formatExtension(file: File): string {
  const extension = extensionOf(file).replace(".", "");
  return extension ? extension.toUpperCase() : "FILE";
}

function validateFile(file: File): string | null {
  if (!acceptedDatasetExtensions.includes(extensionOf(file) as (typeof acceptedDatasetExtensions)[number])) {
    return "Choose a CSV or XLSX file.";
  }
  if (file.size > maxDatasetSizeBytes) {
    return "Files must be 25 MB or smaller.";
  }
  return null;
}

function fileKey(file: File): string {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

export function DatasetUpload({
  onUpload,
  ready = true,
  unavailableReason,
  requiresSignIn = false
}: DatasetUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [state, setState] = useState<UploadState>("idle");

  function addFiles(incoming: File[]) {
    if (incoming.length === 0) return;

    const valid: File[] = [];
    let validationError: string | null = null;
    for (const file of incoming) {
      const message = validateFile(file);
      if (message) {
        validationError = message;
        continue;
      }
      valid.push(file);
    }

    setError(validationError);
    setState("idle");
    setFiles((current) => {
      const seen = new Set(current.map(fileKey));
      const merged = [...current];
      for (const file of valid) {
        const key = fileKey(file);
        if (!seen.has(key)) {
          seen.add(key);
          merged.push(file);
        }
      }
      return merged;
    });
  }

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    addFiles(Array.from(event.target.files ?? []));
    event.target.value = "";
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    addFiles(Array.from(event.dataTransfer.files));
  }

  function removeFile(index: number) {
    setFiles((current) => current.filter((_, position) => position !== index));
    setError(null);
    setState("idle");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (files.length === 0 || !onUpload || !ready) return;

    setError(null);
    setState("uploading");
    try {
      await onUpload(files);
      setState("success");
    } catch (uploadError) {
      setState("error");
      setError(uploadError instanceof Error ? uploadError.message : "The upload could not be completed.");
    }
  }

  const isUploading = state === "uploading";
  const blockedReason = !onUpload
    ? "Upload is unavailable. Refresh the page to try again."
    : !ready
      ? unavailableReason ?? "Preparing your workspace…"
      : null;

  return (
    <form className="upload-card" onSubmit={handleSubmit}>
      <div
        className={`upload-zone${isDragging ? " is-dragging" : ""}${files.length > 0 ? " has-file" : ""}`}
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
        <div className="upload-rail-slot">
          {files.length > 0 ? (
            <aside className="upload-file-rail" aria-label="Selected files">
              <ul className="upload-file-list">
                {files.map((file, index) => (
                  <li key={fileKey(file)} className="upload-file-card" title={file.name}>
                    <svg
                      className="upload-file-shape"
                      viewBox="0 0 120 150"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                    >
                      <path className="upload-file-shape-page" d="M12 3h64l32 32v112H12z" />
                      <path className="upload-file-shape-fold" d="M76 3v32h32z" />
                      <path className="upload-file-shape-fold-line" d="M76 3v32h32" />
                    </svg>
                    <span className="upload-file-ext">{formatExtension(file)}</span>
                    <span className="upload-file-name">{file.name}</span>
                    <span className="upload-file-size">{formatSize(file.size)}</span>
                    <button
                      type="button"
                      className="upload-file-remove"
                      aria-label={`Remove ${file.name}`}
                      onClick={() => removeFile(index)}
                      disabled={isUploading}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            </aside>
          ) : null}
        </div>

        <div className="upload-zone-main">
          <input
            ref={inputRef}
            className="visually-hidden"
            type="file"
            aria-label="Dataset file"
            accept=".csv,.xlsx"
            multiple
            onChange={handleInputChange}
            disabled={isUploading}
          />
          <div className="upload-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" role="presentation">
              <path d="M12 16V4m0 0L7 9m5-5 5 5M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" />
            </svg>
          </div>
          <h3>
            {files.length > 0
              ? `${files.length} ${files.length === 1 ? "file" : "files"} ready to upload`
              : "Start with your customer data"}
          </h3>
          <p>Drag and drop your files here, or choose them from your computer.</p>
          <button
            type="button"
            className="button button-secondary"
            onClick={() => inputRef.current?.click()}
            disabled={isUploading}
          >
            Browse files
          </button>
          <small>CSV or XLSX · Up to 25 MB per file</small>
        </div>

        <div className="upload-rail-slot upload-rail-slot--spacer" aria-hidden="true" />
      </div>

      {error && <p className="upload-feedback upload-feedback-error" role="alert">{error}</p>}
      {blockedReason ? (
        <p className="upload-feedback" role="status">
          {blockedReason}
          {requiresSignIn ? (
            <>
              {" "}
              <Link to="/login">Sign in</Link> or <Link to="/register">create an account</Link>.
            </>
          ) : null}
        </p>
      ) : null}
      {state === "success" && <p className="upload-feedback upload-feedback-success" role="status">Upload started. Next, map your fields so we can validate the data.</p>}
      <button className="button button-primary upload-submit" type="submit" disabled={files.length === 0 || isUploading || Boolean(blockedReason)}>
        {isUploading ? "Uploading..." : "Upload And Next"}
      </button>
    </form>
  );
}
