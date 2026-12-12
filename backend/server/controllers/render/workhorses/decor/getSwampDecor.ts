import { DecorItem, Swamp } from "@hexforge/common/interfaces/render/decor";
import colorDictionary from "../../colors/colorDictionary";
import getRandom, { Rng } from "../../utils/getRandom";

export default (rng: Rng, hexIndex: number) => {
    return (swamp: DecorItem[], _: any): DecorItem[] => {
        return [...swamp, getGrassObject(rng, hexIndex)]
    }
}

function getGrassObject(rng: Rng, hexIndex: number): Swamp {
    const size = getRandom(rng, 10, 25);
    const top = getRandom(rng, 32 - (size / 2), 70 + (size / 2));
    const left = getRandom(rng, 32 + (size / 2), 70 + (size / 2))

    const imageIndex = getRandom(rng, 0, 13);

    const isFlipped = getRandom(rng, 0, 1) === 1;

    const colorOptions = [...colorDictionary.lushPlants, ...colorDictionary.plants]
    const color = colorOptions[getRandom(rng, 0, colorOptions.length - 1)];

    return {
        type: 'swamp',
        imageIndex,
        hexIndex,
        size,
        top,
        left,
        color,
        isFlipped
    }
}