import {
  coastlineAmount,
  DEFAULT_COASTLINE,
  type CoastlineRoughness,
} from "../interfaces/hexInnards/coastline";

/** Lake outer-shore parameters derived from a 1–10 roughness. */
export interface LakeCoastParams {
  wobble: number;
  noiseScale: number;
  smoothRadius: number;
  smoothChance: number;
}

/** Carved-island / large-island parameters derived from a 1–10 roughness. */
export interface IslandCoastParams {
  islandWobble: number;
  harmonicScale: number;
  noiseAmpScale: number;
  islandMassWarp: number;
  islandMassBlur: number;
  fjordScale: number;
  biteScale: number;
  overhangScale: number;
}

/**
 * Map roughness → lake shore look.
 * 1 ≈ straight inset, 5 ≈ historical default, 10 ≈ busy fjorded bays.
 */
export function lakeCoastParams(
  roughness: number = DEFAULT_COASTLINE
): LakeCoastParams {
  const t = coastlineAmount(roughness);
  return {
    wobble: 32 * t,
    noiseScale: 1 / (40 - 26 * t),
    smoothRadius: Math.round(8 * (1 - t) + 1),
    smoothChance: 1 - 0.95 * t,
  };
}

/**
 * Map roughness → island land coast look.
 * 1 ≈ smooth oval, 5 ≈ historical default, 10 ≈ deep fjords / bites.
 */
export function islandCoastParams(
  roughness: number = DEFAULT_COASTLINE
): IslandCoastParams {
  const t = coastlineAmount(roughness);
  // Remap so t=4/9 (~roughness 5) lands near the old hard-coded defaults.
  const mid = 4 / 9;
  const relative = mid > 0 ? t / mid : 1;
  return {
    islandWobble: 3.2 * relative,
    harmonicScale: relative,
    noiseAmpScale: relative,
    islandMassWarp: 26 * relative,
    islandMassBlur: Math.max(1, Math.round(5 * (1.15 - 0.35 * t))),
    fjordScale: relative,
    biteScale: relative,
    overhangScale: relative,
  };
}

export function resolveCoastline(
  value: CoastlineRoughness | number | undefined | null
): CoastlineRoughness {
  if (value == null || !Number.isFinite(value)) return DEFAULT_COASTLINE;
  const n = Math.round(value);
  if (n <= 1) return 1;
  if (n >= 10) return 10;
  return n as CoastlineRoughness;
}
