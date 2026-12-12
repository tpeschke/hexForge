import { RenderedHex } from "@hexforge/common/interfaces/hex";
import getLandmarkDecor from "./terrainDecor/getLandmarkDecor";
import { Bush, Swamp, Landmark } from "@hexforge/common/interfaces/render/decor";
import getBushDecor from "./terrainDecor/getBushDecor";
import getSwampDecor from "./terrainDecor/getSwampDecor";

export default (hex: RenderedHex, hexIndex: number) => {
    const { decorations, neighbors } = hex

    return decorations.map((decor, index) => {
        if (decor.type === 'landmark') {
            const landmark = decor as Landmark
            return getLandmarkDecor(landmark, hexIndex)
        } else if (decor.type === 'bush') {
            const bush = decor as Bush
            return getBushDecor(bush, hexIndex, index)
        } else if (decor.type === 'swamp') {
            const bush = decor as Swamp
            return getSwampDecor(bush, hexIndex, index, neighbors)
        }
    })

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