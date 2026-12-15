import colorDictionary from '../../colors/colorDictionary';
import getRandom, { Rng } from '../../utils/getRandom';
import { Bush, DecorItem } from "@hexforge/common/interfaces/render/decor";

export interface IslandDecorOptions {
  /** Multi-hex island chain: skip satellite bias, spread a bit farther on the mass. */
  chain?: boolean;
}

/**
 * Bushes for island hexes: mostly on the main mass (centre), with a chance
 * to sit farther out on a valence / satellite islet (single islands only).
 */
export default (rng: Rng, hexIndex: number, options: IslandDecorOptions = {}) => {
    return (bushes: DecorItem[], _: any): DecorItem[] => {
        return [...bushes, getIslandBush(rng, hexIndex, options)]
    }
}

export function getIslandBush(rng: Rng, hexIndex: number, options: IslandDecorOptions = {}): Bush {
    const onSatellite =
        !options.chain &&
        getRandom(rng, 0, 1) === 1 &&
        getRandom(rng, 0, 2) === 0;
    const size = onSatellite
        ? getRandom(rng, 18, 26)
        : options.chain
            ? getRandom(rng, 28, 40)
            : getRandom(rng, 26, 36);

    // Display hex centre is ~70,66 in the 140×133 decor square.
    const radius = onSatellite
        ? getRandom(rng, 14, 22)
        : options.chain
            ? getRandom(rng, 0, 14)
            : getRandom(rng, 0, 8);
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
