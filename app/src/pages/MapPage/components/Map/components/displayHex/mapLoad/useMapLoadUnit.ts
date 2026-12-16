import { useLayoutEffect, useRef } from "react";
import { useMapLoadOptional } from "./MapLoadContext";
import type { MapLoadClientStepId } from "./mapLoadSteps";

/**
 * Registers a work unit for a client load step and completes it when `ready`
 * becomes true. No-ops outside MapLoadProvider (e.g. paint mode).
 * Pass `enabled: false` to skip registration entirely.
 */
export function useMapLoadUnit(
  step: MapLoadClientStepId,
  key: string,
  ready: boolean,
  enabled: boolean = true
) {
  const load = useMapLoadOptional();
  // Keep a stable ref so register/unregister do not re-fire when the
  // context value identity changes after a bump (that looped forever).
  const loadRef = useRef(load);
  loadRef.current = load;

  useLayoutEffect(() => {
    const ctx = loadRef.current;
    if (!ctx || !enabled) return;
    ctx.registerUnit(step, key);
    return () => ctx.unregisterUnit(step, key);
  }, [step, key, enabled]);

  useLayoutEffect(() => {
    const ctx = loadRef.current;
    if (!ctx || !enabled || !ready) return;
    ctx.completeUnit(step, key);
  }, [step, key, ready, enabled]);
}
