import { RenderedHex } from "@hexforge/common/interfaces/hex";
import getLandmarkDecor from "./terrainDecor/getLandmarkDecor";
import { Bush, Marsh, Landmark, Tree, Hill, LongGrass, BushBig, Boulder, Puddle } from "@hexforge/common/interfaces/render/decor";
import getBushDecor from "./terrainDecor/getBushDecor";
import getMarshDecor from "./terrainDecor/getMarshDecor";
import getForestDecor from "./terrainDecor/getForestDecor";
import getHillsDecor from "./terrainDecor/getHillsDecor";
import getLongGrassDecor from "./terrainDecor/getLongGrassDecor";
import getBigBush from "./terrainDecor/getBigBush";
import getBoulder from "./terrainDecor/getBoulder";
import getPuddleDecor from "./terrainDecor/getPuddleDecor";

export default (hex: RenderedHex, hexIndex: number) => {
    const { decorations, neighbors } = hex

    // Mountain ridges are drawn by DisplayPath, not decorations.
    return decorations.map((decor, index) => {
        if (decor.type === 'landmark') {
            const landmark = decor as Landmark
            return getLandmarkDecor(landmark, hexIndex)
        } else if (decor.type === 'bush') {
            const bush = decor as Bush
            return getBushDecor(bush, hexIndex, index, neighbors)
        } else if (decor.type === 'bigBush') {
            const bush = decor as BushBig
            return getBigBush(bush, hexIndex, index, neighbors)
        } else if (decor.type === 'boulder') {
            const boulder = decor as Boulder
            return getBoulder(boulder, hexIndex, index, neighbors)
        } else if (decor.type === 'marsh') {
            const bush = decor as Marsh
            return getMarshDecor(bush, hexIndex, index, neighbors)
        } else if (decor.type === 'puddle') {
            const puddle = decor as Puddle
            return getPuddleDecor(puddle, hexIndex, index, neighbors)
        } else if (decor.type === 'tree') {
            const tree = decor as Tree
            return getForestDecor(tree, hexIndex, index, neighbors)
        } else if (decor.type === 'hill') {
            const hill = decor as Hill
            return getHillsDecor(hill, hexIndex, index, neighbors)
        } else if (decor.type === 'longGrass') {
            const longGrass = decor as LongGrass
            return getLongGrassDecor(longGrass, hexIndex, index, neighbors)
        }
    })
}
