import { WORKFLOW_STEPS, type WorkflowStepId } from "@/modules/data-import/importPhases";
import type { WorkflowSummary } from "@/modules/data-import/types/import";

export const MAX_PLAYBACK_DURATION_MS = 5000;
export const MIN_PLAYBACK_STEP_MS = 3200;

export const FIRST_STEP_HOLD_MS = 1500;
export const SECTION_REVEAL_MS = 500;
export const TABLE_ROW_REVEAL_MS = 200;
export const MAX_ANIMATED_PLAYBACK_DURATION_MS = 15000;

export const PLAYBACK_TIMINGS: Record<WorkflowStepId, number> = {
  "data_ingestion.file_import_extraction": 1200,
  "data_ingestion.data_profiling": 1800,
  "data_ingestion.schema_column_mapping": 1200,
  "data_ingestion.data_validation": 1500,
  "data_engineering.data_quality_assessment": 1600,
  "data_engineering.data_cleaning": 1600,
  "data_engineering.data_normalization_deduplication": 1600,
  "data_engineering.canonical_data_integration": 1400,
  "data_intelligence.customer_segmentation": 1200,
  "data_intelligence.churn_prediction": 1200,
  "data_intelligence.explainable_ai": 1200,
  "data_intelligence.ai_recommendations": 1200,
  "data_intelligence.customer_intelligence_dashboard": 1200
};

export type PlaybackStep = {
  id: WorkflowStepId;
  durationMs: number;
};

export type PlaybackPlanOptions = {
  durationOverrides?: Partial<Record<WorkflowStepId, number>>;
  maxDurationMs?: number;
};

export function buildPlaybackPlan(
  workflow: WorkflowSummary,
  options: PlaybackPlanOptions = {}
): PlaybackStep[] {
  if (workflow.workflow_status === "COMPLETED") return [];

  const completedPrefix: WorkflowStepId[] = [];
  for (const step of WORKFLOW_STEPS) {
    if (workflow.step_states[step.id] !== "complete") break;
    completedPrefix.push(step.id);
  }

  if (completedPrefix.length === 0) return [];

  const maxDurationMs = options.maxDurationMs ?? MAX_PLAYBACK_DURATION_MS;
  const minimumTotal = MIN_PLAYBACK_STEP_MS * completedPrefix.length;
  const maxStepDuration = Math.floor(
    Math.max(maxDurationMs, minimumTotal) / completedPrefix.length
  );
  return completedPrefix.map((id) => ({
    id,
    durationMs: Math.max(
      MIN_PLAYBACK_STEP_MS,
      Math.min(
        options.durationOverrides?.[id] ?? PLAYBACK_TIMINGS[id],
        maxStepDuration
      )
    )
  }));
}
