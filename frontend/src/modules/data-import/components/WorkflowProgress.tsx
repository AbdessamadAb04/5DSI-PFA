import type { WorkflowSummary, WorkflowStepState } from "@/modules/data-import/types/import";
import {
  phaseForStep,
  stepsForPhase,
  WORKFLOW_PHASES,
  type WorkflowPhaseId
} from "@/modules/data-import/importPhases";
import { deriveWorkflowProgressPresentation } from "@/modules/data-import/workflowProgressState";

type WorkflowProgressProps = {
  workflow: WorkflowSummary;
  activeStep: string;
  processingStepId?: string | null;
  lineFillThroughStepId?: string | null;
  navigationDisabled: boolean;
  hideSubsteps?: boolean;
  onSelectStep: (stepId: string) => void;
};

function stateLabel(state: WorkflowStepState): string {
  return state.replaceAll("_", " ");
}

function phaseState(
  workflow: WorkflowSummary,
  phase: WorkflowPhaseId
): WorkflowStepState {
  return workflow.phase_states[phase] ?? "upcoming";
}

export function WorkflowProgress({
  workflow,
  activeStep,
  processingStepId = null,
  lineFillThroughStepId = null,
  navigationDisabled,
  hideSubsteps = false,
  onSelectStep
}: WorkflowProgressProps) {
  const presentation = deriveWorkflowProgressPresentation({
    workflow,
    activeStep,
    processingStepId,
    lineFillThroughStepId
  });
  const activePhase = phaseForStep(activeStep);
  const activeSteps = stepsForPhase(activePhase);
  const substepNavigationPhases: WorkflowPhaseId[] = [activePhase];
  const completedInPhase = activeSteps.filter(
    (step) => workflow.step_states[step.id] === "complete"
  ).length;

  function selectPhase(phase: WorkflowPhaseId) {
    const steps = stepsForPhase(phase);
    const target =
      steps.find((step) => {
        const state = workflow.step_states[step.id];
        return state === "current" || state === "running" || state === "failed" ||
          state === "needs_attention";
      }) ??
      steps.find((step) => workflow.step_states[step.id] === "complete") ??
      steps[0];
    if (target) onSelectStep(target.id);
  }

  return (
    <nav className="workflow-progress" aria-label="Import workflow progress">
      <div className="workflow-phases-panel">
        <ol className="workflow-phases">
          {WORKFLOW_PHASES.map((phase, index) => {
            const state = phaseState(workflow, phase.id);
            const completedCount = stepsForPhase(phase.id).filter(
              (step) => workflow.step_states[step.id] === "complete"
            ).length;
            const phaseIsSelected = activePhase === phase.id;
            const disabled = navigationDisabled || state === "upcoming" || state === "blocked";
            return (
              <li
                key={phase.id}
                className={`workflow-phase workflow-phase--${state}${phaseIsSelected ? " is-selected" : ""}`}
              >
                <button
                  type="button"
                  onClick={() => selectPhase(phase.id)}
                  disabled={disabled}
                  aria-current={phaseIsSelected ? "step" : undefined}
                  aria-label={`${phase.label}, ${stateLabel(state)}, ${completedCount} of ${stepsForPhase(phase.id).length} substeps complete`}
                >
                  <span className="workflow-phase-number">
                    {state === "complete" ? "✓" : String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="workflow-phase-copy">
                    <strong>{phase.label}</strong>
                    <small>
                      {phaseIsSelected
                        ? `${completedInPhase} of ${activeSteps.length} complete`
                        : `${completedCount} of ${stepsForPhase(phase.id).length} complete`}
                    </small>
                  </span>
                  <span className="workflow-phase-state">{stateLabel(state)}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      {!hideSubsteps ? (
      <div className="workflow-substep-groups">
        {substepNavigationPhases.map((phase) => {
          const phaseSteps = stepsForPhase(phase);
          const phaseLabel = WORKFLOW_PHASES.find((item) => item.id === phase)?.label ?? phase;
          return (
            <div key={phase} className="workflow-substep-group">
              {substepNavigationPhases.length > 1 ? (
                <p className="workflow-substep-group-label">{phaseLabel}</p>
              ) : null}
              <ol className="workflow-substeps" aria-label={`${phase.replaceAll("_", " ")} substeps`}>
                {phaseSteps.map((step, index) => {
                  const visual = presentation[step.id];
                  const state = visual.state;
                  const disabled = navigationDisabled || state === "upcoming" || state === "blocked";
                  return (
                    <li
                      key={step.id}
                      className={`workflow-substep workflow-substep--${state}${visual.isProcessing ? " is-processing" : ""}${visual.isLineFilled ? " is-line-filled" : ""}`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectStep(step.id)}
                        disabled={disabled}
                        aria-current={visual.isActive ? "step" : undefined}
                        aria-label={`${step.label}, ${stateLabel(state)}`}
                      >
                        <span className="workflow-substep-marker">
                          {visual.isProcessing ? index + 1 : state === "complete" ? "✓" : index + 1}
                        </span>
                        <span>{step.label}</span>
                        <small>{stateLabel(state)}</small>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          );
        })}
      </div>
      ) : null}

      {activeStep === "review_complete" ? (
        <p className="workflow-review-current" aria-current="step">
          Final checkpoint: Review &amp; Complete
        </p>
      ) : null}
    </nav>
  );
}
