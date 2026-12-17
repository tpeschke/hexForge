import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  MAP_LOAD_CHECKMARK_HOLD_MS,
  MAP_LOAD_SPINNER_MIN_MS,
  MAP_LOAD_STEPS,
  type MapLoadClientStepId,
  type MapLoadStepId,
  type MapLoadStepStatus,
} from "./mapLoadSteps";

type UnitMap = Map<string, boolean>;

type LoadSnapshot = {
  generatingDone: boolean;
  error: string | null;
  sealed: Record<MapLoadClientStepId, boolean>;
  units: Record<MapLoadClientStepId, UnitMap>;
};

function emptyUnits(): Record<MapLoadClientStepId, UnitMap> {
  return {
    terrain: new Map(),
    water: new Map(),
    paths: new Map(),
    decorations: new Map(),
  };
}

function emptySealed(): Record<MapLoadClientStepId, boolean> {
  return {
    terrain: false,
    water: false,
    paths: false,
    decorations: false,
  };
}

function createSnapshot(): LoadSnapshot {
  return {
    generatingDone: false,
    error: null,
    sealed: emptySealed(),
    units: emptyUnits(),
  };
}

function isClientStepDone(snap: LoadSnapshot, step: MapLoadClientStepId): boolean {
  if (!snap.sealed[step]) return false;
  for (const done of snap.units[step].values()) {
    if (!done) return false;
  }
  return true;
}

function isStepDone(snap: LoadSnapshot, step: MapLoadStepId): boolean {
  if (step === "generating") return snap.generatingDone;
  return isClientStepDone(snap, step);
}

/**
 * Pace the checklist so each step can show a spinner, then a checkmark, before
 * the UI moves on. `acknowledgedCount` is how many steps have already finished
 * their checkmark hold. The frontier stays "active" until work is finished AND
 * the spinner minimum has elapsed — even if later steps already finished in
 * parallel — then shows "done" for the checkmark hold before advancing.
 */
function deriveStatuses(
  snap: LoadSnapshot,
  acknowledgedCount: number,
  spinnerElapsed: boolean
): Record<MapLoadStepId, MapLoadStepStatus> {
  const statuses = {} as Record<MapLoadStepId, MapLoadStepStatus>;

  for (let i = 0; i < MAP_LOAD_STEPS.length; i++) {
    const step = MAP_LOAD_STEPS[i];
    if (i < acknowledgedCount) {
      statuses[step] = "done";
    } else if (i === acknowledgedCount) {
      statuses[step] =
        isStepDone(snap, step) && spinnerElapsed ? "done" : "active";
    } else {
      statuses[step] = "pending";
    }
  }

  return statuses;
}

export type MapLoadContextValue = {
  statuses: Record<MapLoadStepId, MapLoadStepStatus>;
  isMapReady: boolean;
  error: string | null;
  registerUnit: (step: MapLoadClientStepId, key: string) => void;
  unregisterUnit: (step: MapLoadClientStepId, key: string) => void;
  completeUnit: (step: MapLoadClientStepId, key: string) => void;
  sealStep: (step: MapLoadClientStepId) => void;
  markGeneratingDone: () => void;
  markGeneratingFailed: (message: string) => void;
  reset: () => void;
};

const MapLoadContext = createContext<MapLoadContextValue | null>(null);

