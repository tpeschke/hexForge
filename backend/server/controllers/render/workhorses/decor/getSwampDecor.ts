import { DecorItem, Swamp } from "@hexforge/common/interfaces/render/decor";
import colorDictionary from "../../colors/colorDictionary";
import getRandom, { Rng } from "../../utils/getRandom";
import { CenteredPlacementOptions, placeDecor } from "./decorPlacement";

export default (rng: Rng, hexIndex: number, placement?: CenteredPlacementOptions) => {
    return (swamp: DecorItem[], _: any): DecorItem[] => {
        const mainClump = getGrassObject(rng, hexIndex, placement)

        const otherClump = Array.from({
          length: placement?.maxRadius != null
            ? getRandom(rng, [0, 1, 1, 2])
            : getRandom(rng, [1, 2, 2, 3]),
        }).map((_, index) => {
            return getGrassObject(rng, hexIndex, placement, mainClump.top, mainClump.left)
        })
        
        return [...swamp, mainClump, ...otherClump]
    }
}

function getGrassObject(
  rng: Rng,
  hexIndex: number,
  placement?: CenteredPlacementOptions,
  parentClumpTop?: number,
  parentClumpLeft?: number
): Swamp {
    const [sizeMin, sizeMax] = placement?.sizeRange ?? [10, 25];
    const size = getRandom(rng, sizeMin, sizeMax);
    let top: number;
    let left: number;
    if (parentClumpTop != null && parentClumpLeft != null) {
        top = getRandom(rng, parentClumpTop - 7, parentClumpTop + 7);
        left = getRandom(rng, parentClumpLeft - 7, parentClumpLeft + 7);
    } else {
        ({ top, left } = placeDecor(rng, size, placement, {
            topMin: 32 - size / 2,
            topMax: 70 + size / 2,
            leftMin: 32 + size / 2,
            leftMax: 70 + size / 2,
        }));
    }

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
