import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { DatasetUpload } from "@/modules/data-import/components/DatasetUpload";
import {
  deleteImport,
  listImports,
  uploadDataset
} from "@/modules/data-import/services/import-service";
import type { ImportListItem } from "@/modules/data-import/types/import";
import { stepLabel } from "@/modules/data-import/importPhases";
import { LoadingMessage } from "@/shared/components/feedback/LoadingMessage";
import { DEMO_IMPORT_ID, DEMO_WORKSPACE_ID } from "@/modules/demo/demoData";
import { demoWorkflowServices } from "@/modules/demo/demoWorkflowBackend";

const WORKFLOW_PHASE_LABELS: Record<ImportListItem["workflow_phase"], string> = {
  data_ingestion: "Data Ingestion",
  data_engineering: "Data Engineering",
  data_intelligence: "Data Intelligence",
  complete: "Workflow complete"
};

function workflowPhaseLabel(item: ImportListItem): string {
  if (item.workflow_phase === "complete") return "Workflow complete";
  return `${WORKFLOW_PHASE_LABELS[item.workflow_phase]} · ${stepLabel(item.current_step)}`;
}

export function WorkspaceImportsPage({ workspaceId }: { workspaceId: string }) {
  const navigate = useNavigate();
  const [imports, setImports] = useState<ImportListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [importToDelete, setImportToDelete] = useState<ImportListItem | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadImports = useCallback(async () => {
    setLoading(true);
    setError(null);
    if (workspaceId === DEMO_WORKSPACE_ID) {
      try {
        setImports(await demoWorkflowServices.listImports(workspaceId));
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "Could not load workspace imports.");
      } finally {
        setLoading(false);
      }
      return;
    }
    try {
      setImports(await listImports(workspaceId));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load workspace imports.");
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    void loadImports();
  }, [loadImports]);

  async function startImport(files: File[]) {
    if (workspaceId === DEMO_WORKSPACE_ID) {
      navigate(
        `/dashboard/workspace/${encodeURIComponent(workspaceId)}/imports/${encodeURIComponent(DEMO_IMPORT_ID)}`,
        { state: { startWorkflowPlayback: true } }
      );
      return;
    }
    let lastImportId: string | null = null;
    for (const file of files) {
      const result = await uploadDataset(file, workspaceId);
      lastImportId = result.id;
    }
    if (lastImportId) {
      navigate(
        `/dashboard/workspace/${encodeURIComponent(workspaceId)}/imports/${encodeURIComponent(lastImportId)}`,
        { state: { startWorkflowPlayback: true } }
      );
    }
  }

  async function confirmDeleteImport() {
    if (!importToDelete || deleting) return;

    setDeleting(true);
    setError(null);
    try {
      if (workspaceId !== DEMO_WORKSPACE_ID) {
        await deleteImport(importToDelete.id, workspaceId);
      }
      setImports((currentImports) =>
        currentImports.filter((item) => item.id !== importToDelete.id)
      );
      setDeleteError(null);
      setImportToDelete(null);
    } catch (caught) {
      setDeleteError(caught instanceof Error ? caught.message : "Could not delete the imported file.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <section className="workspace-imports" aria-labelledby="workspace-imports-title">
        <header className="workspace-imports-header">
          <div>
            <p className="eyebrow">Workspace data</p>
            <h2 id="workspace-imports-title">Imports</h2>
            <p>Choose an import to continue, or add another file to this workspace.</p>
          </div>
        </header>

        <section className="workspace-imports-new" aria-labelledby="workspace-imports-new-title">
          <h3 id="workspace-imports-new-title">Import another file</h3>
          <DatasetUpload onUpload={startImport} />
        </section>

        <section className="workspace-imports-list" aria-labelledby="workspace-imports-list-title">
          <div className="workspace-imports-list-heading">
            <h3 id="workspace-imports-list-title">Imported files</h3>
            <button
              type="button"
              className="button button--secondary"
              onClick={() => void loadImports()}
              disabled={loading}
            >
              Refresh
            </button>
          </div>
          {error ? <p className="workspace-imports-error" role="alert">{error}</p> : null}
          {loading ? <LoadingMessage label="Loading imports" /> : null}
          {!loading && !error && imports.length === 0 ? (
            <p className="workspace-imports-empty">No files imported yet. Upload a file above to begin.</p>
          ) : null}
          {!loading && imports.length > 0 ? (
            <ul className="workspace-imports-items">
              {imports.map((item) => (
                <li key={item.id} className="workspace-import-card">
                  <div className="workspace-import-file-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24">
                      <path d="M6 3h8l4 4v14H6z" />
                      <path d="M14 3v5h5M9 13h6M9 17h6" />
                    </svg>
                  </div>
                  <div className="workspace-import-details">
                    <strong title={item.name}>{item.name}</strong>
                    <span>{new Date(item.created_at).toLocaleString()}</span>
                  </div>
                  <span className="workspace-import-status">{item.status.replaceAll("_", " ")}</span>
                  <span className="workspace-import-phase">{workflowPhaseLabel(item)}</span>
                  <button
                    type="button"
                    className="button button--secondary"
                    onClick={() =>
                      navigate(
                        `/dashboard/workspace/${encodeURIComponent(workspaceId)}/imports/${encodeURIComponent(item.id)}`,
                        workspaceId === DEMO_WORKSPACE_ID
                          ? { state: { startWorkflowPlayback: true } }
                          : undefined
                      )
                    }
                  >
                    Continue
                  </button>
                  <button
                    type="button"
                    className="button button--danger"
                    onClick={() => {
                      setError(null);
                      setDeleteError(null);
                      setImportToDelete(item);
                    }}
                    disabled={deleting}
                    aria-label={`Delete ${item.name}`}
                  >
                    Delete
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      </section>

      {importToDelete ? (
        <div className="workspace-import-confirm-backdrop">
          <section
            className="workspace-import-confirm"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="workspace-import-confirm-title"
            aria-describedby="workspace-import-confirm-description"
          >
            <h2 id="workspace-import-confirm-title">Are you sure?</h2>
            <p id="workspace-import-confirm-description">
              This will permanently delete <strong>{importToDelete.name}</strong> and its saved workflow.
              This action cannot be undone.
            </p>
            {deleteError ? <p className="workspace-imports-error" role="alert">{deleteError}</p> : null}
            <div className="workspace-import-confirm-actions">
              <button
                type="button"
                className="button button--secondary"
                onClick={() => {
                  setDeleteError(null);
                  setImportToDelete(null);
                }}
                disabled={deleting}
                autoFocus
              >
                Cancel
              </button>
              <button
                type="button"
                className="button button--danger"
                onClick={() => void confirmDeleteImport()}
                disabled={deleting}
              >
                {deleting ? "Deleting…" : "Delete permanently"}
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}
