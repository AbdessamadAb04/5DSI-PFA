import { useCallback, useEffect, useRef, useState } from "react";
import type { WorkflowSummary } from "@/modules/data-import/types/import";
import {
  buildPlaybackPlan,
  type PlaybackPlanOptions,
  type PlaybackStep
} from "./playback";

export const WORKFLOW_PLAYBACK_STORAGE_PREFIX = "nextlytics.playback.";

type PlaybackPhase = "idle" | "playing" | "done";

type PlaybackState = {
  importId: string | null;
  phase: PlaybackPhase;
  plan: PlaybackStep[];
  index: number;
  stepStartedAt: number | null;
};

function idleState(importId: string | null): PlaybackState {
  return {
    importId,
    phase: "idle",
    plan: [],
    index: 0,
    stepStartedAt: null
  };
}

export function useWorkflowPlayback(
  workflow: WorkflowSummary | null,
  importId: string | null,
  requested: boolean,
  options: PlaybackPlanOptions = {}
) {
  const [state, setState] = useState<PlaybackState>(() => idleState(importId));
  const [clock, setClock] = useState(() => Date.now());
  const startedImportRef = useRef<string | null>(null);
  const integrationConfirmedRef = useRef(false);
  const { durationOverrides, maxDurationMs } = options;
  const hasCurrentImport = state.importId === importId;
  const phase = hasCurrentImport ? state.phase : "idle";
  const plan = hasCurrentImport ? state.plan : [];
  const index = hasCurrentImport ? state.index : 0;
  const stepStartedAt = hasCurrentImport ? state.stepStartedAt : null;
  const currentStep = phase === "playing" ? plan[index] : undefined;

  useEffect(() => {
    if (!requested || !workflow || !importId || phase !== "idle") return;
    if (startedImportRef.current === importId) return;
    startedImportRef.current = importId;

    const key = `${WORKFLOW_PLAYBACK_STORAGE_PREFIX}${importId}`;
    const alreadyPlayed = sessionStorage.getItem(key) === "1";
    const nextPlan = buildPlaybackPlan(workflow, {
      durationOverrides,
      maxDurationMs
    });
    const reducedMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    sessionStorage.setItem(key, "1");
    if (alreadyPlayed || reducedMotion || nextPlan.length === 0) {
      setState({
        importId,
        phase: "done",
        plan: [],
        index: 0,
        stepStartedAt: null
      });
      return;
    }

    const now = Date.now();
    setClock(now);
    setState({
      importId,
      phase: "playing",
      plan: nextPlan,
      index: 0,
      stepStartedAt: now
    });
  }, [
    durationOverrides,
    importId,
    maxDurationMs,
    phase,
    requested,
    workflow
  ]);

  useEffect(() => {
    if (!hasCurrentImport || phase !== "playing" || !workflow || !importId) return;
    const latestPlan = buildPlaybackPlan(workflow, {
      durationOverrides,
      maxDurationMs
    });
    setState((current) => {
      if (current.importId !== importId || current.phase !== "playing") return current;
      const activeAndPlayed = current.plan.slice(0, current.index + 1);
      if (activeAndPlayed.some((step, position) => latestPlan[position]?.id !== step.id)) {
        return { ...current, phase: "done", stepStartedAt: null };
      }

      const unchanged =
        current.plan.length === latestPlan.length &&
        current.plan.every(
          (step, position) =>
            step.id === latestPlan[position]?.id &&
            step.durationMs === latestPlan[position]?.durationMs
        );
      return unchanged ? current : { ...current, plan: latestPlan };
    });
  }, [
    durationOverrides,
    hasCurrentImport,
    importId,
    maxDurationMs,
    phase,
    state.index,
    state.plan,
    workflow
  ]);

  useEffect(() => {
    if (!hasCurrentImport || phase !== "playing" || !currentStep || !importId) return;
    const durationMs = currentStep.durationMs;
    const startedAt = stepStartedAt ?? Date.now();
    let advanced = false;
    let timeout: number;
    let canonicalConfirmed = integrationConfirmedRef.current;
    const stepId = currentStep.id;

    function advance() {
      if (advanced) return;
      advanced = true;
      if (
        stepId === "data_engineering.canonical_data_integration" &&
        !canonicalConfirmed
      ) {
        const ok = window.confirm(
          "Confirm canonical data integration before proceeding?"
        );
        if (!ok) return;
        integrationConfirmedRef.current = true;
        canonicalConfirmed = true;
      }
      setState((current) => {
        if (current.importId !== importId || current.phase !== "playing") return current;
        if (current.index + 1 >= current.plan.length) {
          return { ...current, phase: "done", stepStartedAt: null };
        }
        return {
          ...current,
          index: current.index + 1,
          stepStartedAt: Date.now()
        };
      });
    }

    function scheduleRemainingTime() {
      const remaining = durationMs - (Date.now() - startedAt);
      if (remaining <= 0) {
        advance();
      } else {
        timeout = window.setTimeout(advance, remaining);
      }
    }

    scheduleRemainingTime();
    const handleVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      window.clearTimeout(timeout);
      scheduleRemainingTime();
      setClock(Date.now());
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.clearTimeout(timeout);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [
    currentStep?.durationMs,
    hasCurrentImport,
    importId,
    phase,
    stepStartedAt
  ]);

  useEffect(() => {
    if (!hasCurrentImport || phase !== "playing") return;
    const interval = window.setInterval(() => setClock(Date.now()), 100);
    return () => window.clearInterval(interval);
  }, [hasCurrentImport, phase]);

  const skip = useCallback(() => {
    setState((current) => {
      if (current.importId !== importId || current.phase !== "playing") return current;
      return { ...current, phase: "done", stepStartedAt: null };
    });
  }, [importId]);

  const reset = useCallback(() => {
    startedImportRef.current = null;
    setState(idleState(importId));
  }, [importId]);

  const progressPercent =
    currentStep && stepStartedAt !== null
      ? Math.min(
          100,
          Math.max(
            0,
            Math.floor(((clock - stepStartedAt) / currentStep.durationMs) * 100)
          )
        )
      : 0;

  return {
    phase,
    isPlaying: phase === "playing",
    currentStepId: currentStep?.id,
    currentStep,
    index,
    total: plan.length,
    plan,
    progressPercent,
    skip,
    reset
  };
}
