import colorDictionary from '../../colors/colorDictionary';
import getRandom, { Rng } from '../../utils/getRandom';
import { Bush, DecorItem } from "@hexforge/common/interfaces/render/decor";

export interface IslandDecorOptions {
  /** Multi-hex Large Island / Archipelago: larger placement radius. */
  chain?: boolean;
}

/**
 * Bushes for island hexes, centred on the carved land mass.
 *
 * Single-hex islands carve a ~10.5px land blob (see lakeGeometry islandRadius),
 * so sprites are smaller and stay near centre. Satellite islets on those hexes
 * are too small for a readable bush, so only Large Island / Archipelago use
 * satellite placement with larger chain sizing.
 */
export default (rng: Rng, hexIndex: number, options: IslandDecorOptions = {}) => {
    return (bushes: DecorItem[], _: any): DecorItem[] => {
        return [...bushes, getIslandBush(rng, hexIndex, options)]
    }
}

export function getIslandBush(rng: Rng, hexIndex: number, options: IslandDecorOptions = {}): Bush {
    // Single-hex satellite islets are only ~3–5px across — too small for a
    // readable bush. Only chain masses get satellite placement.
    const onSatellite =
        !!options.chain &&
        getRandom(rng, 0, 1) === 1 &&
        getRandom(rng, 0, 2) === 0;

    // Single-hex land ≈ diameter 21. Keep size/2 + radius well inside that
    // so bushes read as scrub on the mass, not covering most of it.
    const size = onSatellite
        ? getRandom(rng, 18, 26)
        : options.chain
            ? getRandom(rng, 28, 40)
            : getRandom(rng, 11, 15);

    // Display hex centre is ~70,66 in the 140×133 decor square.
    const radius = onSatellite
        ? getRandom(rng, 14, 22)
        : options.chain
            ? getRandom(rng, 0, 14)
            : getRandom(rng, 0, 2);
    const angle = getRandom(rng, 0, 628) / 100;
    const left = 70 + Math.cos(angle) * radius - size / 2;
    const top = 66 + Math.sin(angle) * radius - size / 2;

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
