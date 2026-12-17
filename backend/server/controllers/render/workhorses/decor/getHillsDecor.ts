import { DecorItem, Hill } from "@hexforge/common/interfaces/render/decor";
import getRandom, { Rng } from "../../utils/getRandom";
import shadeColor from "../../colors/shadeColor";
import { CenteredPlacementOptions, placeDecor } from "./decorPlacement";

export default (
  rng: Rng,
  hexIndex: number,
  hillColor: string,
  placement?: CenteredPlacementOptions
) => {
    return (hills: DecorItem[], _: any): DecorItem[] => {
        return [...hills, getHillObject(rng, hexIndex, hillColor, placement)]
    }
}

export function getHillObject(
  rng: Rng,
  hexIndex: number,
  hillColor: string,
  placement?: CenteredPlacementOptions
): Hill {
    const [sizeMin, sizeMax] = placement?.sizeRange ?? [25, 45];
    const size = getRandom(rng, sizeMin, sizeMax);
    const { top, left } = placeDecor(rng, size, placement, {
        topMin: 34 - size / 2,
        topMax: 52 + size / 2,
        leftMin: 10 + size / 2,
        leftMax: 38 + size / 2,
    });

    const imageIndex = getRandom(rng, 0, 3);
    const color = shadeColor(hillColor, getRandom(rng, -35, -10))

    const isFlipped = getRandom(rng, 0, 1) === 1;

    return {
        type: 'hill',
        imageIndex,
        hexIndex,
        size,
        top,
        left,
        isFlipped,
        color
    }
}
