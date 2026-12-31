import { useEffect, useRef, useState } from "react";
import {
  REVIEW_STEP_ID,
  stepLabel,
  WORKFLOW_STEPS
} from "@/modules/data-import/importPhases";
import type {
  WorkflowStepState,
  WorkflowSummary
} from "@/modules/data-import/types/import";

type ContinueBarProps = {
  activeStep: string;
  stepState: WorkflowStepState;
  busy: boolean;
  blockedReason: string | null;
  systemError?: string | null;
  statusNotice?: { message: string; tone: Tone } | null;
  canContinue: boolean;
  hasPrevious: boolean;
  continueLabel: string;
  playbackActive?: boolean;
  onSkipPlayback?: () => void;
  processingStepId?: string | null;
  completedStepIds?: string[] | null;
  actionStepId?: string | null;
  actionStepDetail?: string | null;
  restarting?: boolean;
  workflow?: WorkflowSummary | null;
  etlFailed?: boolean;
  etlError?: string | null;
  analysisError?: string | null;
  pageError?: string | null;
  onReload?: () => void;
  onSelectStep?: (stepId: string) => void;
  onPrevious: () => void;
  onContinue: () => void;
};

type Tone = "pending" | "complete" | "action" | "error";

type WorkflowIssue = {
  key: string;
  title: string;
  detail: string;
  targetStep: string | null;
  tone: "action" | "error";
  onActivate?: () => void;
};

function completionLabel(stepId: string): string {
  const message = COMPLETE_MESSAGES[stepId] ?? stepLabel(stepId);
  return message.split(" — ")[0];
}

const TONE_LABELS: Record<Tone, string> = {
  pending: "Pending",
  complete: "Complete",
  action: "Action required",
  error: "Error"
};

const COMPLETE_MESSAGES: Record<string, string> = {
  "data_ingestion.file_import_extraction":
    "Dataset imported — file(s) extracted and staged successfully.",
  "data_ingestion.data_profiling":
    "Dataset profiled — column types and structure detected.",
  "data_ingestion.schema_column_mapping":
    "Dataset mapped — columns assigned to canonical fields.",
  "data_ingestion.data_validation":
    "Dataset validated — no blocking issues found.",
  "data_engineering.data_quality_assessment":
    "Dataset assessed — quality scored across all dimensions.",
  "data_engineering.data_cleaning":
    "Dataset cleaned — inconsistencies resolved.",
  "data_engineering.data_normalization_deduplication":
    "Dataset normalized — records standardized and duplicates removed.",
  "data_engineering.canonical_data_integration":
    "Dataset integrated — canonical records saved to your workspace.",
  "data_intelligence.customer_segmentation":
    "Dataset segmented — customers grouped by behavior.",
  "data_intelligence.churn_prediction":
    "Dataset scored — churn risk predicted per customer.",
  "data_intelligence.explainable_ai":
    "Dataset explained — prediction factors ready to review.",
  "data_intelligence.ai_recommendations":
    "Dataset evaluated — personalized recommendations generated.",
  "data_intelligence.customer_intelligence_dashboard":
    "Dataset summarized — customer intelligence dashboard ready.",
  review_complete: "Dataset workflow complete — your workspace is up to date."
};

const RUNNING_DETAILS: Record<string, string> = {
  "data_ingestion.file_import_extraction": "importing and extracting your file",
  "data_ingestion.data_profiling": "profiling column types and structure",
  "data_ingestion.schema_column_mapping": "applying column mappings",
  "data_ingestion.data_validation": "validating your dataset",
  "data_engineering.data_quality_assessment": "assessing data quality",
  "data_engineering.data_cleaning": "cleaning and standardizing values",
  "data_engineering.data_normalization_deduplication":
    "normalizing records and resolving duplicates",
  "data_engineering.canonical_data_integration":
    "saving canonical records to your workspace",
  "data_intelligence.customer_segmentation": "generating customer segments",
  "data_intelligence.churn_prediction": "predicting churn risk",
  "data_intelligence.explainable_ai": "preparing prediction explanations",
  "data_intelligence.ai_recommendations": "generating recommendations",
  "data_intelligence.customer_intelligence_dashboard":
    "building the customer intelligence dashboard"
};

