import colorDictionary from '../../colors/colorDictionary';
import getRandom, { Rng } from '../../utils/getRandom';
import { Bush, DecorItem } from "@hexforge/common/interfaces/render/decor";

export default (rng: Rng, hexIndex: number) => {
    return (bushes: DecorItem[], _: any): DecorItem[] => {
        const mainBush = getBushObject(rng, hexIndex)

        const otherBushes = Array.from({ length: getRandom(rng, [1, 1, 3, 3]) }).map((_, index) => {
                return getBushObject(rng, hexIndex, mainBush.top, mainBush.left)
        })

        return [...bushes, mainBush, ...otherBushes]
    }
}

export function getBushObject(rng: Rng, hexIndex: number, parentTop?: number, parentLeft?: number): Bush {
    const size = parentTop ? getRandom(rng, 15, 20) : getRandom(rng, 25, 30);
    const top = parentTop ? getRandom(rng, parentTop - 10, parentTop + 10) : getRandom(rng, 37 - (size / 2), 115 - (size / 2));
    const left = parentLeft ? getRandom(rng, parentLeft - 10, parentLeft + 10) : getRandom(rng, 37 - (size / 2), 115 - (size / 2));

    const color = colorDictionary.lushPlants[getRandom(rng, 0, colorDictionary.lushPlants.length - 1)];
    const imageIndex = getRandom(rng, 0, 2);

    const isFlipped = getRandom(rng, 0, 1) === 1;

    return {
        type: 'bush',
        imageIndex,
        hexIndex,
        size,
        top,
        left,
        color,
        opacity: Math.random() * (0.75 - 0.5) + 0.5,
        isFlipped
    }
}