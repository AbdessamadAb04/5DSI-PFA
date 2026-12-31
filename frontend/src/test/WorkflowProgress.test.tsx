import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { WorkflowProgress } from "@/modules/data-import/components/WorkflowProgress";
import { WORKFLOW_STEPS } from "@/modules/data-import/importPhases";
import type { WorkflowStepState, WorkflowSummary } from "@/modules/data-import/types/import";

function workflowWith(states: WorkflowStepState[]): WorkflowSummary {
  const stepStates = Object.fromEntries(
    WORKFLOW_STEPS.map((step, index) => [step.id, states[index] ?? "upcoming"])
  ) as Record<string, WorkflowStepState>;
  return {
    import_id: "import-1",
    workspace_id: "workspace-1",
    workflow_status: "IN_PROGRESS",
    workflow_phase: "data_ingestion",
    current_step: WORKFLOW_STEPS[states.findIndex((state) => state !== "complete")]?.id ??
      WORKFLOW_STEPS[0].id,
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

function substepItem(button: HTMLElement): HTMLLIElement {
  return button.closest("li") as HTMLLIElement;
}

describe("WorkflowProgress", () => {
  it("animates the initial cursor while later substeps stay pale and inactive", () => {
    const workflow = workflowWith(["current", ...Array(12).fill("upcoming")]);

    render(
      <WorkflowProgress
        workflow={workflow}
        activeStep={WORKFLOW_STEPS[0].id}
        navigationDisabled={false}
        onSelectStep={vi.fn()}
      />
    );

    const first = substepItem(
      screen.getByRole("button", { name: "File Import & Extraction, current" })
    );
    const second = substepItem(
      screen.getByRole("button", { name: "Data Profiling, upcoming" })
    );

    expect(first.className).toContain("is-processing");
    expect(first.className).not.toContain("is-line-filled");
    expect(second.className).not.toContain("is-processing");
    expect(second.className).not.toContain("is-line-filled");
  });

  it("moves the active indicator to the next substep once the previous one completes", () => {
    const workflow = workflowWith(["complete", "running", ...Array(11).fill("upcoming")]);

    render(
      <WorkflowProgress
        workflow={workflow}
        activeStep={WORKFLOW_STEPS[1].id}
        processingStepId={WORKFLOW_STEPS[1].id}
        lineFillThroughStepId={WORKFLOW_STEPS[1].id}
        navigationDisabled={false}
        onSelectStep={vi.fn()}
      />
    );

    const first = substepItem(
      screen.getByRole("button", { name: "File Import & Extraction, complete" })
    );
    const second = substepItem(
      screen.getByRole("button", { name: "Data Profiling, running" })
    );
    const third = substepItem(
      screen.getByRole("button", { name: "Schema & Column Mapping, upcoming" })
    );

    expect(first.className).toContain("workflow-substep--complete");
    expect(first.className).not.toContain("is-processing");
    expect(second.className).toContain("is-processing");
    expect(second.className).toContain("is-line-filled");
    expect(third.className).not.toContain("is-processing");
    expect(third.className).not.toContain("is-line-filled");
  });

  it("does not fill connectors past the allowed playback cursor", () => {
    const workflow = workflowWith([
      "complete",
      "complete",
      "complete",
      ...Array(10).fill("upcoming")
    ]);

    render(
      <WorkflowProgress
        workflow={workflow}
        activeStep={WORKFLOW_STEPS[0].id}
        processingStepId={WORKFLOW_STEPS[0].id}
        lineFillThroughStepId={WORKFLOW_STEPS[0].id}
        navigationDisabled={false}
        onSelectStep={vi.fn()}
      />
    );

    const first = substepItem(
      screen.getByRole("button", { name: "File Import & Extraction, complete" })
    );
    const second = substepItem(
      screen.getByRole("button", { name: "Data Profiling, upcoming" })
    );
    const third = substepItem(
      screen.getByRole("button", { name: "Schema & Column Mapping, upcoming" })
    );

    expect(first.className).toContain("is-processing");
    expect(second.className).not.toContain("is-processing");
    expect(second.className).not.toContain("is-line-filled");
    expect(third.className).not.toContain("is-processing");
    expect(third.className).not.toContain("is-line-filled");
  });

  it("moves the animation to an actionable current step without a running operation", () => {
    const workflow = workflowWith(["complete", "current", ...Array(11).fill("upcoming")]);

    render(
      <WorkflowProgress
        workflow={workflow}
        activeStep={WORKFLOW_STEPS[1].id}
        lineFillThroughStepId={WORKFLOW_STEPS[1].id}
        navigationDisabled={false}
        onSelectStep={vi.fn()}
      />
    );

    const first = substepItem(
      screen.getByRole("button", { name: "File Import & Extraction, complete" })
    );
    const second = substepItem(
      screen.getByRole("button", { name: "Data Profiling, current" })
    );
    const third = substepItem(
      screen.getByRole("button", { name: "Schema & Column Mapping, upcoming" })
    );

    expect(first.className).not.toContain("is-processing");
    expect(second.className).toContain("is-processing");
    expect(second.className).toContain("is-line-filled");
    expect(third.className).not.toContain("is-processing");
    expect(third.className).not.toContain("is-line-filled");
  });
});
