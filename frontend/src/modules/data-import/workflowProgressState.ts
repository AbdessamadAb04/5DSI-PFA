import {
  REVIEW_STEP_ID,
  WORKFLOW_STEPS,
  type WorkflowStepId
} from "@/modules/data-import/importPhases";
import type {
  WorkflowStepState,
  WorkflowSummary
} from "@/modules/data-import/types/import";

export type WorkflowStepPresentation = {
  state: WorkflowStepState;
  isActive: boolean;
  isProcessing: boolean;
  isLineFilled: boolean;
};

export type WorkflowStepPresentationMap = Record<
  WorkflowStepId,
  WorkflowStepPresentation
>;

type WorkflowProgressPresentationInput = {
  workflow: WorkflowSummary;
  activeStep: string;
  processingStepId?: string | null;
  lineFillThroughStepId?: string | null;
};

function stepIndex(stepId: string | null | undefined): number {
  if (!stepId) return -1;
  if (stepId === REVIEW_STEP_ID) return WORKFLOW_STEPS.length - 1;
  return WORKFLOW_STEPS.findIndex((step) => step.id === stepId);
}

export function deriveWorkflowProgressPresentation({
  workflow,
  activeStep,
  processingStepId = null,
  lineFillThroughStepId = null
}: WorkflowProgressPresentationInput): WorkflowStepPresentationMap {
  const cursorStepId = lineFillThroughStepId ?? workflow.current_step ?? null;
  const cursorIndex = stepIndex(cursorStepId);
  const fallbackProcessingStepId =
    cursorStepId &&
    cursorStepId !== REVIEW_STEP_ID &&
    workflow.step_states[cursorStepId] !== "complete"
      ? cursorStepId
      : null;
  const processingIndex = stepIndex(
    processingStepId ?? fallbackProcessingStepId
  );

  return WORKFLOW_STEPS.reduce<WorkflowStepPresentationMap>(
    (presentation, step, index) => {
      const rawState = workflow.step_states[step.id] ?? "upcoming";
      const state =
        cursorIndex >= 0 && index > cursorIndex ? "upcoming" : rawState;
      const previousStep = index > 0 ? WORKFLOW_STEPS[index - 1] : null;
      const previousState = previousStep
        ? workflow.step_states[previousStep.id] ?? "upcoming"
        : null;
      const cursorAllowsFill = cursorIndex < 0 || index <= cursorIndex;

      presentation[step.id] = {
        state,
        isActive: activeStep === step.id,
        isProcessing: processingIndex === index,
        isLineFilled:
          Boolean(previousStep) &&
          previousState === "complete" &&
          cursorAllowsFill
      };
      return presentation;
    },
    {} as WorkflowStepPresentationMap
  );
}
