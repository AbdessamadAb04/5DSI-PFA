import {
  Fragment,
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactElement,
  type ReactNode
} from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { environment } from "@/app/config/environment";
import { ApiError } from "@/shared/services/api-client";
import { useSession } from "@/shared/session/SessionContext";
import { ContinueBar } from "@/modules/data-import/components/ContinueBar";
import { DataPreparationPanel } from "@/modules/data-import/components/DataPreparationPanel";
import { MappingPanel } from "@/modules/data-import/components/MappingPanel";
import { QualityPanel } from "@/modules/data-import/components/QualityPanel";
import { ValidationPanel } from "@/modules/data-import/components/ValidationPanel";
import { WorkflowIntelligencePanel } from "@/modules/data-import/components/WorkflowIntelligencePanel";
import { WorkflowProgress } from "@/modules/data-import/components/WorkflowProgress";
import { WorkflowSection, WorkflowStepBody } from "@/modules/data-import/components/WorkflowStepBody";
import { useWorkflowPlayback, WORKFLOW_PLAYBACK_STORAGE_PREFIX } from "@/modules/data-import/playback/useWorkflowPlayback";
import { advanceMockWorkflow } from "@/modules/data-import/mocks/mockBackend";
import {
  FIRST_STEP_HOLD_MS,
  MAX_ANIMATED_PLAYBACK_DURATION_MS,
  SECTION_REVEAL_MS,
  TABLE_ROW_REVEAL_MS,
  type PlaybackPlanOptions
} from "@/modules/data-import/playback/playback";
import { withMinimumDuration } from "@/modules/data-import/playback/withMinimumDuration";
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
  completeWorkflow,
  computeProfile,
  computeQuality,
  confirmMapping,
  getExecution,
  getImport,
  getMapping,
  getProfile,
  getQuality,
  getWorkflow,
  persistImport,
  restartImport,
  runImport,
  validateImport
} from "@/modules/data-import/services/import-service";
import {
  getAnalysisRun,
  getAnalysisHistory,
  getAnalyticsDashboard,
  getChurnPredictions,
  getRecommendations,
  getSegments,
  runAnalysis
} from "@/modules/data-import/services/intelligence-service";
import {
  nextStep,
  phaseForStep,
  previousStep,
  REVIEW_STEP_ID,
  stepLabel,
  WORKFLOW_PHASES
} from "@/modules/data-import/importPhases";
import type {
  ExecutionResult,
  ImportResponse,
  PersistResult,
  ProfileResult,
  QualityResult,
  ValidationIssue,
  ValidationResult,
  WorkflowSummary
} from "@/modules/data-import/types/import";
import type {
  AnalysisRunDetail,
  AnalysisRunHistoryItem,
  AnalyticsDashboard,
  ChurnPrediction,
  Recommendation,
  SegmentResult
} from "@/modules/data-import/types/intelligence";

const TRANSIENT_STATES = new Set([
  "PENDING",
  "EXTRACTING",
  "PROFILING",
  "VALIDATING",
  "TRANSFORMING",
  "LOADING"
]);

const LOADING_MIN_DURATION_MS = 2000;

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return "Your session is not authorized. Sign in and try again.";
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

function restorePersistResult(execution: ExecutionResult | null): PersistResult | null {
  const report = execution?.reports.load;
  if (!report || typeof report !== "object" || Array.isArray(report)) return null;
  const persisted = Object.fromEntries(
    Object.entries(report as Record<string, unknown>).filter(
      ([key, value]) => key !== "attempt" && key !== "mapping_fingerprint" && typeof value === "number"
    )
  ) as Record<string, number>;
  return Object.keys(persisted).length > 0 && execution
    ? { import_id: execution.import_id, status: "COMPLETED", persisted }
    : null;
}

function fileSizeLabel(size: number | null | undefined): string {
  if (typeof size !== "number") return "Size unavailable";
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function formatLabel(key: string): string {
  return key.replaceAll("_", " ");
}

function phaseTitle(step: string): string {
  const phase = phaseForStep(step);
  return WORKFLOW_PHASES.find((item) => item.id === phase)?.label ?? "Import workflow";
}

function reportCounts(report: Record<string, unknown> | null | undefined): Record<string, number> {
  if (!report) return {};
  return Object.fromEntries(
    Object.entries(report).filter(
      ([key, value]) => key !== "attempt" && key !== "mapping_fingerprint" && typeof value === "number"
    )
  ) as Record<string, number>;
}

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

const FIRST_REVEAL_STEP_ID = "data_ingestion.file_import_extraction";
const PROFILING_REVEAL_STEP_ID = "data_ingestion.data_profiling";
const FIRST_REVEAL_SECTION_COUNT = 5;
const FIRST_REVEAL_TEXT_TAIL_MS = 500;

type RevealCounter = { value: number };

function typedWords(text: string, counter: RevealCounter): ReactNode {
  return (
    <>
      {text.split(/(\s+)/).map((token, index) => {
        if (!token) return null;
        if (/^\s+$/.test(token)) return token;
        const wordIndex = counter.value;
        counter.value += 1;
        return (
          <span
            key={index}
            className="workflow-typed-word"
            style={{ "--word-index": wordIndex } as CSSProperties}
          >
            {token}
          </span>
        );
      })}
    </>
  );
}

function typeRevealText(
  node: ReactNode,
  counter: RevealCounter
): ReactNode {
  if (typeof node === "string") {
    return node.trim().length > 0 ? typedWords(node, counter) : node;
  }
  if (typeof node === "number") {
    return typedWords(String(node), counter);
  }
  if (Array.isArray(node)) {
    return node.map((child, index) => (
      <Fragment key={index}>{typeRevealText(child, counter)}</Fragment>
    ));
  }
  if (isValidElement(node)) {
    const props = node.props as {
      children?: ReactNode;
      description?: ReactNode;
    };
    const isSection = node.type === WorkflowSection;
    const sectionCounter: RevealCounter = isSection ? { value: 0 } : counter;
    const nextProps: Record<string, unknown> = {};
    if (isSection && props.description !== undefined) {
      nextProps.description = typeRevealText(props.description, sectionCounter);
    }
    if (props.children === undefined && Object.keys(nextProps).length === 0) {
      return node;
    }
    return cloneElement(
      node as ReactElement<Record<string, unknown>>,
      nextProps,
      props.children === undefined
        ? undefined
        : typeRevealText(props.children, sectionCounter)
    );
  }
  return node;
}

function fileNameOf(name: string | null | undefined): string {
  return name?.trim() ? name : "Unavailable";
}

function fileFormatOf(name: string | null | undefined, mime: string | null | undefined): string {
  const extension = name?.includes(".") ? name.slice(name.lastIndexOf(".")).toLowerCase() : "";
  if (extension === ".csv" || mime?.includes("csv")) return "CSV";
  if (extension === ".xlsx" || extension === ".xls" || mime?.includes("spreadsheet") || mime?.includes("excel")) {
    return "XLSX";
  }
  return mime ?? "Detected from file extension";
}

function isSupportedFormat(name: string | null | undefined, mime: string | null | undefined): boolean | null {
  if (!name && !mime) return null;
  const format = fileFormatOf(name, mime);
  return format === "CSV" || format === "XLSX";
}

function artifactString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function artifactStrings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string" && item.length > 0)
    : [];
}

