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
  /** Depth of ridged fjord cuts / land fingers (px). */
  fjordDepth: number;
  /** Spatial frequency of fjord ridges. */
  fjordFreq: number;
  /** Extra high-frequency jagged edge noise (px). */
  jagged: number;
  /**
   * How hard noise is faded near the land edge (1 = old protected shore,
   * lower = jaggedness reaches closer to the boundary).
   */
  edgeProtect: number;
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
 * 1 ≈ straight inset, 5 ≈ historical default, 10 ≈ deep fjords / jagged cuts.
 */
export function lakeCoastParams(
  roughness: number = DEFAULT_COASTLINE
): LakeCoastParams {
  const t = coastlineAmount(roughness);
  // Ease-in so mid stays near the old look; 8–10 ramp hard without
  // vaporizing the lake interior.
  const harsh = Math.pow(t, 2.6);
  return {
    // ~16 at roughness 5 (old default); ~42 at 10.
    wobble: 36 * t + 10 * harsh,
    noiseScale: 1 / (36 - 24 * t),
    smoothRadius: Math.max(0, Math.round(7 * (1 - t) - harsh * 3)),
    smoothChance: Math.max(0, 1 - 1.08 * t),
    warp: 3 * t + 26 * harsh,
    // Narrow, deep ridged cuts (px). Sharp ridges keep a water core intact.
    fjordDepth: 4 * t + 32 * harsh,
    fjordFreq: 1 / (22 - 11 * t),
    jagged: 4 * t + 16 * harsh,
    edgeProtect: Math.max(0.15, 1 - 0.85 * t),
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
    islandWobble: 3.2 * relative + 3.8 * harsh,
    harmonicScale: relative + 0.55 * harsh,
    noiseAmpScale: relative + 0.65 * harsh,
    islandMassWarp: 26 * relative + 18 * harsh,
    islandMassBlur: Math.max(1, Math.round(5 * (1.15 - 0.45 * t))),
    fjordScale: relative + 1.0 * harsh,
    biteScale: relative + 1.25 * harsh,
    overhangScale: relative + 0.45 * harsh,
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