const PENDING_REASONS = new Set([
  "Workflow loading",
  "The combined workspace analysis is still running.",
  "Complete the previous required step before continuing.",
  "The next step is not ready yet."
]);

const ETL_STAGE_STEPS: Record<string, string> = {
  extracting: "data_ingestion.file_import_extraction",
  profiling: "data_ingestion.data_profiling",
  awaiting_mapping: "data_ingestion.schema_column_mapping",
  validating: "data_ingestion.data_validation",
  transforming: "data_engineering.data_cleaning",
  loading: "data_engineering.canonical_data_integration"
};

function resolution(
  activeStep: string,
  stepState: WorkflowStepState,
  blockedReason: string | null,
  systemError: string | null,
  processingStepId: string | null
): { tone: Tone; message: string | null } {
  const isProcessing =
    stepState === "running" ||
    (activeStep === processingStepId && stepState !== "failed");
  if (isProcessing) {
    const detail = RUNNING_DETAILS[activeStep] ?? "processing this step";
    return { tone: "pending", message: `${detail}…` };
  }

  if (stepState === "failed") {
    return {
      tone: "error",
      message: systemError
        ? `System error — ${systemError}`
        : "System error — this step could not be completed. Please try again."
    };
  }

  if (stepState === "blocked" || stepState === "needs_attention") {
    return {
      tone: "action",
      message: "Action required — review this step before continuing."
    };
  }

  if (stepState === "complete") {
    return {
      tone: "complete",
      message:
        COMPLETE_MESSAGES[activeStep] ??
        "Dataset processed — this step completed successfully."
    };
  }

  if (blockedReason) {
    if (PENDING_REASONS.has(blockedReason)) {
      return { tone: "pending", message: blockedReason };
    }
    return { tone: "action", message: blockedReason };
  }

  return { tone: "pending", message: null };
}

