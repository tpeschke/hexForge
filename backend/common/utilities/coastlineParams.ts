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
  /**
   * How hard noise is faded near the land edge (1 = old protected shore,
   * lower = jaggedness reaches closer to the boundary).
   */
  edgeProtect: number;
  /** How far water may spill past a shore edge into neighbouring hexes (px). */
  creepOut: number;
  /**
   * 0–1 strength of hierarchical fjord placement (depth tiers up to one hex).
   * 0 at roughness 1, 1 at roughness 10.
   */
  fjordStrength: number;
  /** Amplitude of the fractal edge pattern applied after major cuts (px). */
  fractalAmp: number;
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
 * 1 ≈ straight inset, 5 ≈ historical default, 10 ≈ deep hierarchical fjords.
 */
export function lakeCoastParams(
  roughness: number = DEFAULT_COASTLINE
): LakeCoastParams {
  const t = coastlineAmount(roughness);
  // Ease-in so mid stays near the old look; 8–10 ramp hard.
  const harsh = Math.pow(t, 2.2);
  return {
    // Broad wobble stays mild — drama comes from hierarchical fjords + fractal.
    wobble: 34 * t * (1 - 0.45 * harsh),
    noiseScale: 1 / (36 - 20 * t),
    smoothRadius: Math.max(0, Math.round(7 * (1 - t) - harsh * 3)),
    smoothChance: Math.max(0, 1 - 1.08 * t),
    warp: 2.5 * t + 8 * harsh,
    edgeProtect: Math.max(0.45, 1 - 0.45 * t),
    // Spill room for deep cuts that reach neighboring hexes.
    creepOut: 4 * t + 48 * harsh,
    fjordStrength: t,
    // Fractal fill between the structured cuts — chunky scallops (not needles).
    fractalAmp: 4 * t + 20 * harsh,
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
