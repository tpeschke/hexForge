import { DecorItem, Mountain } from "@hexforge/common/interfaces/render/decor";
import shadeColor from "../../colors/shadeColor";
import getRandom, { Rng } from "../../utils/getRandom";

export default (rng: Rng, hexIndex: number, mountainColor: string) => {
    return (mountains: DecorItem[], _: any): DecorItem[] => {
        const mainMountain = getMountainObject(rng, hexIndex, mountainColor)

        const lessMountains = Array.from({ length: getRandom(rng, 5, 8) }).map((_, index) => {
            return getMountainObject(rng, hexIndex, mountainColor, true)
        })
        return [...mountains, mainMountain, ...lessMountains]
    }
}

export function getMountainObject(rng: Rng, hexIndex: number, mountainColor: string, lesserMountan: boolean = false): Mountain {
    const size = lesserMountan ? getRandom(rng, 50, 75) : getRandom(rng, 80, 100);
    const top = lesserMountan ? getRandom(rng, 0, 74) : 0
    const left = lesserMountan ? getRandom(rng, 5, 74 - (size / 3)) : (size / 3) + getRandom(rng, -5, 15)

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
        isFlipped,
        isRemovable: lesserMountan
    }
}