export function ContinueBar({
  activeStep,
  stepState,
  busy,
  blockedReason,
  systemError = null,
  statusNotice = null,
  canContinue,
  hasPrevious,
  continueLabel,
  playbackActive = false,
  onSkipPlayback,
  processingStepId = null,
  completedStepIds = null,
  actionStepId = null,
  actionStepDetail = null,
  restarting = false,
  workflow = null,
  etlFailed = false,
  etlError = null,
  analysisError = null,
  pageError = null,
  onReload,
  onSelectStep,
  onPrevious,
  onContinue
}: ContinueBarProps) {
  const [stepsOpen, setStepsOpen] = useState(false);
  const dockRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!stepsOpen) return;
    function onPointerDown(event: MouseEvent) {
      if (
        dockRef.current &&
        !dockRef.current.contains(event.target as Node)
      ) {
        setStepsOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setStepsOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [stepsOpen]);

  const resolved = resolution(
    activeStep,
    stepState,
    blockedReason,
    systemError,
    processingStepId
  );
  const override =
    statusNotice && resolved.tone !== "action" && resolved.tone !== "error"
      ? statusNotice
      : null;
  const tone = override?.tone ?? resolved.tone;
  const message = override?.message ?? resolved.message;

  const stepStates = restarting ? {} : workflow?.step_states ?? {};
  const effectiveActionStepId = restarting ? null : actionStepId;
  const completedIdSet =
    restarting || !completedStepIds ? null : new Set(completedStepIds);
  const completedSteps = WORKFLOW_STEPS.filter((step) =>
    completedIdSet
      ? completedIdSet.has(step.id)
      : stepStates[step.id] === "complete"
  );
  const attentionSteps = WORKFLOW_STEPS.filter((step) => {
    const state = stepStates[step.id];
    return state === "failed" || state === "needs_attention";
  });
  const reviewComplete = !restarting && workflow?.workflow_status === "COMPLETED";

  const toneCounts: Record<Tone, number> = {
    pending: 0,
    complete: completedSteps.length,
    action: 0,
    error: 0
  };
  for (const step of WORKFLOW_STEPS) {
    const isCompleted = completedIdSet
      ? completedIdSet.has(step.id)
      : stepStates[step.id] === "complete";
    if (isCompleted) continue;
    if (step.id === effectiveActionStepId) {
      toneCounts.action += 1;
      continue;
    }
    const state = stepStates[step.id];
    if (state === "failed") toneCounts.error += 1;
    else if (state === "needs_attention" || state === "blocked") {
      toneCounts.action += 1;
    }
  }
  if (!restarting) {
    if (etlFailed) toneCounts.error += 1;
    if (analysisError) toneCounts.error += 1;
    if (pageError) toneCounts.error += 1;
  }
  const hasStatusCounts =
    toneCounts.complete + toneCounts.action + toneCounts.error > 0;

  const issues: WorkflowIssue[] = [];
  if (actionStepId) {
    issues.push({
      key: `action:${actionStepId}`,
      title: "Action required",
      detail:
        actionStepDetail ??
        `${stepLabel(actionStepId)} requires your input before the workflow can continue.`,
      targetStep: actionStepId,
      tone: "action"
    });
  }
  if (pageError) {
    issues.push({
      key: "page",
      title: "Workflow error",
      detail: pageError,
      targetStep: null,
      tone: "error",
      onActivate: onReload
    });
  }
  if (etlFailed) {
    issues.push({
      key: "etl",
      title: "ETL failure",
      detail:
        etlError ??
        "Import processing failed. Review the stage status and retry.",
      targetStep:
        ETL_STAGE_STEPS[workflow?.etl_current_stage ?? ""] ??
        workflow?.current_step ??
        null,
      tone: "error"
    });
  }
  if (analysisError) {
    issues.push({
      key: "analysis",
      title: "Analysis failure",
      detail: analysisError,
      targetStep: "data_intelligence.customer_segmentation",
      tone: "error"
    });
  }
  for (const step of attentionSteps) {
    const state = stepStates[step.id];
    const failed = state === "failed";
    issues.push({
      key: `step:${step.id}`,
      title: failed ? "Step failed" : "Action required",
      detail: `${stepLabel(step.id)} is marked as "${state?.replaceAll("_", " ")}". Open it to review the stage status and retry.`,
      targetStep: step.id,
      tone: failed ? "error" : "action"
    });
  }

  const visibleIssues = restarting ? [] : issues;

  function selectStep(stepId: string) {
    setStepsOpen(false);
    onSelectStep?.(stepId);
  }

  function handleIssueClick(issue: WorkflowIssue) {
    setStepsOpen(false);
    if (issue.onActivate) {
      issue.onActivate();
    } else if (issue.targetStep) {
      onSelectStep?.(issue.targetStep);
    }
  }

  function handlePreviousClick() {
    onPrevious();
  }

  function handleContinueClick() {
    onContinue();
  }

  return (
    <footer className="continue-bar workflow-footer" aria-label="Workflow navigation">
      <div className="continue-bar-dock" ref={dockRef}>
        <button
          type="button"
          className="workflow-steps-toggle"
          aria-expanded={stepsOpen}
          aria-controls="workflow-steps-panel"
          aria-label="Show completed steps and errors"
          title="Completed steps and errors"
          onClick={() => setStepsOpen((open) => !open)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 6h11M9 12h11M9 18h11" />
            <path d="m3.5 6 1 1 2-2M3.5 12l1 1 2-2M3.5 18l1 1 2-2" />
          </svg>
          {hasStatusCounts ? (
            <span className="workflow-steps-toggle-count" aria-hidden="true">
              {toneCounts.error > 0 ? (
                <span className="workflow-steps-count workflow-steps-count--error">
                  {toneCounts.error}
                </span>
              ) : null}
              {toneCounts.action > 0 ? (
                <span className="workflow-steps-count workflow-steps-count--action">
                  {toneCounts.action}
                </span>
              ) : null}
              {toneCounts.complete > 0 ? (
                <span className="workflow-steps-count workflow-steps-count--complete">
                  {toneCounts.complete}
                </span>
              ) : null}
            </span>
          ) : null}
        </button>

        <div className="continue-bar-panel">
          <div className="continue-bar-status-wrap">
            {restarting ? null : (
              <span className={`continue-bar-status continue-bar-status--${tone}`}>
                {TONE_LABELS[tone]}
              </span>
            )}
          </div>
          <div className="continue-bar-copy">
            {restarting ? (
              <p className="continue-bar-hint continue-bar-hint--idle">
                Workflow loading...
              </p>
            ) : message ? (
              <p className={`continue-bar-hint continue-bar-hint--${tone}`}>
                {message}
              </p>
            ) : null}
          </div>
          <div className="continue-bar-actions">
            {playbackActive ? (
              <button
                type="button"
                className="button button--secondary"
                onClick={onSkipPlayback}
              >
                Skip playback
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="button button--secondary"
                  onClick={handlePreviousClick}
                  disabled={!hasPrevious || busy}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className={continueLabel === "Next"
                    ? "button button-primary continue-bar-action--next"
                    : "button button-primary"}
                  onClick={handleContinueClick}
                  disabled={!canContinue || busy}
                >
                  {busy ? "Working…" : continueLabel}
                </button>
              </>
            )}
          </div>
        </div>

        {stepsOpen ? (
          <div
            className="workflow-steps-popover"
            id="workflow-steps-panel"
            role="dialog"
            aria-label="Completed steps and errors"
          >
            <div className="workflow-steps-popover-header">
              <strong>Workflow progress</strong>
              <span>
                {completedSteps.length + (reviewComplete ? 1 : 0)} of{" "}
                {WORKFLOW_STEPS.length + 1} steps complete
              </span>
              <button
                type="button"
                className="workflow-steps-popover-close"
                aria-label="Close steps summary"
                onClick={() => setStepsOpen(false)}
              >
                ✕
              </button>
            </div>

            {visibleIssues.length === 0 && completedSteps.length === 0 && !reviewComplete ? (
              <p className="workflow-steps-empty">No steps completed yet.</p>
            ) : (
              <ol className="workflow-steps-list">
                {visibleIssues.map((issue) => (
                  <li key={issue.key}>
                    <button
                      type="button"
                      title={issue.detail}
                      onClick={() => handleIssueClick(issue)}
                    >
                      <span
                        className={`workflow-steps-alert workflow-steps-alert--${issue.tone}`}
                        aria-hidden="true"
                      >
                        !
                      </span>
                      <span>{issue.title}</span>
                    </button>
                  </li>
                ))}
                {completedSteps.map((step) => (
                  <li key={step.id}>
                    <button
                      type="button"
                      onClick={() => selectStep(step.id)}
                    >
                      <span className="workflow-steps-check" aria-hidden="true">
                        ✓
                      </span>
                      <span>{completionLabel(step.id)}</span>
                    </button>
                  </li>
                ))}
                {reviewComplete ? (
                  <li>
                    <button type="button" onClick={() => selectStep(REVIEW_STEP_ID)}>
                      <span className="workflow-steps-check" aria-hidden="true">
                        ✓
                      </span>
                      <span>{completionLabel(REVIEW_STEP_ID)}</span>
                    </button>
                  </li>
                ) : null}
              </ol>
            )}
          </div>
        ) : null}
      </div>
    </footer>
  );
}