export function MapLoadProvider({ children }: { children: ReactNode }) {
  const snapRef = useRef<LoadSnapshot>(createSnapshot());
  const [version, setVersion] = useState(0);
  // Steps that have finished their checkmark hold and can leave the frontier.
  const [acknowledgedCount, setAcknowledgedCount] = useState(0);
  // Whether the current frontier step has shown its spinner long enough.
  const [spinnerElapsed, setSpinnerElapsed] = useState(false);

  const bump = useCallback(() => setVersion((v) => v + 1), []);

  // Stable callbacks — identity must not change when version bumps, or
  // leaf useLayoutEffects that listed them as deps would loop.
  const registerUnit = useCallback((step: MapLoadClientStepId, key: string) => {
    const snap = snapRef.current;
    if (snap.sealed[step]) return;
    const units = snap.units[step];
    if (!units.has(key)) {
      units.set(key, false);
      bump();
    }
  }, [bump]);

  const unregisterUnit = useCallback((step: MapLoadClientStepId, key: string) => {
    const units = snapRef.current.units[step];
    if (units.delete(key)) bump();
  }, [bump]);

  const completeUnit = useCallback((step: MapLoadClientStepId, key: string) => {
    const units = snapRef.current.units[step];
    if (!units.has(key)) {
      units.set(key, true);
      bump();
      return;
    }
    if (!units.get(key)) {
      units.set(key, true);
      bump();
    }
  }, [bump]);

  const sealStep = useCallback((step: MapLoadClientStepId) => {
    const snap = snapRef.current;
    if (snap.sealed[step]) return;
    snap.sealed[step] = true;
    bump();
  }, [bump]);

  const markGeneratingDone = useCallback(() => {
    const snap = snapRef.current;
    if (snap.generatingDone) return;
    snap.generatingDone = true;
    snap.error = null;
    bump();
  }, [bump]);

  const markGeneratingFailed = useCallback((message: string) => {
    snapRef.current.error = message;
    bump();
  }, [bump]);

  const reset = useCallback(() => {
    snapRef.current = createSnapshot();
    setAcknowledgedCount(0);
    setSpinnerElapsed(false);
    bump();
  }, [bump]);

  const snap = snapRef.current;
  void version;

  // Each new frontier starts on a spinner, even if its work already finished.
  useEffect(() => {
    if (acknowledgedCount >= MAP_LOAD_STEPS.length) return;

    const timer = window.setTimeout(() => {
      setSpinnerElapsed(true);
    }, MAP_LOAD_SPINNER_MIN_MS);

    return () => window.clearTimeout(timer);
  }, [acknowledgedCount]);

  const frontierReady =
    !snap.error &&
    spinnerElapsed &&
    acknowledgedCount < MAP_LOAD_STEPS.length &&
    isStepDone(snap, MAP_LOAD_STEPS[acknowledgedCount]);

  // Hold each checkmark on screen before advancing, so fast steps don't skip.
  // Depend on frontierReady (not version) so parallel unit bumps don't reset the hold.
  useEffect(() => {
    if (!frontierReady) return;

    const timer = window.setTimeout(() => {
      // Reset spinner before advancing so the next frontier never flashes "done".
      setSpinnerElapsed(false);
      setAcknowledgedCount((count) => count + 1);
    }, MAP_LOAD_CHECKMARK_HOLD_MS);

    return () => window.clearTimeout(timer);
  }, [frontierReady, acknowledgedCount]);

  const statuses = useMemo(
    () => deriveStatuses(snap, acknowledgedCount, spinnerElapsed),
    [version, acknowledgedCount, spinnerElapsed]
  );
  const isMapReady = acknowledgedCount >= MAP_LOAD_STEPS.length;

  const value = useMemo<MapLoadContextValue>(
    () => ({
      statuses,
      isMapReady,
      error: snap.error,
      registerUnit,
      unregisterUnit,
      completeUnit,
      sealStep,
      markGeneratingDone,
      markGeneratingFailed,
      reset,
    }),
    [
      statuses,
      isMapReady,
      snap.error,
      registerUnit,
      unregisterUnit,
      completeUnit,
      sealStep,
      markGeneratingDone,
      markGeneratingFailed,
      reset,
    ]
  );

  return (
    <MapLoadContext.Provider value={value}>{children}</MapLoadContext.Provider>
  );
}

export function useMapLoad(): MapLoadContextValue {
  const ctx = useContext(MapLoadContext);
  if (!ctx) {
    throw new Error("useMapLoad must be used within MapLoadProvider");
  }
  return ctx;
}

/** Safe for leaf components that may render outside the provider (paint mode). */
export function useMapLoadOptional(): MapLoadContextValue | null {
  return useContext(MapLoadContext);
}