function stageStatus(
  stage: { finished_at?: string; state?: string; status?: string } | undefined,
  executionState: string | undefined
): "Complete" | "Running" | "Failed" | "Waiting" {
  if (stage?.finished_at) return "Complete";
  if (stage?.state === "FAILED" || stage?.status === "FAILED" || executionState === "FAILED") {
    return "Failed";
  }
  if (stage || executionState === "EXTRACTING") return "Running";
  return "Waiting";
}

export function ImportWorkspace() {
  const { workspaceId: routeWorkspaceId, importId } =
    useParams<{ workspaceId: string; importId: string }>();
  const { status, token, selectWorkspace } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const workspaceId = routeWorkspaceId ?? "";
  const hasAuthenticatedWorkspace = status === "ready" && Boolean(token && routeWorkspaceId);
  const startWorkflowPlaybackFromState =
    Boolean(location.state) &&
    typeof location.state === "object" &&
    "startWorkflowPlayback" in location.state &&
    (location.state as { startWorkflowPlayback?: unknown }).startWorkflowPlayback === true;
  const startMockPlayback =
    environment.useMockData &&
    new URLSearchParams(location.search).get("playback") === "1";
  const startWorkflowPlayback = startWorkflowPlaybackFromState || startMockPlayback;
  const [playbackEntryImportId, setPlaybackEntryImportId] = useState<string | null>(() => {
    if (!startWorkflowPlayback || !importId) return null;
    if (startMockPlayback) {
      sessionStorage.removeItem(`${WORKFLOW_PLAYBACK_STORAGE_PREFIX}${importId}`);
    }
    return importId;
  });

  const [batch, setBatch] = useState<ImportResponse | null>(null);
  const [profile, setProfile] = useState<ProfileResult | null>(null);
  const [tabs, setTabs] = useState<MappingTab[]>([]);
  const [activeTab, setActiveTab] = useState("");
  const [draft, setDraft] = useState<MappingDraft>({});
  const [mappingConfirmed, setMappingConfirmed] = useState(false);
  const [validation, setValidation] = useState<ValidationResult | null>(null);
  const [quality, setQuality] = useState<QualityResult | null>(null);
  const [qualityReady, setQualityReady] = useState(false);
  const [execution, setExecution] = useState<ExecutionResult | null>(null);
  const [persistResult, setPersistResult] = useState<PersistResult | null>(null);
  const [workflow, setWorkflow] = useState<WorkflowSummary | null>(null);
  const [activeStep, setActiveStep] = useState<string>("data_ingestion.file_import_extraction");
  const [attemptedValidation, setAttemptedValidation] = useState(false);
  const [analysisRun, setAnalysisRun] = useState<AnalysisRunDetail | null>(null);
  const [analysisHistory, setAnalysisHistory] = useState<AnalysisRunHistoryItem[]>([]);
  const [segments, setSegments] = useState<SegmentResult[]>([]);
  const [predictions, setPredictions] = useState<ChurnPrediction[]>([]);
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [dashboard, setDashboard] = useState<AnalyticsDashboard | null>(null);
  const [referenceDate, setReferenceDate] = useState("");
  const [inactivityDays, setInactivityDays] = useState("90");
  const [segmentCount, setSegmentCount] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    message: string;
    tone: "pending" | "complete" | "action";
  } | null>(null);
  const [confirmRestart, setConfirmRestart] = useState(false);

  const playbackOptions = useMemo<PlaybackPlanOptions>(() => {
    const columnCount = profile?.columns.length ?? 0;
    return {
      durationOverrides: {
        [FIRST_REVEAL_STEP_ID]:
          FIRST_STEP_HOLD_MS +
          FIRST_REVEAL_SECTION_COUNT * SECTION_REVEAL_MS +
          FIRST_REVEAL_TEXT_TAIL_MS,
        [PROFILING_REVEAL_STEP_ID]: Math.max(
          1800,
          columnCount * TABLE_ROW_REVEAL_MS + SECTION_REVEAL_MS
        )
      },
      maxDurationMs: MAX_ANIMATED_PLAYBACK_DURATION_MS
    };
  }, [profile]);

  const playback = useWorkflowPlayback(
    workflow,
    importId ?? null,
    Boolean(importId && playbackEntryImportId === importId),
    playbackOptions
  );
  const selectionDuringPlayback = useRef(false);
  const previousPlaybackPhase = useRef(playback.phase);
  const displayStepId = playback.currentStepId ?? activeStep;
  const isFirstReveal =
    playback.isPlaying && displayStepId === FIRST_REVEAL_STEP_ID;
  const isProfilingReveal =
    playback.isPlaying && displayStepId === PROFILING_REVEAL_STEP_ID;

  const columnsByName = useMemo(
    () => (profile ? indexColumns(profile) : {}),
    [profile]
  );
  const clientErrors = useMemo(() => validateMappingDraft(draft), [draft]);
  const hasProfile = Boolean(profile && !profile.not_available);
  const displayStepState = workflow?.step_states[displayStepId] ?? "upcoming";
  const currentProcessingStep = workflow?.current_step ?? null;
  const currentProcessingState = currentProcessingStep
    ? workflow?.step_states[currentProcessingStep]
    : undefined;
  const processingStepId = playback.isPlaying
    ? playback.currentStepId ?? null
    : currentProcessingState === "current" || currentProcessingState === "running"
      ? currentProcessingStep
      : null;
  const isDisplayedIngestionStep = displayStepId.startsWith("data_ingestion.");
  const engineeringComplete =
    workflow?.phase_states.data_engineering === "complete";
  const analysisComplete =
    workflow?.analysis_status === "COMPLETED" && Boolean(workflow.analysis_run_id);

  const loadWorkspace = useCallback(async () => {
    if (!importId) {
      setError("Import id is missing from the URL.");
      setLoading(false);
      return;
    }
    if (!hasAuthenticatedWorkspace || !workspaceId) {
      setError("Sign in with an account that has an available workspace to continue.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    setAnalysisError(null);
    setNotice(null);
    setBusy("profile");
    const loadStartedAt = Date.now();
    try {
      const batchResult = await getImport(importId, workspaceId);
      setBatch(batchResult);
      selectWorkspace(workspaceId);

      const profileSnapshot = await getProfile(importId, workspaceId);
      const nextProfile = profileSnapshot.not_available
        ? { ...(await computeProfile(importId, workspaceId)), not_available: false }
        : profileSnapshot;

      const [mappingSnapshot, qualityResult, executionResult, workflowResult] =
        await Promise.all([
          getMapping(importId, workspaceId),
          getQuality(importId, workspaceId).catch(() => null),
          getExecution(importId, workspaceId).catch(() => null),
          getWorkflow(importId, workspaceId)
        ]);
      const nextTabs = buildTabs(nextProfile);
      const savedMapping = mappingSnapshot.mapping ?? {};

      setProfile(nextProfile);
      setTabs(nextTabs);
      setActiveTab(nextTabs[0]?.key ?? "");
      setDraft(
        initialMappingDraft(
          nextProfile,
          nextTabs,
          savedMapping,
          mappingSnapshot.sheet_mappings
        )
      );
      setMappingConfirmed(Object.keys(savedMapping).length > 0);
      setQuality(qualityResult);
      setQualityReady(Boolean(qualityResult && !qualityResult.not_available));
      setExecution(executionResult);
      setPersistResult(restorePersistResult(executionResult));
      setValidation(restoreValidation(executionResult));
      setAttemptedValidation(Boolean(restoreValidation(executionResult)));
      setWorkflow(workflowResult);
      setActiveStep(workflowResult.current_step);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      const remaining = LOADING_MIN_DURATION_MS - (Date.now() - loadStartedAt);
      if (remaining > 0 && import.meta.env.MODE !== "test") {
        await new Promise<void>((resolve) => window.setTimeout(resolve, remaining));
      }
      setLoading(false);
      setBusy(null);
    }
  }, [importId, workspaceId, hasAuthenticatedWorkspace, selectWorkspace]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    if (startWorkflowPlayback && importId) {
      setPlaybackEntryImportId(importId);
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [importId, location.pathname, navigate, startWorkflowPlayback]);

  useEffect(() => {
    if (
      previousPlaybackPhase.current === "playing" &&
      playback.phase === "done"
    ) {
      if (!selectionDuringPlayback.current && workflow?.current_step) {
        setActiveStep(workflow.current_step);
      }
      selectionDuringPlayback.current = false;
    }
    previousPlaybackPhase.current = playback.phase;
  }, [playback.phase, workflow?.current_step]);

  function selectWorkflowStep(stepId: string) {
    if (playback.isPlaying) {
      selectionDuringPlayback.current = true;
      playback.skip();
    }
    setNotice(null);
    setActiveStep(stepId);
  }

  const refreshProgress = useCallback(async (moveToCurrentStep = true) => {
    if (!importId || !workspaceId) return null;
    const [nextExecution, nextBatch, nextWorkflow] = await Promise.all([
      getExecution(importId, workspaceId),
      getImport(importId, workspaceId),
      getWorkflow(importId, workspaceId)
    ]);
    setExecution(nextExecution);
    setBatch(nextBatch);
    setPersistResult(restorePersistResult(nextExecution));
    setWorkflow(nextWorkflow);
    if (moveToCurrentStep) setActiveStep(nextWorkflow.current_step);
    return nextWorkflow;
  }, [importId, workspaceId]);

  const executionState = execution?.state;
  const currentExecutionStage = execution?.current_stage
    ? execution.stages[execution.current_stage]
    : null;
  const executionIsActive = Boolean(
    executionState &&
    executionState !== "PENDING" &&
    TRANSIENT_STATES.has(executionState) &&
    !currentExecutionStage?.finished_at
  );

  useEffect(() => {
    if (!executionIsActive || !importId || !workspaceId) return;
    const handle = window.setInterval(() => {
      void getExecution(importId, workspaceId)
        .then(async (nextExecution) => {
          setExecution(nextExecution);
          const nextWorkflow = await getWorkflow(importId, workspaceId);
          setWorkflow(nextWorkflow);
          if (!TRANSIENT_STATES.has(nextExecution.state)) {
            window.clearInterval(handle);
          }
        })
        .catch((caught: unknown) => setError(errorMessage(caught)));
    }, 2500);
    return () => window.clearInterval(handle);
  }, [executionIsActive, importId, workspaceId]);

  useEffect(() => {
    if (
      !workflow?.analysis_run_id ||
      !workspaceId ||
      workflow.analysis_status !== "FEATURE_ENGINEERING"
    ) {
      return;
    }
    const handle = window.setInterval(() => {
      void getWorkflow(importId ?? "", workspaceId)
        .then((nextWorkflow) => {
          setWorkflow(nextWorkflow);
          if (nextWorkflow.analysis_status !== "FEATURE_ENGINEERING") {
            window.clearInterval(handle);
          }
        })
        .catch((caught: unknown) => setError(errorMessage(caught)));
    }, 2000);
    return () => window.clearInterval(handle);
  }, [workflow?.analysis_run_id, workflow?.analysis_status, workspaceId, importId]);

  useEffect(() => {
    const analysisRunId = workflow?.analysis_run_id;
    if (!analysisRunId || !workspaceId) {
      setAnalysisRun(null);
      setSegments([]);
      setPredictions([]);
      setRecommendations([]);
      setDashboard(null);
      return;
    }

    let active = true;
    setAnalysisError(null);
    void getAnalysisRun(workspaceId, analysisRunId)
      .then((run) => {
        if (!active) return;
        setAnalysisRun(run);
        setReferenceDate(run.reference_date?.slice(0, 10) ?? "");
        setInactivityDays(String(run.configuration.inactivity_days ?? 90));
        setSegmentCount(
          run.configuration.segment_count == null
            ? ""
            : String(run.configuration.segment_count)
        );
      })
      .catch((caught: unknown) => {
        if (active) setAnalysisError(errorMessage(caught));
      });

    if (workflow.analysis_status === "COMPLETED") {
      void Promise.all([
        getSegments(workspaceId, analysisRunId),
        getChurnPredictions(workspaceId, analysisRunId),
        getRecommendations(workspaceId, analysisRunId),
        getAnalyticsDashboard(workspaceId, analysisRunId)
      ])
        .then(([nextSegments, nextPredictions, nextRecommendations, nextDashboard]) => {
          if (!active) return;
          setSegments(nextSegments);
          setPredictions(nextPredictions);
          setRecommendations(nextRecommendations);
          setDashboard(nextDashboard);
        })
        .catch((caught: unknown) => {
          if (active) setAnalysisError(errorMessage(caught));
        });
    } else {
      setSegments([]);
      setPredictions([]);
      setRecommendations([]);
      setDashboard(null);
    }

    return () => {
      active = false;
    };
  }, [workspaceId, workflow?.analysis_run_id, workflow?.analysis_status]);

  useEffect(() => {
    if (!hasAuthenticatedWorkspace || !importId || !workspaceId) {
      setAnalysisHistory([]);
      return;
    }
    let active = true;
    void getAnalysisHistory(workspaceId, importId)
      .then((history) => {
        if (active) setAnalysisHistory(history);
      })
      .catch((caught: unknown) => {
        if (active) setAnalysisError(errorMessage(caught));
      });
    return () => {
      active = false;
    };
  }, [
    hasAuthenticatedWorkspace,
    importId,
    workspaceId,
    workflow?.analysis_run_id,
    workflow?.analysis_status
  ]);

  function handleMappingChange(sheet: string, column: string, target: string) {
    if (playback.isPlaying) return;
    setDraft((current) => ({
      ...current,
      [sheet]: { ...(current[sheet] ?? {}), [column]: target }
    }));
    setMappingConfirmed(false);
    setValidation(null);
    setQuality(null);
    setQualityReady(false);
    setPersistResult(null);
    setAttemptedValidation(false);
    setAnalysisRun(null);
    setSegments([]);
    setPredictions([]);
    setRecommendations([]);
    setDashboard(null);
    setWorkflow((current) => current ? {
      ...current,
      workflow_status: "IN_PROGRESS",
      workflow_phase: "data_ingestion",
      current_step: "data_ingestion.schema_column_mapping",
      analysis_run_id: null,
      analysis_status: null,
      workflow_completed_at: null,
      quality: null,
      persisted: null,
      phase_states: {
        ...current.phase_states,
        data_ingestion: "current",
        data_engineering: "upcoming",
        data_intelligence: "upcoming"
      },
      step_states: {
        ...current.step_states,
        "data_ingestion.schema_column_mapping": "current",
        "data_ingestion.data_validation": "upcoming",
        "data_engineering.data_quality_assessment": "upcoming",
        "data_engineering.data_cleaning": "upcoming",
        "data_engineering.data_normalization_deduplication": "upcoming",
        "data_engineering.canonical_data_integration": "upcoming",
        "data_intelligence.customer_segmentation": "upcoming",
        "data_intelligence.churn_prediction": "upcoming",
        "data_intelligence.explainable_ai": "upcoming",
        "data_intelligence.ai_recommendations": "upcoming",
        "data_intelligence.customer_intelligence_dashboard": "upcoming"
      }
    } : current);
    setActiveStep("data_ingestion.schema_column_mapping");
    setNotice({
      message: "Mapping changed. Save it and validate again before continuing.",
      tone: "action"
    });
    setError(null);
  }

  async function handleSaveMapping() {
    if (!hasAuthenticatedWorkspace || !importId || !workspaceId || !profile || playback.isPlaying) return;
    setAttemptedValidation(true);
    setError(null);
    setNotice(null);
    const errors = validateMappingDraft(draft);
    if (errors.length > 0) {
      setError("Resolve the mapping issues before continuing.");
      return;
    }

    setBusy("mapping");
    try {
      await confirmMapping(importId, workspaceId, buildMappingPayload(draft, tabs));
      setMappingConfirmed(true);
      await refreshProgress(false);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(null);
    }
  }

  async function handleValidateData() {
    if (
      !hasAuthenticatedWorkspace ||
      !importId ||
      !workspaceId ||
      !mappingConfirmed ||
      playback.isPlaying
    ) return;
    setAttemptedValidation(true);
    setError(null);
    setNotice(null);
    setBusy("validation");
    try {
      const result = await withMinimumDuration(
        () => validateImport(importId, workspaceId)
      );
      setValidation(result);
      await refreshProgress(false);
    } catch (caught) {
      const issues = extractValidationIssues(caught);
      if (issues) {
        setValidation(issues);
        setError("Validation found issues. Review the report before retrying.");
        await refreshProgress(false).catch((refreshError: unknown) => {
          setError(`${errorMessage(caught)} ${errorMessage(refreshError)}`);
        });
      } else {
        setError(errorMessage(caught));
      }
    } finally {
      setBusy(null);
    }
  }

  async function handleComputeQuality() {
    if (!hasAuthenticatedWorkspace || !importId || !workspaceId || playback.isPlaying) return;
    setBusy("quality");
    setError(null);
    setNotice(null);
    try {
      const result = await withMinimumDuration(
        () => computeQuality(importId, workspaceId)
      );
      setQuality(result);
      setQualityReady(true);
      await refreshProgress();
      setNotice({
        message: "Quality assessment saved. Data Engineering is ready.",
        tone: "complete"
      });
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(null);
    }
  }

  async function handlePersist() {
    if (
      !hasAuthenticatedWorkspace ||
      !importId ||
      !workspaceId ||
      !validation?.valid ||
      playback.isPlaying
    ) return;
    setBusy("integration");
    setError(null);
    setNotice(null);
    try {
      const result = await withMinimumDuration(
        () => persistImport(importId, workspaceId)
      );
      setPersistResult(result);
      const nextWorkflow = await refreshProgress();
      if (nextWorkflow) {
        setNotice({
          message: "Data preparation and canonical integration completed.",
          tone: "complete"
        });
      }
    } catch (caught) {
      setError(errorMessage(caught));
      await refreshProgress(false).catch((refreshError: unknown) => {
        setError(`${errorMessage(caught)} ${errorMessage(refreshError)}`);
      });
    } finally {
      setBusy(null);
    }
  }

  async function handleRetryImport() {
    if (!hasAuthenticatedWorkspace || !importId || !workspaceId || playback.isPlaying) return;
    setBusy("retry");
    setError(null);
    setNotice(null);
    try {
      const result = await runImport(importId, workspaceId);
      setExecution(result);
      const nextWorkflow = await getWorkflow(importId, workspaceId);
      setWorkflow(nextWorkflow);
      setActiveStep(nextWorkflow.current_step);
      setNotice({
        message:
          result.state === "COMPLETED"
            ? "The import stages completed. Continue with Data Intelligence."
            : "The import was resumed. Review the current workflow step.",
        tone: result.state === "COMPLETED" ? "complete" : "pending"
      });
    } catch (caught) {
      setError(errorMessage(caught));
      await refreshProgress(false).catch((refreshError: unknown) => {
        setError(`${errorMessage(caught)} ${errorMessage(refreshError)}`);
      });
    } finally {
      setBusy(null);
    }
  }

  const handleRestartWorkflow = useCallback(async () => {
    if (!hasAuthenticatedWorkspace || !importId || !workspaceId) return;
    if (busy === "restart") return;
    if (playback.isPlaying) playback.skip();
    sessionStorage.removeItem(`${WORKFLOW_PLAYBACK_STORAGE_PREFIX}${importId}`);
    setPlaybackEntryImportId(null);
    setReferenceDate("");
    setInactivityDays("90");
    setSegmentCount("");
    selectionDuringPlayback.current = false;
    setBusy("restart");
    setError(null);
    setAnalysisError(null);
    setNotice(null);
    try {
      await restartImport(importId, workspaceId);
      await loadWorkspace();
      playback.reset();
      setPlaybackEntryImportId(importId);
      setNotice({
        message: "Workflow restarted from the beginning. Review the current step.",
        tone: "pending"
      });
    } catch (caught) {
      setError(errorMessage(caught));
      await refreshProgress(false).catch(() => undefined);
    } finally {
      setBusy(null);
    }
  }, [
    hasAuthenticatedWorkspace,
    importId,
    workspaceId,
    busy,
    playback.isPlaying,
    playback.reset,
    loadWorkspace,
    refreshProgress
  ]);

  async function handleRunAnalysis() {
    if (
      !hasAuthenticatedWorkspace ||
      !importId ||
      !workspaceId ||
      !engineeringComplete ||
      playback.isPlaying
    ) return;
    setBusy("analysis");
    setError(null);
    setAnalysisError(null);
    setNotice(null);
    const request = {
      import_id: importId,
      inactivity_days: Number(inactivityDays),
      ...(referenceDate ? { reference_date: referenceDate } : {}),
      ...(segmentCount ? { segment_count: Number(segmentCount) } : {})
    };
    try {
      await withMinimumDuration(
        () => runAnalysis(workspaceId, request)
      );
      const nextWorkflow = await getWorkflow(importId, workspaceId);
      setWorkflow(nextWorkflow);
      setActiveStep(nextWorkflow.current_step);
      setNotice({
        message: "Workspace intelligence analysis completed. Review the results.",
        tone: "complete"
      });
    } catch (caught) {
      setAnalysisError(errorMessage(caught));
      try {
        const nextWorkflow = await getWorkflow(importId, workspaceId);
        setWorkflow(nextWorkflow);
        setActiveStep(nextWorkflow.current_step);
      } catch (refreshError) {
        setError(`${errorMessage(caught)} ${errorMessage(refreshError)}`);
      }
    } finally {
      setBusy(null);
    }
  }

  async function handleCompleteWorkflow() {
    if (
      !importId ||
      !workspaceId ||
      !workflow?.analysis_run_id ||
      !analysisComplete ||
      playback.isPlaying
    ) return;
    setBusy("completion");
    setError(null);
    setNotice(null);
    try {
      const result = await completeWorkflow(
        importId,
        workspaceId,
        workflow.analysis_run_id
      );
      setWorkflow(result);
      setActiveStep(REVIEW_STEP_ID);
      setNotice({
        message: "Workflow complete. Your data and results remain in the workspace.",
        tone: "complete"
      });
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(null);
    }
  }

  const blockReason = useMemo(() => {
    if (!workflow || loading) {
      return error ? null : "Workflow status is still loading.";
    }
    if (!hasAuthenticatedWorkspace) return "Sign in to continue this workflow.";
    if (
      execution?.state === "FAILED" &&
      (activeStep === "data_ingestion.file_import_extraction" ||
        activeStep === "data_ingestion.data_profiling")
    ) {
      return null;
    }
    if (activeStep === REVIEW_STEP_ID) {
      return analysisComplete ? null : "Complete the intelligence analysis before reviewing.";
    }

    const stepState = workflow.step_states[activeStep];
    if (stepState === "upcoming" || stepState === "blocked") {
      return "Complete the previous required step before continuing.";
    }
    if (activeStep === "data_ingestion.schema_column_mapping") {
      return !mappingConfirmed && clientErrors.length
        ? clientErrors.join(" ")
        : null;
    }
    if (activeStep === "data_ingestion.data_validation") {
      return mappingConfirmed ? null : "Confirm the schema mapping before validating.";
    }
    if (activeStep === "data_engineering.data_quality_assessment") {
      return validation?.valid ? null : "Current validation must pass before quality assessment.";
    }
    if (
      activeStep === "data_engineering.data_cleaning" ||
      activeStep === "data_engineering.data_normalization_deduplication" ||
      activeStep === "data_engineering.canonical_data_integration"
    ) {
      return qualityReady ? null : "A current successful quality assessment is required before integration.";
    }
    if (activeStep.startsWith("data_intelligence.")) {
      if (
        activeStep === "data_intelligence.customer_segmentation" &&
        workflow.analysis_status === "FEATURE_ENGINEERING"
      ) {
        return "The combined workspace analysis is still running.";
      }
      return engineeringComplete
        ? null
        : "Complete quality assessment and canonical integration before intelligence analysis.";
    }
    const next = nextStep(activeStep);
    if (next && next !== REVIEW_STEP_ID) {
      const nextState = workflow.step_states[next];
      if (nextState === "upcoming" || nextState === "blocked") {
        return "The next step is not ready yet.";
      }
    }
    return null;
  }, [
    workflow,
    loading,
    error,
    hasAuthenticatedWorkspace,
    activeStep,
    analysisComplete,
    execution?.state,
    mappingConfirmed,
    clientErrors,
    validation,
    qualityReady,
    engineeringComplete
  ]);

  const canContinue = Boolean(
    workflow &&
    !loading &&
    !busy &&
    !playback.isPlaying &&
    !blockReason &&
    (activeStep !== "data_ingestion.schema_column_mapping" ||
      mappingConfirmed ||
      clientErrors.length === 0)
  );
  const hasPrevious = Boolean(previousStep(activeStep));

  async function handleContinue() {
    if (!workflow || busy || playback.isPlaying) return;
    switch (activeStep) {
      case "data_ingestion.file_import_extraction":
      case "data_ingestion.data_profiling":
        if (execution?.state === "FAILED" || execution?.state === "PENDING") {
          void handleRetryImport();
          return;
        }
        break;
      case "data_ingestion.schema_column_mapping":
        if (!mappingConfirmed) {
          void handleSaveMapping();
          return;
        }
        break;
      case "data_ingestion.data_validation":
        if (workflow.step_states[activeStep] !== "complete" && !validation?.valid) {
          void handleValidateData();
          return;
        }
        break;
      case "data_engineering.data_quality_assessment":
        if (workflow.step_states[activeStep] !== "complete" && !qualityReady) {
          if (execution?.state === "FAILED") void handleRetryImport();
          else void handleComputeQuality();
          return;
        }
        break;
      case "data_engineering.data_cleaning":
      case "data_engineering.canonical_data_integration":
        if (!engineeringComplete) {
          if (execution?.state === "FAILED") void handleRetryImport();
          else void handlePersist();
          return;
        }
        break;
      case "data_intelligence.customer_segmentation":
        if (!analysisComplete) {
          void handleRunAnalysis();
          return;
        }
        break;
      case REVIEW_STEP_ID:
        if (workflow.workflow_status === "COMPLETED") {
          navigate(
            `/dashboard/workspace/${encodeURIComponent(workspaceId)}/imports`,
            { replace: true }
          );
        } else {
          void handleCompleteWorkflow();
        }
        return;
      default:
        break;
    }

    if (environment.useMockData && activeStep === workflow.current_step) {
      const upcoming = nextStep(activeStep);
      const upcomingState = upcoming ? workflow.step_states[upcoming] : undefined;
      if (upcoming && (upcomingState === "upcoming" || upcomingState === "blocked")) {
        setBusy("mock");
        try {
          advanceMockWorkflow();
          await refreshProgress();
        } catch (caught) {
          setError(errorMessage(caught));
        } finally {
          setBusy(null);
        }
        return;
      }
    }

    const next = nextStep(activeStep);
    if (!next) return;
    if (next === REVIEW_STEP_ID && !analysisComplete) return;
    const nextState = workflow.step_states[next];
    if (nextState === "upcoming" || nextState === "blocked") return;
    setNotice(null);
    setActiveStep(next);
  }

  function handlePrevious() {
    if (playback.isPlaying) return;
    const previous = previousStep(activeStep);
    if (previous) {
      setNotice(null);
      setActiveStep(previous);
    }
  }

  const continueLabel = execution?.state === "FAILED" &&
    (activeStep === "data_ingestion.file_import_extraction" ||
      activeStep === "data_ingestion.data_profiling" ||
      activeStep === "data_engineering.data_quality_assessment" ||
      activeStep === "data_engineering.data_cleaning" ||
      activeStep === "data_engineering.data_normalization_deduplication" ||
      activeStep === "data_engineering.canonical_data_integration")
    ? "Retry Import Stages"
    : execution?.state === "PENDING" &&
      (activeStep === "data_ingestion.file_import_extraction" ||
        activeStep === "data_ingestion.data_profiling")
      ? "Start Import"
    : activeStep === REVIEW_STEP_ID
    ? workflow?.workflow_status === "COMPLETED" ? "Return to Imports" : "Complete Workflow"
    : activeStep === "data_ingestion.schema_column_mapping" && !mappingConfirmed
      ? "Confirm Mapping"
      : activeStep === "data_ingestion.data_validation" &&
        workflow?.step_states[activeStep] !== "complete"
        ? "Validate Data"
        : activeStep === "data_engineering.data_quality_assessment" &&
          workflow?.step_states[activeStep] !== "complete"
          ? "Generate Quality Report"
          : (activeStep === "data_engineering.data_cleaning" ||
              activeStep === "data_engineering.canonical_data_integration") &&
            !engineeringComplete
            ? "Prepare & Integrate Data"
            : activeStep === "data_intelligence.customer_segmentation" &&
              !analysisComplete
              ? "Run Intelligence Analysis"
              : "Continue";

  function renderActiveStep(stepId: string = activeStep) {
    if (!workflow) return null;
    if (stepId === "data_ingestion.file_import_extraction") {
      const file = workflow.source_file;
      const extractionStage = execution?.stages.extracting;
      const sourceName = file?.name ?? batch?.name ?? null;
      const sourceMime = file?.mime_type ?? batch?.source_mime_type ?? null;
      const sourceSize = file?.size_bytes ?? batch?.source_size_bytes ?? null;
      const format = fileFormatOf(sourceName, sourceMime);
      const supportedFormat = isSupportedFormat(sourceName, sourceMime);
      const withinSizeLimit =
        typeof sourceSize === "number" ? sourceSize <= MAX_UPLOAD_BYTES : null;
      const extractionStatus = stageStatus(extractionStage, execution?.state);
      const rawPath = artifactString(execution?.artifacts.raw_path);
      const stagingFiles = artifactStrings(execution?.artifacts.staging);
      const sheets = profile?.sheets ?? [];
      const columnNames = profile?.columns.map((column) => column.original_name) ?? [];
      return (
        <WorkflowStepBody>
          {typeRevealText(
            <>
          <WorkflowSection
            title="File Upload"
            description="The source file is attached to this workspace and kept in its original form."
          >
            <dl className="workflow-detail-grid">
              <div><dt>File name</dt><dd>{fileNameOf(sourceName)}</dd></div>
              <div><dt>Format</dt><dd>{format}</dd></div>
              <div><dt>Size</dt><dd>{fileSizeLabel(sourceSize)}</dd></div>
              <div><dt>Details</dt><dd>Workspace {workspaceId} · {workflow.etl_state ?? execution?.state ?? "Pending"}</dd></div>
            </dl>
          </WorkflowSection>

          <WorkflowSection
            title="File Validation"
            description="Supported format, readability, size limits, and usable data are checked before extraction."
          >
            <ul className="workflow-check-list">
              <li data-status={supportedFormat === null ? "unknown" : supportedFormat ? "ok" : "error"}>
                <span>Format supported</span>
                <strong>{supportedFormat === null ? "Unknown" : supportedFormat ? "Supported" : "Unsupported"}</strong>
              </li>
              <li data-status={extractionStatus === "Failed" ? "error" : extractionStatus === "Waiting" ? "unknown" : "ok"}>
                <span>File readable</span>
                <strong>{extractionStatus === "Waiting" ? "Pending" : extractionStatus}</strong>
              </li>
              <li data-status={withinSizeLimit === null ? "unknown" : withinSizeLimit ? "ok" : "error"}>
                <span>Within size limit</span>
                <strong>
                  {withinSizeLimit === null
                    ? "Unknown"
                    : withinSizeLimit
                      ? "Within 25 MB"
                      : "Exceeds 25 MB"}
                </strong>
              </li>
              <li data-status={profile === null ? "unknown" : profile.rows > 0 ? "ok" : "error"}>
                <span>Contains usable data</span>
                <strong>
                  {profile === null
                    ? "Pending"
                    : profile.rows > 0
                      ? `${profile.rows.toLocaleString()} rows`
                      : "No rows"}
                </strong>
              </li>
            </ul>
          </WorkflowSection>

          <WorkflowSection
            title="Data Extraction"
            description="Sheets, headers, columns, and rows are read from the file into a structured representation."
          >
            <dl className="workflow-detail-grid">
              <div><dt>Sheets detected</dt><dd>{sheets.length > 0 ? sheets.length.toLocaleString() : "—"}</dd></div>
              <div><dt>Rows read</dt><dd>{profile ? profile.rows.toLocaleString() : "—"}</dd></div>
              <div><dt>Columns detected</dt><dd>{profile ? profile.columns.length.toLocaleString() : "—"}</dd></div>
              <div><dt>Status</dt><dd>{extractionStatus}</dd></div>
            </dl>
          </WorkflowSection>

          <WorkflowSection
            title="Staging Storage"
            description="Extracted data is converted to an intermediate format and stored temporarily. The original file is left unchanged."
          >
            <dl className="workflow-detail-grid">
              <div><dt>Original file</dt><dd>{rawPath ? "Preserved" : "Preserved in workspace"}</dd></div>
              <div><dt>Staged sheets</dt><dd>{stagingFiles.length > 0 ? stagingFiles.length.toLocaleString() : "—"}</dd></div>
              <div><dt>Intermediate format</dt><dd>Parquet</dd></div>
              <div><dt>Retention</dt><dd>Available until processing completes</dd></div>
            </dl>
          </WorkflowSection>

          <WorkflowSection
            title="Extraction Result"
            description="Summary returned by the extraction stage for this import."
          >
            <dl className="workflow-detail-grid">
              <div><dt>File name</dt><dd>{fileNameOf(sourceName)}</dd></div>
              <div><dt>Format</dt><dd>{format}</dd></div>
              <div><dt>Rows / columns</dt><dd>{profile ? `${profile.rows.toLocaleString()} / ${profile.columns.length.toLocaleString()}` : "—"}</dd></div>
              <div><dt>Detected sheets</dt><dd>{sheets.length > 0 ? sheets.join(", ") : "—"}</dd></div>
              <div><dt>Column names</dt><dd>{columnNames.length > 0 ? columnNames.join(", ") : "—"}</dd></div>
              <div><dt>Status</dt><dd>{execution?.error ?? extractionStatus}</dd></div>
            </dl>
          </WorkflowSection>
            </>,
            { value: 0 }
          )}
        </WorkflowStepBody>
      );
    }

    if (stepId === "data_ingestion.data_profiling") {
      const structure = profile?.dataset_structure;
      return (
        <WorkflowStepBody>
          <WorkflowSection
            title="Dataset Overview"
            description={
              <>
                {profile?.rows.toLocaleString() ?? "—"} rows across{" "}
                {profile?.columns.length.toLocaleString() ?? "—"} detected columns.
              </>
            }
          >
            {profile ? (
              <dl className="workflow-detail-grid">
                <div><dt>Rows</dt><dd>{profile.rows.toLocaleString()}</dd></div>
                <div><dt>Columns</dt><dd>{profile.columns.length.toLocaleString()}</dd></div>
                <div><dt>Sheets</dt><dd>{profile.sheets.length > 0 ? profile.sheets.join(", ") : "—"}</dd></div>
                <div><dt>Detected grain</dt><dd>{structure?.grain ?? "unknown"}</dd></div>
              </dl>
            ) : (
              <p className="import-empty">Profile details are not available.</p>
            )}
          </WorkflowSection>

          {profile ? (
            <>
              <WorkflowSection title="Column Profile">
                <div className="workflow-table-wrap">
                  <table className="workflow-table">
                    <thead>
                      <tr>
                        <th scope="col">Source column</th>
                        <th scope="col">Detected type</th>
                        <th scope="col">Missing</th>
                        <th scope="col">Unique values</th>
                        <th scope="col">Suggested field</th>
                      </tr>
                    </thead>
                    <tbody>
                      {profile.columns.map((column, rowIndex) => (
                        <tr
                          key={column.original_name}
                          style={{ "--row-index": rowIndex } as CSSProperties}
                        >
                          <th scope="row">{column.original_name}</th>
                          <td>{column.inferred_type}</td>
                          <td>{column.null_percentage}%</td>
                          <td>{column.unique_count.toLocaleString()}</td>
                          <td>{column.suggested_field ?? "No suggestion"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </WorkflowSection>

              <WorkflowSection title="Dataset Structure">
                <dl className="workflow-detail-grid">
                  <div><dt>Grain</dt><dd>{structure?.grain ?? "unknown"}</dd></div>
                  <div><dt>Confidence</dt><dd>{structure?.confidence ?? "unknown"}</dd></div>
                  <div><dt>Signals</dt><dd>{structure?.signals.length ? structure.signals.join(", ") : "—"}</dd></div>
                  <div><dt>Potential duplicates</dt><dd>{(structure?.potential_duplicate_rows ?? 0).toLocaleString()} rows</dd></div>
                </dl>
              </WorkflowSection>
            </>
          ) : null}
        </WorkflowStepBody>
      );
    }

    if (stepId === "data_ingestion.schema_column_mapping" && profile) {
      return (
        <MappingPanel
          profile={profile}
          tabs={tabs}
          activeTab={activeTab}
          mapping={draft}
          columnsByName={columnsByName}
          disabled={busy !== null || playback.isPlaying || !hasAuthenticatedWorkspace}
          onTabChange={setActiveTab}
          onChange={handleMappingChange}
        />
      );
    }

    if (stepId === "data_ingestion.data_validation") {
      return (
        <ValidationPanel
          validation={validation}
          clientErrors={attemptedValidation ? clientErrors : []}
          busy={busy === "validation"}
          disabled={busy !== null || playback.isPlaying || !mappingConfirmed || !hasAuthenticatedWorkspace}
          onValidate={() => void handleValidateData()}
        />
      );
    }

    if (stepId === "data_engineering.data_quality_assessment") {
      return (
        <QualityPanel
          quality={quality}
          busy={busy === "quality"}
          disabled={busy !== null || playback.isPlaying || !validation?.valid || !hasAuthenticatedWorkspace}
          onCompute={() =>
            void (execution?.state === "FAILED"
              ? handleRetryImport()
              : handleComputeQuality())
          }
        />
      );
    }

    if (
      stepId === "data_engineering.data_cleaning" ||
      stepId === "data_engineering.data_normalization_deduplication"
    ) {
      return (
        <WorkflowStepBody>
          {!engineeringComplete ? (
            <WorkflowSection
              title="Preparation status"
              description="Cleaning, normalization, deduplication, and canonical loading are combined by the backend. No separate substep progress is fabricated."
            >
              <p className="import-empty">
                Preparation details appear as the backend completes each stage.
              </p>
            </WorkflowSection>
          ) : null}
          <DataPreparationPanel execution={execution} />
        </WorkflowStepBody>
      );
    }

    if (stepId === "data_engineering.canonical_data_integration") {
      const persisted = persistResult?.persisted ?? reportCounts(
        execution?.reports.load as Record<string, unknown> | undefined
      );
      return (
        <WorkflowStepBody>
          <WorkflowSection
            title="Persisted Records"
            description="Canonical records are written to the workspace during Data Engineering. This shows actual results, not a pre-write preview."
          >
            {engineeringComplete ? (
              <div className="persist-summary" role="status">
                <p>Integration status: <strong>Persisted</strong></p>
                <dl>
                  {Object.entries(persisted).map(([key, value]) => (
                    <div key={key}><dt>{formatLabel(key)}</dt><dd>{value.toLocaleString()}</dd></div>
                  ))}
                </dl>
              </div>
            ) : (
              <p className="import-empty">
                Customers, Orders, Products, and Order Items will be saved together.
                Complete preparation and integration to see persisted counts.
              </p>
            )}
          </WorkflowSection>
          <DataPreparationPanel execution={execution} />
        </WorkflowStepBody>
      );
    }

    if (stepId.startsWith("data_intelligence.")) {
      return (
        <>
          <WorkflowIntelligencePanel
            activeStep={stepId}
            workspaceId={workspaceId}
            analysisRunId={workflow.analysis_run_id}
            analysisStatus={workflow.analysis_status}
            analysisRun={analysisRun}
            analysisHistory={analysisHistory}
            segments={segments}
            predictions={predictions}
            recommendations={recommendations}
            dashboard={dashboard}
            referenceDate={referenceDate}
            inactivityDays={inactivityDays}
            segmentCount={segmentCount}
            onReferenceDateChange={setReferenceDate}
            onInactivityDaysChange={setInactivityDays}
            onSegmentCountChange={setSegmentCount}
            onRunAnalysis={() => void handleRunAnalysis()}
            onReturnToSegmentation={() =>
              setActiveStep("data_intelligence.customer_segmentation")
            }
            busy={busy === "analysis" || workflow.analysis_status === "FEATURE_ENGINEERING"}
            readOnly={playback.isPlaying}
            runError={workflow.analysis_error ?? analysisError}
          />
        </>
      );
    }

    if (stepId === REVIEW_STEP_ID) {
      const persisted = workflow.persisted ?? reportCounts(
        execution?.reports.load as Record<string, unknown> | undefined
      );
      return (
        <WorkflowStepBody>
          <WorkflowSection
            title="Summary"
            description="Canonical records were persisted during Data Engineering. This action records completion of the guided workflow; it does not publish the data again."
          >
            <dl className="review-summary">
              <div><dt>Source file</dt><dd>{workflow.source_file?.name ?? batch?.name ?? "Unavailable"}</dd></div>
              <div><dt>Validation</dt><dd>{validation?.valid ? "Passed" : "Needs review"}</dd></div>
              <div><dt>Data quality</dt><dd>{quality ? `${Math.round(quality.score)}%` : "Unavailable"}</dd></div>
              <div><dt>Preparation</dt><dd>{engineeringComplete ? "Completed" : "Incomplete"}</dd></div>
              <div><dt>Analysis run</dt><dd>{workflow.analysis_run_id ?? "Unavailable"}</dd></div>
              <div><dt>Intelligence</dt><dd>{workflow.analysis_status ?? "Not run"}</dd></div>
              <div><dt>Explainability</dt><dd>Optional per prediction; availability varies.</dd></div>
              <div><dt>Dashboard</dt><dd>{dashboard ? "Ready" : "Workspace summary available after analysis"}</dd></div>
            </dl>
          </WorkflowSection>

          <WorkflowSection
            title="Workspace destinations"
            description="Persisted canonical counts recorded for this import."
          >
            <dl className="review-summary">
              {["customers", "orders", "products", "order_items"].map((key) => (
                <div key={key}>
                  <dt>{formatLabel(key)}</dt>
                  <dd>{typeof persisted[key] === "number" ? persisted[key].toLocaleString() : "Persisted"}</dd>
                </div>
              ))}
            </dl>
          </WorkflowSection>

          {workflow.workflow_status === "COMPLETED" ? (
            <p className="profile-success" role="status">
              Completed {workflow.workflow_completed_at
                ? new Date(workflow.workflow_completed_at).toLocaleString()
                : ""}
            </p>
          ) : null}
        </WorkflowStepBody>
      );
    }

    return null;
  }

  return (
    <div className="import-workflow-shell">
      <header className="import-workflow-toolbar">
        <button
          type="button"
          className="import-workflow-exit"
          onClick={() =>
            navigate(`/dashboard/workspace/${encodeURIComponent(workspaceId)}/imports`, {
              replace: true
            })
          }
          disabled={busy !== null}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m15 18-6-6 6-6M9 12h12" />
          </svg>
          Exit workflow
        </button>
        <div className="import-workflow-toolbar-actions">
          <button
            type="button"
            className="import-workflow-restart"
            onClick={() => setConfirmRestart(true)}
            disabled={busy === "restart"}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M20 12a8 8 0 1 1-2.34-5.66" />
              <path d="M20 3v4h-4" />
            </svg>
            Restart workflow
          </button>
        </div>
      </header>
      <main className="import-workflow-content">
        <div className="import-workspace">
          <header className="import-workspace-header workflow-page-header">
            <div>
              <h1>{batch?.name ?? "Import workspace"}</h1>
              <div className="workflow-context">
                <span>Workspace {workspaceId}</span>
                <span>{workflow?.source_file?.mime_type ?? "File format unavailable"}</span>
                <span>{fileSizeLabel(workflow?.source_file?.size_bytes)}</span>
              </div>
            </div>
            <div className="execution-badge workflow-status-badge" aria-live="polite">
              <span>Workflow</span>
              <strong>{workflow?.workflow_status?.replaceAll("_", " ") ?? "Loading"}</strong>
              {workflow?.etl_current_stage ? <small>Stage: {workflow.etl_current_stage}</small> : null}
            </div>
          </header>

          {workflow ? (
            <WorkflowProgress
              workflow={workflow}
              activeStep={displayStepId}
              processingStepId={processingStepId}
              navigationDisabled={isFirstReveal}
              hideSubsteps={loading}
              onSelectStep={selectWorkflowStep}
            />
          ) : null}

          {loading ? (
            <p className="import-workflow-loading" role="status">
              <span>Loading workflow evidence</span>
              <span className="import-workflow-loading-dots" aria-hidden="true">
                <span className="import-workflow-loading-dot" />
                <span className="import-workflow-loading-dot" />
                <span className="import-workflow-loading-dot" />
              </span>
            </p>
          ) : null}

          {!loading && workflow ? (
            <section className="workflow-active-step" aria-live="polite">
              <div
                key={displayStepId}
                className={`workflow-step-content${isDisplayedIngestionStep ? " workflow-step-content--ingestion" : ""}${isFirstReveal ? " workflow-step-content--reveal" : ""}${isProfilingReveal ? " workflow-step-content--reveal-rows" : ""}`}
                data-step-state={displayStepState}
              >
                <div className="workflow-active-heading">
                  <p className="eyebrow">{phaseTitle(displayStepId)}</p>
                  <h2>{stepLabel(displayStepId)}</h2>
                </div>
                {!hasProfile && displayStepId !== "data_ingestion.file_import_extraction" ? (
                  <p className="import-empty">The imported dataset profile is unavailable.</p>
                ) : (
                  renderActiveStep(displayStepId)
                )}
              </div>
            </section>
          ) : null}

          <ContinueBar
            activeStep={displayStepId}
            stepState={displayStepState}
            busy={busy !== null || playback.isPlaying}
            blockedReason={blockReason}
            systemError={execution?.error ?? workflow?.analysis_error ?? null}
            statusNotice={notice}
            canContinue={canContinue}
            hasPrevious={hasPrevious}
            continueLabel={continueLabel}
            workflow={workflow}
            etlFailed={
              execution?.state === "FAILED" || workflow?.etl_state === "FAILED"
            }
            etlError={execution?.error ?? null}
            analysisError={workflow?.analysis_error ?? analysisError}
            pageError={error}
            onReload={() => void loadWorkspace()}
            onSelectStep={selectWorkflowStep}
            onPrevious={handlePrevious}
            onContinue={handleContinue}
          />
        </div>
      </main>
      {confirmRestart ? (
        <div className="workspace-import-confirm-backdrop">
          <section
            className="workspace-import-confirm"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="restart-workflow-confirm-title"
            aria-describedby="restart-workflow-confirm-description"
          >
            <h2 id="restart-workflow-confirm-title">Are you sure?</h2>
            <p id="restart-workflow-confirm-description">
              This will erase all workflow progression for{" "}
              <strong>{batch?.name ?? "this import"}</strong> and restart it
              from the beginning, as if the file was just imported.
            </p>
            <div className="workspace-import-confirm-actions">
              <button
                type="button"
                className="button button--secondary"
                onClick={() => setConfirmRestart(false)}
                autoFocus
              >
                Cancel
              </button>
              <button
                type="button"
                className="button button--danger"
                onClick={() => {
                  setConfirmRestart(false);
                  void handleRestartWorkflow();
                }}
              >
                Restart workflow
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
