import { DecorItem, Marsh } from "@hexforge/common/interfaces/render/decor";
import colorDictionary from "../../colors/colorDictionary";
import getRandom, { Rng } from "../../utils/getRandom";
import { CenteredPlacementOptions, placeDecor } from "./decorPlacement";

export default (rng: Rng, hexIndex: number, placement?: CenteredPlacementOptions) => {
    return (marsh: DecorItem[], _: any): DecorItem[] => {
        return [...marsh, getGrassObject(rng, hexIndex, placement)]
    }
}

function getGrassObject(
    rng: Rng,
    hexIndex: number,
    placement?: CenteredPlacementOptions,
): Marsh {
    const [sizeMin, sizeMax] = placement?.sizeRange ?? [10, 15];
    const size = getRandom(rng, sizeMin, sizeMax);
    let top: number;
    let left: number;

    ({ top, left } = placeDecor(rng, size, placement, {
        topMin: 32 - size,
        topMax: 70,
        leftMin: 34,
        leftMax: 70 + size,
    }));

    const imageIndex = getRandom(rng, 0, 3);

    const isFlipped = getRandom(rng, 0, 1) === 1;

    const colorOptions = [...colorDictionary.lushPlants, ...colorDictionary.plants]
    const color = colorOptions[getRandom(rng, 0, colorOptions.length - 1)];

    return {
        type: 'marsh',
        imageIndex,
        hexIndex,
        size,
        top,
        left,
        color,
        isFlipped
    }
}
