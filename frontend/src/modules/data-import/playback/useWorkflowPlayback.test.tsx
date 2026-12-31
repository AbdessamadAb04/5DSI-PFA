import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WORKFLOW_STEPS } from "@/modules/data-import/importPhases";
import type { WorkflowSummary, WorkflowStepState } from "@/modules/data-import/types/import";
import {
  useWorkflowPlayback,
  WORKFLOW_PLAYBACK_STORAGE_PREFIX
} from "./useWorkflowPlayback";

function workflowWith(
  completedCount: number,
  workflowStatus: WorkflowSummary["workflow_status"] = "IN_PROGRESS"
): WorkflowSummary {
  const stepStates = Object.fromEntries(
    WORKFLOW_STEPS.map((step, index) => [
      step.id,
      index < completedCount
        ? "complete"
        : index === completedCount
          ? "current"
          : "upcoming"
    ])
  ) as Record<string, WorkflowStepState>;
  return {
    import_id: "import-1",
    workspace_id: "workspace-1",
    workflow_status: workflowStatus,
    workflow_phase: "data_ingestion",
    current_step: WORKFLOW_STEPS[completedCount]?.id ?? "review_complete",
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

function PlaybackHarness({
  workflow,
  requested = true
}: {
  workflow: WorkflowSummary;
  requested?: boolean;
}) {
  const playback = useWorkflowPlayback(workflow, "import-1", requested);
  return (
    <div>
      <output data-testid="phase">{playback.phase}</output>
      <output data-testid="step">{playback.currentStepId ?? ""}</output>
      <output data-testid="progress">{playback.progressPercent}</output>
      {playback.isPlaying ? (
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={playback.progressPercent}
          aria-valuetext={`Step ${playback.index + 1} of ${playback.total}`}
        />
      ) : null}
      <button type="button" onClick={playback.skip}>Skip</button>
    </div>
  );
}

describe("useWorkflowPlayback", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("plays completed steps sequentially and exposes progress accessibly", () => {
    render(<PlaybackHarness workflow={workflowWith(2)} />);

    expect(screen.getByTestId("phase").textContent).toBe("playing");
    expect(screen.getByTestId("step").textContent).toBe(WORKFLOW_STEPS[0].id);
    const progressbar = screen.getByRole("progressbar");
    expect(progressbar.getAttribute("aria-valuenow")).toBe("0");
    expect(progressbar.getAttribute("aria-valuetext")).toBe("Step 1 of 2");

    act(() => vi.advanceTimersByTime(500));
    expect(Number(progressbar.getAttribute("aria-valuenow"))).toBeGreaterThan(0);

    act(() => vi.advanceTimersByTime(1300));

    expect(screen.getByTestId("step").textContent).toBe(WORKFLOW_STEPS[1].id);
    expect(screen.getByTestId("phase").textContent).toBe("playing");

    act(() => vi.advanceTimersByTime(1800));

    expect(screen.getByTestId("phase").textContent).toBe("done");
    expect(screen.getByTestId("step").textContent).toBe("");
  });

  it("stops immediately when skipped", () => {
    render(<PlaybackHarness workflow={workflowWith(2)} />);

    fireEvent.click(screen.getByRole("button", { name: "Skip" }));

    expect(screen.getByTestId("phase").textContent).toBe("done");
    expect(screen.getByTestId("step").textContent).toBe("");
  });

  it("skips playback when reduced motion is preferred", () => {
    const originalMatchMedia = Object.getOwnPropertyDescriptor(window, "matchMedia");
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn().mockReturnValue({ matches: true })
    });

    try {
      render(<PlaybackHarness workflow={workflowWith(2)} />);

      expect(screen.getByTestId("phase").textContent).toBe("done");
      expect(screen.queryByRole("progressbar")).toBeNull();
    } finally {
      if (originalMatchMedia) {
        Object.defineProperty(window, "matchMedia", originalMatchMedia);
      } else {
        Reflect.deleteProperty(window, "matchMedia");
      }
    }
  });

  it("does not replay an import already played in this tab session", () => {
    sessionStorage.setItem(
      `${WORKFLOW_PLAYBACK_STORAGE_PREFIX}import-1`,
      "1"
    );

    render(<PlaybackHarness workflow={workflowWith(2)} />);

    expect(screen.getByTestId("phase").textContent).toBe("done");
  });

  it("skips playback for a completed workflow", () => {
    render(<PlaybackHarness workflow={workflowWith(WORKFLOW_STEPS.length, "COMPLETED")} />);

    expect(screen.getByTestId("phase").textContent).toBe("done");
  });

  it("appends newly completed contiguous steps without resetting the current step", () => {
    const { rerender } = render(<PlaybackHarness workflow={workflowWith(2)} />);

    rerender(<PlaybackHarness workflow={workflowWith(3)} />);
    expect(screen.getByTestId("step").textContent).toBe(WORKFLOW_STEPS[0].id);

    act(() => vi.advanceTimersByTime(1800));
    expect(screen.getByTestId("step").textContent).toBe(WORKFLOW_STEPS[1].id);

    act(() => vi.advanceTimersByTime(1800));
    expect(screen.getByTestId("step").textContent).toBe(WORKFLOW_STEPS[2].id);
  });

  it("finishes an elapsed step promptly when the tab becomes visible", () => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "hidden"
    });
    render(<PlaybackHarness workflow={workflowWith(2)} />);

    act(() => {
      vi.setSystemTime(Date.now() + 1800);
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        value: "visible"
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });

    expect(screen.getByTestId("step").textContent).toBe(WORKFLOW_STEPS[1].id);
  });

  it("cleans up playback timers when unmounted", () => {
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
    const clearIntervalSpy = vi.spyOn(window, "clearInterval");
    const removeEventListenerSpy = vi.spyOn(document, "removeEventListener");
    const { unmount } = render(<PlaybackHarness workflow={workflowWith(2)} />);
    expect(vi.getTimerCount()).toBeGreaterThan(0);

    act(() => unmount());

    expect(clearTimeoutSpy).toHaveBeenCalled();
    expect(clearIntervalSpy).toHaveBeenCalled();
    expect(removeEventListenerSpy).toHaveBeenCalledWith(
      "visibilitychange",
      expect.any(Function)
    );
  });
});
