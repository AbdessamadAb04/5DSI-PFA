import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { environment } from "@/app/config/environment";
import { ApiError } from "@/shared/services/api-client";
import { DataPreparationPanel } from "@/modules/data-import/components/DataPreparationPanel";
import { ImportStepper } from "@/modules/data-import/components/ImportStepper";
import { MappingPanel } from "@/modules/data-import/components/MappingPanel";
import { QualityPanel } from "@/modules/data-import/components/QualityPanel";
import { ValidationPanel } from "@/modules/data-import/components/ValidationPanel";
import {
  buildMappingPayload,
  buildTabs,
  indexColumns,
  initialMappingDraft,
  validateMappingDraft,
  type MappingDraft,
  type MappingTab
} from "@/modules/data-import/mapping";
import {
  computeProfile,
  computeQuality,
  confirmMapping,
  getExecution,
  getImport,
  getMapping,
  getProfile,
  getQuality,
  persistImport,
  runImport,
  validateImport
} from "@/modules/data-import/services/import-service";
import type {
  ExecutionResult,
  ImportResponse,
  PersistResult,
  ProfileResult,
  QualityResult,
  ValidationIssue,
  ValidationResult
} from "@/modules/data-import/types/import";

const TRANSIENT_STATES = new Set([
  "PENDING",
  "EXTRACTING",
  "PROFILING",
  "VALIDATING",
  "TRANSFORMING",
  "LOADING"
]);

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) {
      return "Your session is not authorized. Sign in and try again.";
    }
    return error.message;
  }
  if (error instanceof Error) return error.message;
  return "Something went wrong while loading the import.";
}

function extractValidationIssues(error: unknown): ValidationResult | null {
  if (!(error instanceof ApiError) || !Array.isArray(error.detail)) return null;
  const issues: ValidationIssue[] = error.detail
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
    .map((item) => ({
      field: String(item.field ?? "mapping"),
      severity: String(item.severity ?? "error"),
      count: Number(item.count ?? 1),
      description: String(item.description ?? "Validation error"),
      suggested_correction: String(item.suggested_correction ?? "")
    }));
  return issues.length > 0 ? { valid: false, issues } : null;
}

function restoreValidation(execution: ExecutionResult | null): ValidationResult | null {
  if (!execution) return null;
  const candidate = execution.reports.validation;
  const currentFingerprint = execution.artifacts.mapping_fingerprint;
  const currentAttempt = execution.reports.attempt;
  if (
    !candidate ||
    typeof candidate !== "object" ||
    Array.isArray(candidate) ||
    typeof currentFingerprint !== "string" ||
    typeof currentAttempt !== "number"
  ) {
    return null;
  }

  const report = candidate as Record<string, unknown>;
  if (
    typeof report.valid !== "boolean" ||
    report.mapping_fingerprint !== currentFingerprint ||
    report.attempt !== currentAttempt ||
    !Array.isArray(report.issues)
  ) {
    return null;
  }

  const issues = report.issues.filter(
    (issue): issue is ValidationIssue =>
      Boolean(issue) &&
      typeof issue === "object" &&
      "field" in issue &&
      typeof issue.field === "string" &&
      "severity" in issue &&
      typeof issue.severity === "string" &&
      "count" in issue &&
      typeof issue.count === "number" &&
      "description" in issue &&
      typeof issue.description === "string" &&
      "suggested_correction" in issue &&
      typeof issue.suggested_correction === "string"
  );
  if (issues.length !== report.issues.length) return null;

  return { valid: report.valid, issues };
}

function countLabel(key: string): string {
  return key.replaceAll("_", " ");
}

