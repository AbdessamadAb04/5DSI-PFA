import { describe, expect, it } from "vitest";
import { WORKFLOW_STEPS } from "@/modules/data-import/importPhases";
import type { WorkflowSummary, WorkflowStepState } from "@/modules/data-import/types/import";
import { buildPlaybackPlan, MAX_PLAYBACK_DURATION_MS } from "./playback";

function workflowWith(
  states: WorkflowStepState[],
  workflowStatus: WorkflowSummary["workflow_status"] = "IN_PROGRESS"
): WorkflowSummary {
  const stepStates = Object.fromEntries(
    WORKFLOW_STEPS.map((step, index) => [step.id, states[index] ?? "upcoming"])
  );
  return {
    import_id: "import-1",
    workspace_id: "workspace-1",
    workflow_status: workflowStatus,
    workflow_phase: "data_ingestion",
    current_step: "data_ingestion.file_import_extraction",
    phase_states: {
      data_ingestion: "current",
      data_engineering: "upcoming",
      data_intelligence: "upcoming"
    },
    step_states: stepStates,
    analysis_run_id: null,
    analysis_status: null,
    analysis_error: null,
    workflow_completed_at: null,
    etl_execution_id: null,
    etl_state: null,
    etl_current_stage: null,
    source_file: null,
    persisted: null,
    quality: null
  };
}

describe("buildPlaybackPlan", () => {
  it("returns no playback when no workflow steps are complete", () => {
    expect(buildPlaybackPlan(workflowWith([]))).toEqual([]);
  });

  it("does not play a failed first step", () => {
    expect(buildPlaybackPlan(workflowWith(["failed"]))).toEqual([]);
  });

  it("plays only the contiguous completed prefix in workflow order", () => {
    const plan = buildPlaybackPlan(workflowWith(["complete", "complete", "current"]));

    expect(plan).toEqual([
      { id: WORKFLOW_STEPS[0].id, durationMs: 1200 },
      { id: WORKFLOW_STEPS[1].id, durationMs: 1800 }
    ]);
  });

  it("stops at a non-complete step even if later steps are complete", () => {
    const plan = buildPlaybackPlan(
      workflowWith(["complete", "failed", "complete"])
    );

    expect(plan.map((step) => step.id)).toEqual([WORKFLOW_STEPS[0].id]);
  });

  it("does not replay a completed workflow", () => {
    expect(buildPlaybackPlan(workflowWith(
      WORKFLOW_STEPS.map(() => "complete"),
      "COMPLETED"
    ))).toEqual([]);
  });

  it("applies duration overrides within a custom total budget", () => {
    const plan = buildPlaybackPlan(
      workflowWith(["complete", "complete", "current"]),
      {
        durationOverrides: {
          [WORKFLOW_STEPS[0].id]: 4000,
          [WORKFLOW_STEPS[1].id]: 3000
        },
        maxDurationMs: 10000
      }
    );

    expect(plan.map((step) => step.durationMs)).toEqual([4000, 3000]);
    expect(plan.reduce((total, step) => total + step.durationMs, 0))
      .toBeLessThanOrEqual(10000);
  });

  it("caps playback duration for a long completed prefix", () => {
    const plan = buildPlaybackPlan(
      workflowWith(WORKFLOW_STEPS.map(() => "complete"))
    );

    expect(plan.map((step) => step.id)).toEqual(WORKFLOW_STEPS.map((step) => step.id));
    expect(plan.reduce((total, step) => total + step.durationMs, 0))
      .toBeLessThanOrEqual(MAX_PLAYBACK_DURATION_MS);
  });
});
