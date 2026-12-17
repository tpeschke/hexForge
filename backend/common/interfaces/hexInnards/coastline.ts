/**
 * Coastline roughness: 1 = smooth/straight, 10 = heavily fjorded/jagged.
 * Default (when unset) matches the historical lake/island look (~mid scale).
 */
export type CoastlineRoughness = 1 | 5 | 10;

export const MIN_COASTLINE = 1 as const;
export const MAX_COASTLINE = 10 as const;
/** Matches the previous hard-coded shoreline look. */
export const DEFAULT_COASTLINE: CoastlineRoughness = 5;

export interface CoastlineRoughnessObject {
  label: 'Smooth' | 'Between' | 'Ragged',
  value: CoastlineRoughness
}

export const COASTLINE_LEVELS: CoastlineRoughnessObject[] = [
  {
    label: 'Smooth',
    value: 1
  },
  {
    label: 'Between',
    value: 5
  },
  {
    label: 'Ragged',
    value: 10
  }
];

/**
 * Per-facing value: 0 = unset (geometry uses DEFAULT_COASTLINE; paint view
 * hides the mark). 1–10 = painted roughness.
 */
export type CoastlineFacingValue = 0 | CoastlineRoughness;

/** Six facings: 0 = up, then clockwise — same order as path connections. */
export type CoastlineFacings = [
  CoastlineFacingValue,
  CoastlineFacingValue,
  CoastlineFacingValue,
  CoastlineFacingValue,
  CoastlineFacingValue,
  CoastlineFacingValue,
];

export function isCoastlineRoughness(value: unknown): value is CoastlineRoughness {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= MIN_COASTLINE &&
    value <= MAX_COASTLINE
  );
}

export function clampCoastline(value: number): CoastlineRoughness {
  const n = Math.round(value);
  if (n <= MIN_COASTLINE) return MIN_COASTLINE;
  if (n >= MAX_COASTLINE) return MAX_COASTLINE;
  return n as CoastlineRoughness;
}

/** 0 at roughness 1, 1 at roughness 10. */
export function coastlineAmount(roughness: number): number {
  return (clampCoastline(roughness) - 1) / (MAX_COASTLINE - MIN_COASTLINE);
}

/** Empty bag: every facing unset until painted. */
export function emptyCoastlineFacings(): CoastlineFacings {
  return [0, 0, 0, 0, 0, 0];
}

export function defaultCoastlineFacings(
  roughness: CoastlineRoughness = DEFAULT_COASTLINE
): CoastlineFacings {
  return [roughness, roughness, roughness, roughness, roughness, roughness];
}

/** Resolve a facing slot to the roughness used by shoreline geometry. */
export function resolveFacingRoughness(
  value: CoastlineFacingValue | undefined | null
): CoastlineRoughness {
  if (value == null || value === 0) return DEFAULT_COASTLINE;
  return clampCoastline(value);
}
