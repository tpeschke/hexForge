import { RenderedHex } from "@hexforge/common/interfaces/hex";
import getLandmarkDecor from "./terrainDecor/getLandmarkDecor";
import { Bush, Swamp, Landmark, Tree, Hill } from "@hexforge/common/interfaces/render/decor";
import getBushDecor from "./terrainDecor/getBushDecor";
import getSwampDecor from "./terrainDecor/getSwampDecor";
import getForestDecor from "./terrainDecor/getForestDecor";
import getHillsDecor from "./terrainDecor/getHillsDecor";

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
        } else if (decor.type === 'tree') {
            const tree = decor as Tree
            return getForestDecor(tree, hexIndex, index, neighbors)
        } else if (decor.type === 'hill') {
            const hill = decor as Hill
            return getHillsDecor(hill, hexIndex, index, neighbors)
        }
    })

    // } else if (background === MOUNTAINS) {
    //     return Array.from({ length: getRandom(rng, 2, 3) }).reduce(getMountainsDecor(rng, hexIndex, neighbors, mountainColor), startingDecor);
    // }

    return []
}