export function ImportWorkspace() {
  const { importId } = useParams<{ importId: string }>();
  const workspaceId = environment.workspaceId;

  const [batch, setBatch] = useState<ImportResponse | null>(null);
  const [profile, setProfile] = useState<ProfileResult | null>(null);
  const [tabs, setTabs] = useState<MappingTab[]>([]);
  const [activeTab, setActiveTab] = useState("");
  const [draft, setDraft] = useState<MappingDraft>({});
  const [mappingConfirmed, setMappingConfirmed] = useState(false);
  const [validation, setValidation] = useState<ValidationResult | null>(null);
  const [quality, setQuality] = useState<QualityResult | null>(null);
  const [execution, setExecution] = useState<ExecutionResult | null>(null);
  const [persistResult, setPersistResult] = useState<PersistResult | null>(null);
  const [attemptedValidation, setAttemptedValidation] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const columnsByName = useMemo(
    () => (profile ? indexColumns(profile) : {}),
    [profile]
  );
  const clientErrors = useMemo(() => validateMappingDraft(draft), [draft]);

  const loadWorkspace = useCallback(async () => {
    if (!importId) {
      setError("Import id is missing from the URL.");
      setLoading(false);
      return;
    }
    if (!workspaceId) {
      setError("Set VITE_WORKSPACE_ID to load the import workspace.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    setNotice(null);
    setBusy("profile");

    try {
      const [batchResult, profileResult] = await Promise.all([
        getImport(importId, workspaceId).catch(() => null),
        getProfile(importId, workspaceId)
      ]);
      if (batchResult) setBatch(batchResult);

      let nextProfile: ProfileResult = profileResult;
      if (profileResult.not_available) {
        const computed = await computeProfile(importId, workspaceId);
        nextProfile = { ...computed, not_available: false };
      }

      const [snapshot, qualityResult, executionResult] = await Promise.all([
        getMapping(importId, workspaceId),
        getQuality(importId, workspaceId).catch(() => null),
        getExecution(importId, workspaceId).catch(() => null)
      ]);

      const nextTabs = buildTabs(nextProfile);
      const savedMapping = snapshot.mapping ?? {};
      const savedSheets = snapshot.sheet_mappings;

      setProfile(nextProfile);
      setTabs(nextTabs);
      setActiveTab(nextTabs[0]?.key ?? "");
      setDraft(initialMappingDraft(nextProfile, nextTabs, savedMapping, savedSheets));
      setMappingConfirmed(Object.keys(savedMapping).length > 0);
      setQuality(qualityResult);
      setExecution(executionResult);
      const restored = restoreValidation(executionResult);
      setValidation(restored);
      setAttemptedValidation(Boolean(restored));
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLoading(false);
      setBusy(null);
    }
  }, [importId, workspaceId]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const executionState = execution?.state;
  useEffect(() => {
    if (!importId || !workspaceId || !executionState || !TRANSIENT_STATES.has(executionState)) {
      return;
    }
    const handle = window.setInterval(() => {
      void getExecution(importId, workspaceId)
        .then((next) => {
          setExecution(next);
          if (!TRANSIENT_STATES.has(next.state)) {
            window.clearInterval(handle);
          }
        })
        .catch(() => undefined);
    }, 2500);
    return () => window.clearInterval(handle);
  }, [importId, workspaceId, executionState]);

  function handleMappingChange(sheet: string, column: string, target: string) {
    setDraft((current) => ({
      ...current,
      [sheet]: { ...(current[sheet] ?? {}), [column]: target }
    }));
    setMappingConfirmed(false);
    setValidation(null);
    setQuality(null);
    setPersistResult(null);
    setAttemptedValidation(false);
    setNotice("Mapping changed. Save and validate to continue.");
  }

  async function handleValidate() {
    if (!importId || !workspaceId || !profile) return;
    setAttemptedValidation(true);
    setError(null);
    setNotice(null);

    const errors = validateMappingDraft(draft);
    if (errors.length > 0) {
      setError("Resolve the mapping issues before validating.");
      return;
    }

    setBusy("validate");
    try {
      const payload = buildMappingPayload(draft, tabs);
      await confirmMapping(importId, workspaceId, payload);
      setMappingConfirmed(true);

      let validationResult: ValidationResult;
      try {
        validationResult = await validateImport(importId, workspaceId);
      } catch (caught) {
        const issues = extractValidationIssues(caught);
        const nextExecution = await getExecution(importId, workspaceId).catch(() => null);
        if (nextExecution) setExecution(nextExecution);
        if (issues) {
          setValidation(issues);
          setError("Validation found issues. Review the table below.");
          return;
        }
        throw caught;
      }

      setValidation(validationResult);
      setNotice("Mapping saved and validation passed.");
      const [qualityResult, nextExecution] = await Promise.all([
        computeQuality(importId, workspaceId).catch(() => null),
        getExecution(importId, workspaceId).catch(() => null)
      ]);
      if (qualityResult) setQuality(qualityResult);
      if (nextExecution) setExecution(nextExecution);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(null);
    }
  }

  async function handleComputeQuality() {
    if (!importId || !workspaceId) return;
    setBusy("quality");
    setError(null);
    try {
      const result = await computeQuality(importId, workspaceId);
      setQuality(result);
      setNotice("Data quality refreshed.");
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(null);
    }
  }

  async function handlePersist() {
    if (!importId || !workspaceId || !validation?.valid) return;
    setBusy("persist");
    setError(null);
    setNotice(null);
    try {
      const result = await persistImport(importId, workspaceId);
      setPersistResult(result);
      setNotice("Dataset saved to your workspace.");
      const nextExecution = await getExecution(importId, workspaceId).catch(() => null);
      if (nextExecution) setExecution(nextExecution);
      const nextBatch = await getImport(importId, workspaceId).catch(() => null);
      if (nextBatch) setBatch(nextBatch);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(null);
    }
  }

  async function handleRun() {
    if (!importId || !workspaceId) return;
    setBusy("run");
    setError(null);
    setNotice(null);
    try {
      const result = await runImport(importId, workspaceId);
      setExecution(result);
      setNotice("Import run started.");
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(null);
    }
  }

  const currentStep = useMemo(() => {
    if (persistResult || execution?.import_status === "COMPLETED" || execution?.state === "COMPLETED") {
      return 6;
    }
    if (!profile || profile.not_available) return 1;
    if (validation?.valid) {
      return quality && !quality.not_available ? 5 : 4;
    }
    if (validation && !validation.valid) return 3;
    if (mappingConfirmed) return 3;
    return 2;
  }, [execution?.import_status, execution?.state, mappingConfirmed, persistResult, profile, quality, validation]);

  const hasProfile = Boolean(profile && !profile.not_available);
  const canPersist = validation?.valid === true && !busy;

  return (
    <div className="import-workspace">
      <header className="import-workspace-header">
        <div>
          <p className="eyebrow">Data import</p>
          <h1>{batch?.name ?? "Import workspace"}</h1>
          <p>Review, map, validate and save a CSV or XLSX file to your workspace.</p>
        </div>
        {execution ? (
          <div className="execution-badge" aria-live="polite">
            <span>{execution.import_status}</span>
            <strong>{execution.state}</strong>
            {execution.current_stage ? <small>{execution.current_stage}</small> : null}
          </div>
        ) : null}
      </header>

      {error ? (
        <div className="import-alert import-alert--error" role="alert">
          <strong>Import error</strong>
          <p>{error}</p>
          <button type="button" className="button button--secondary" onClick={() => void loadWorkspace()}>
            Retry
          </button>
        </div>
      ) : null}

      {notice ? (
        <div className="import-alert import-alert--success" role="status">
          {notice}
        </div>
      ) : null}

      {loading ? (
        <p className="import-empty" role="status">
          Loading import profile…
        </p>
      ) : null}

      {!loading && hasProfile ? (
        <>
          <ImportStepper currentStep={currentStep} />

          <MappingPanel
            profile={profile as ProfileResult}
            tabs={tabs}
            activeTab={activeTab}
            mapping={draft}
            columnsByName={columnsByName}
            disabled={busy !== null}
            onTabChange={setActiveTab}
            onChange={handleMappingChange}
          />

          <ValidationPanel
            validation={validation}
            clientErrors={attemptedValidation ? clientErrors : []}
            busy={busy === "validate"}
            disabled={busy !== null}
            onValidate={() => void handleValidate()}
          />

          <QualityPanel
            quality={quality}
            busy={busy === "quality"}
            disabled={busy !== null || !validation?.valid}
            onCompute={() => void handleComputeQuality()}
          />

          <section className="import-panel" aria-labelledby="persist-heading">
            <header className="import-panel-header">
              <div>
                <h2 id="persist-heading">Save to workspace</h2>
                <p>Save validated records to your workspace data model.</p>
              </div>
              <div className="import-actions">
                <button
                  type="button"
                  className="button button--secondary"
                  onClick={() => void handleRun()}
                  disabled={busy !== null || !mappingConfirmed}
                >
                  {busy === "run" ? "Running…" : "Run import"}
                </button>
                <button
                  type="button"
                  className="button button--primary"
                  onClick={() => void handlePersist()}
                  disabled={!canPersist}
                >
                  {busy === "persist" ? "Saving…" : "Save to workspace"}
                </button>
              </div>
            </header>

            {!validation?.valid ? (
              <p className="import-empty">Validation must pass before you can save.</p>
            ) : null}

            {persistResult ? (
              <div className="persist-summary" role="status">
                <p>
                  Status: <strong>{persistResult.status}</strong>
                </p>
                <dl>
                  {Object.entries(persistResult.persisted).map(([key, value]) => (
                    <div key={key}>
                      <dt>{countLabel(key)}</dt>
                      <dd>{value.toLocaleString()}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ) : null}
          </section>

          <DataPreparationPanel execution={execution} />

          <section className="import-panel" aria-labelledby="execution-heading">
            <header className="import-panel-header">
              <div>
                <h2 id="execution-heading">Run details</h2>
                <p>See each stage of the run and any issue that needs attention.</p>
              </div>
            </header>

            {!execution ? (
              <p className="import-empty">No execution found for this import.</p>
            ) : (
              <>
                <dl className="execution-meta">
                  <div>
                    <dt>State</dt>
                    <dd>{execution.state}</dd>
                  </div>
                  <div>
                    <dt>Stage</dt>
                    <dd>{execution.current_stage ?? "—"}</dd>
                  </div>
                  <div>
                    <dt>Started</dt>
                    <dd>{execution.started_at ?? "—"}</dd>
                  </div>
                  <div>
                    <dt>Finished</dt>
                    <dd>{execution.finished_at ?? "—"}</dd>
                  </div>
                </dl>
                {execution.error ? (
                  <div className="import-alert import-alert--error" role="alert">
                    {execution.error}
                  </div>
                ) : null}
                <ul className="execution-stages">
                  {Object.entries(execution.stages ?? {}).map(([name, stage]) => (
                    <li key={name}>
                      <strong>{countLabel(name)}</strong>
                      <span>{stage.status ?? (stage.finished_at ? "completed" : "pending")}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
