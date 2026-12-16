import colorDictionary from '../../colors/colorDictionary';
import getRandom, { Rng } from '../../utils/getRandom';
import { Bush, DecorItem } from "@hexforge/common/interfaces/render/decor";

export type IslandDecorShape = 'island' | 'chain' | 'archipelago';

export interface IslandDecorOptions {
  /**
   * Land shape that drives bush size / placement.
   * Defaults to single-hex `island`.
   */
  shape?: IslandDecorShape;
  /** @deprecated Prefer `shape: 'chain'`. */
  chain?: boolean;
}

/** Max distance from hex centre a bush edge may reach (decor-square px). */
const SAFE_EXTENT: Record<IslandDecorShape, number> = {
  // Single-hex blob ≈ radius 10.5 with wobble — stay well inside.
  island: 7,
  // Large Island fills more of the hex; still keep clear of shore water.
  chain: 14,
  // Archipelago islets are small and sparse.
  archipelago: 6,
};

function resolveShape(options: IslandDecorOptions): IslandDecorShape {
  if (options.shape) return options.shape;
  if (options.chain) return 'chain';
  return 'island';
}

/**
 * Bushes for island hexes, centred on the carved land mass.
 *
 * Sprites that would reach past {@link SAFE_EXTENT} are skipped — bare land
 * beats bushes floating in the water.
 */
export default (rng: Rng, hexIndex: number, options: IslandDecorOptions = {}) => {
    return (bushes: DecorItem[], _: any): DecorItem[] => {
        const bush = tryIslandBush(rng, hexIndex, options);
        return bush ? [...bushes, bush] : bushes;
    }
}

/** @returns null when the roll would spill past the safe land extent. */
export function tryIslandBush(rng: Rng, hexIndex: number, options: IslandDecorOptions = {}): Bush | null {
    const shape = resolveShape(options);
    const safe = SAFE_EXTENT[shape];

    const size =
        shape === 'chain'
            ? getRandom(rng, 16, 26)
            : getRandom(rng, 8, 12);

    const radius =
        shape === 'chain'
            ? getRandom(rng, 0, 8)
            : shape === 'archipelago'
                ? getRandom(rng, 0, 2)
                : getRandom(rng, 0, 1);

    // No room for this roll — leave the land bare.
    if (radius + size / 2 > safe) {
        return null;
    }

    const angle = getRandom(rng, 0, 628) / 100;
    const left = 70 + Math.cos(angle) * radius - size / 2;
    const top = 66 + Math.sin(angle) * radius - size / 2;

    return makeBush(rng, hexIndex, size, top, left);
}

function makeBush(rng: Rng, hexIndex: number, size: number, top: number, left: number): Bush {
    const color = colorDictionary.plants[getRandom(rng, 0, colorDictionary.plants.length - 1)];
    const imageIndex = getRandom(rng, 0, 15);
    const isFlipped = getRandom(rng, 0, 1) === 1;

    return {
        type: 'bush',
        imageIndex,
        hexIndex,
        size,
        top,
        left,
        color,
        isFlipped
    }
}
