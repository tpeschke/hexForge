import { RenderedHex } from "@hexforge/common/interfaces/hex";
import getLandmarkDecor from "./terrainDecor/getLandmarkDecor";
import { Landmark } from "@hexforge/common/interfaces/render/decor";
import { NeighorIndices } from "@hexforge/common/interfaces/map";

export default (hex: RenderedHex, hexIndex: number, neighbors: NeighorIndices) => {
    const { decorations } = hex

    return decorations.map(decor => {
        if (decor.type === 'landmark') {
            const landmark = decor as Landmark
            return getLandmarkDecor(landmark, hexIndex)
        }
    })

    // if (background === PLAINS) {
    //     return Array.from({ length: getRandom(rng, [0, 0, 0, 1, 1, 1, 2]) }).reduce(getPlainsDecor(rng, hexIndex), startingDecor);
    // } else if (background === SWAMP) {
    //     return Array.from({ length: getRandom(rng, 15, 20) }).reduce(getSwampDecor(rng, hexIndex, neighbors), startingDecor);
    // } else if (background === FOREST && subtype === LIGHT) {
    //     return Array.from({ length: getRandom(rng, 8, 10) }).reduce(getForestDecor(rng, hexIndex, neighbors), startingDecor);
    // } else if (background === FOREST) {
    //     return Array.from({ length: getRandom(rng, 25, 35) }).reduce(getForestDecor(rng, hexIndex, neighbors), startingDecor);
    // } else if (background === HILLS) {
    //     return Array.from({ length: getRandom(rng, 5, 8) }).reduce(getHillsDecor(rng, hexIndex, hillColor), startingDecor);
    // } else if (background === MOUNTAINS) {
    //     return Array.from({ length: getRandom(rng, 2, 3) }).reduce(getMountainsDecor(rng, hexIndex, neighbors, mountainColor), startingDecor);
    // }

    return []
}