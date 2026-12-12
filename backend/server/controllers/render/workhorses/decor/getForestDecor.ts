import { DecorItem, Tree } from "@hexforge/common/interfaces/render/decor";
import colorDictionary from "../../colors/colorDictionary";
import getRandom, { Rng } from "../../utils/getRandom";

export default (rng: Rng, hexIndex: number) => {
    return (bushes: DecorItem[], _: any): DecorItem[] => {
        return [...bushes, getTreeObject(rng, hexIndex)]
    }
}

function getTreeObject(rng: Rng, hexIndex: number): Tree {
    const size = getRandom(rng, 20, 30);
    const top = getRandom(rng, 37 - (size), 115 - (size));
    const left = getRandom(rng, 37 - (size / 2), 115 - (size / 2));

    const color = colorDictionary.plants[getRandom(rng, 0, colorDictionary.plants.length - 1)];
    const imageIndex = getRandom(rng, 0, 13);

    const isFlipped = getRandom(rng, 0, 1) === 1;

    return {
        type: 'tree',
        imageIndex,
        hexIndex,
        size,
        top,
        left,
        color,
        isFlipped
    }
}