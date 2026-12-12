import colorDictionary from '../../colors/colorDictionary';
import getRandom, { Rng } from '../../utils/getRandom';
import '../Decor.css'
import { Bush, DecorItem } from "@hexforge/common/interfaces/render/decor";

export default (rng: Rng, hexIndex: number) => {
    return (bushes: DecorItem[], _: any): DecorItem[] => {
        return [...bushes, getBushObject(rng, hexIndex)]
    }
}

export function getBushObject(rng: Rng, hexIndex: number): Bush {
    const size = getRandom(rng, 40, 50);
    const top = getRandom(rng, 37 - (size / 2), 115 - (size / 2));
    const left = getRandom(rng, 37 - (size / 2), 115 - (size / 2));

    const color = colorDictionary.plants[getRandom(rng, 0, colorDictionary.plants.length - 1)];
    const imageIndex = getRandom(rng, 0, 16);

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