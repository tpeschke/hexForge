import { DecorItem, Hill } from "@hexforge/common/interfaces/render/decor";
import getRandom, { Rng } from "../../utils/getRandom";
import shadeColor from "../../colors/shadeColor";

export default (rng: Rng, hexIndex: number, hillColor: string) => {
    return (hills: DecorItem[], _: any): DecorItem[] => {
        return [...hills, getHillObject(rng, hexIndex, hillColor)]
    }
}

export function getHillObject(rng: Rng, hexIndex: number, hillColor: string): Hill {
    const size = getRandom(rng, 25, 45);
    const top = getRandom(rng, 34 - (size / 2), 52 + (size / 2));
    const left = getRandom(rng, 10 + (size / 2), 38 + (size / 2))

    const imageIndex = getRandom(rng, 0, 8);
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