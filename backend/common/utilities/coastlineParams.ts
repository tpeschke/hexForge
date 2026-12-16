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
  /** Domain-warp amplitude so the coast wanders off the hex edge (px). */
  warp: number;
  /** Depth of sparse major fjord cuts (px). */
  majorFjord: number;
  /** Depth of smaller fill-in cuts between majors (px). */
  minorFjord: number;
  /** High-frequency edge crumb noise (px). */
  jagged: number;
  /** Spatial frequency of major fjords. */
  majorFreq: number;
  /** Spatial frequency of minor fill-in cuts. */
  minorFreq: number;
  /**
   * How hard noise is faded near the land edge (1 = old protected shore,
   * lower = jaggedness reaches closer to the boundary).
   */
  edgeProtect: number;
  /** How far water may spill past a shore edge into neighbouring hexes (px). */
  creepOut: number;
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
 * 1 ≈ straight inset, 5 ≈ historical default, 10 ≈ deep multi-scale fjords.
 */
export function lakeCoastParams(
  roughness: number = DEFAULT_COASTLINE
): LakeCoastParams {
  const t = coastlineAmount(roughness);
  // Ease-in so mid stays near the old look; 8–10 ramp hard.
  // Slightly softer than ^2.6 so roughness 5 reads a bit more than 1.
  const harsh = Math.pow(t, 2.2);
  return {
    // ~16 at roughness 5 (old default). At 10, fjords carry the drama — keep
    // broad wobble from shredding the whole pond.
    wobble: 34 * t,
    noiseScale: 1 / (36 - 20 * t),
    smoothRadius: Math.max(0, Math.round(7 * (1 - t) - harsh * 3)),
    smoothChance: Math.max(0, 1 - 1.08 * t),
    warp: 2.5 * t + 10 * harsh,
    // Few dramatic cuts — deep enough to read as real fjords / hex creep.
    // At 10 this is ~1.5× hex height so narrow inlets dig hard into the lake.
    majorFjord: 10 * t + 65 * harsh,
    // Smaller cuts that dress the stretches between majors.
    minorFjord: 3 * t + 10 * harsh,
    // Keep micro-noise quiet so majors/minors stay readable.
    jagged: 1.5 * t + 4 * harsh,
    // Lower frequency → fewer major events along a shore.
    majorFreq: 1 / (85 - 32 * t),
    minorFreq: 1 / (32 - 10 * t),
    // Keep a shore fade so broad noise can't nuke the whole hex at 10.
    edgeProtect: Math.max(0.45, 1 - 0.45 * t),
    // Spill past the hex edge into neighbouring land (or toward nearby water).
    creepOut: 6 * t + 42 * harsh,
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
  const harsh = Math.pow(t, 2.6);
  return {
    islandWobble: 3.2 * relative + 4.2 * harsh,
    harmonicScale: relative + 0.65 * harsh,
    noiseAmpScale: relative + 0.75 * harsh,
    islandMassWarp: 26 * relative + 22 * harsh,
    islandMassBlur: Math.max(1, Math.round(5 * (1.15 - 0.45 * t))),
    fjordScale: relative + 1.15 * harsh,
    biteScale: relative + 1.4 * harsh,
    overhangScale: relative + 0.55 * harsh,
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
