import getRandom, { Rng } from "../../utils/getRandom";

/** Display-hex decor centre in the 140×133 square. */
export const DECOR_CENTER = { x: 70, y: 66 };

export type CenteredPlacementOptions = {
  /** Max distance from decor centre; omit for full-hex scatter. */
  maxRadius?: number;
  /** Optional size clamp when placing on small island land. */
  sizeRange?: [number, number];
};

/**
 * Place a decor item either with full-hex scatter or near the hex centre
 * (for island land so sprites stay over the carved mass, not open water).
 */
export function placeDecor(
  rng: Rng,
  size: number,
  options: CenteredPlacementOptions | undefined,
  fullHex: { topMin: number; topMax: number; leftMin: number; leftMax: number }
): { top: number; left: number } {
  if (options?.maxRadius == null) {
    return {
      top: getRandom(rng, fullHex.topMin, fullHex.topMax),
      left: getRandom(rng, fullHex.leftMin, fullHex.leftMax),
    };
  }

  const radius = getRandom(rng, 0, options.maxRadius);
  const angle = getRandom(rng, 0, 628) / 100;
  return {
    top: DECOR_CENTER.y + Math.sin(angle) * radius - size / 2,
    left: DECOR_CENTER.x + Math.cos(angle) * radius - size / 2,
  };
}
