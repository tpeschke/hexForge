import { DecorItem, Swamp } from "@hexforge/common/interfaces/render/decor";
import colorDictionary from "../../colors/colorDictionary";
import getRandom, { Rng } from "../../utils/getRandom";

export default (rng: Rng, hexIndex: number) => {
    return (swamp: DecorItem[], _: any): DecorItem[] => {
        const mainClump = getGrassObject(rng, hexIndex)

        const otherClump = Array.from({ length: getRandom(rng, [1, 1, 2]) }).map((_, index) => {
            return getGrassObject(rng, `${hexIndex}-${index}`, mainClump.top, mainClump.left)
        })
        
        return [...swamp, mainClump, ...otherClump]
    }
}

function getGrassObject(rng: Rng, hexIndex: number | string, parentClumpTop?: number, parentClumpLeft?: number): Swamp {
    const size = getRandom(rng, 10, 25);
    const top = parentClumpTop ? getRandom(rng, parentClumpTop - 7, parentClumpTop + 7) : getRandom(rng, 32 - (size / 2), 70 + (size / 2));
    const left = parentClumpLeft ? getRandom(rng, parentClumpLeft - 7, parentClumpLeft + 7) : getRandom(rng, 32 + (size / 2), 70 + (size / 2));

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