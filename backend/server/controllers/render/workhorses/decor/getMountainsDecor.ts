import { DecorItem, Mountain } from "@hexforge/common/interfaces/render/decor";
import shadeColor from "../../colors/shadeColor";
import getRandom, { Rng } from "../../utils/getRandom";

export default (rng: Rng, hexIndex: number, mountainColor: string) => {
    return (mountains: DecorItem[], _: any): DecorItem[] => {
        return [...mountains, getMountainObject(rng, hexIndex, mountainColor)]
    }
}

export function getMountainObject(rng: Rng, hexIndex: number, mountainColor: string): Mountain {
    const size = getRandom(rng, 100, 120);
    const top = getRandom(rng, 0, 24);
    const left = getRandom(rng, 15, 90 - size)

    const isFlipped = getRandom(rng, 0, 1) === 1;
    
    const imageIndex = getRandom(rng, 0, 10);
    const color = shadeColor(mountainColor, getRandom(rng, -25, 25))

    return {
        type: 'mountain',
        imageIndex,
        hexIndex,
        size,
        top,
        left,
        color,
        isFlipped
    }
}