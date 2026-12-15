import colorDictionary from '../../colors/colorDictionary';
import getRandom, { Rng } from '../../utils/getRandom';
import { Bush, DecorItem } from "@hexforge/common/interfaces/render/decor";

/** Small bushes clustered near the hex centre, so they sit on the carved island. */
export default (rng: Rng, hexIndex: number) => {
    return (bushes: DecorItem[], _: any): DecorItem[] => {
        return [...bushes, getIslandBush(rng, hexIndex)]
    }
}

export function getIslandBush(rng: Rng, hexIndex: number): Bush {
    const size = getRandom(rng, 26, 36);
    const top = getRandom(rng, 58 - (size / 2), 78 - (size / 2));
    const left = getRandom(rng, 58 - (size / 2), 82 - (size / 2));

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
