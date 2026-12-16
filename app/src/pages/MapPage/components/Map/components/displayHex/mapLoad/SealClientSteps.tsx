import { useEffect } from "react";
import { useMapLoad } from "./MapLoadContext";
import type { MapLoadClientStepId } from "./mapLoadSteps";

/** Steps that register on the first DisplayHex commit (water seals itself after layout). */
const SEAL_ON_COMMIT: MapLoadClientStepId[] = [
  "terrain",
  "paths",
  "decorations",
];

/**
 * After the DisplayHex tree has committed and children have registered their
 * units (via useLayoutEffect), seal steps so empty ones complete.
 */
export default function SealClientSteps({ renderKey }: { renderKey: string | number }) {
  const { sealStep } = useMapLoad();

  useEffect(() => {
    for (const step of SEAL_ON_COMMIT) {
      sealStep(step);
    }
  }, [renderKey, sealStep]);

  return null;
}
