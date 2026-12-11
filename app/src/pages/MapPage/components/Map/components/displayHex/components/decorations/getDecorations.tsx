import { GroundCover } from "@hexforge/common/interfaces/hex";
import { PLAINS, SWAMP, FOREST, LIGHT, HILLS, MOUNTAINS } from "@hexforge/common/interfaces/hexInnards/terrain";
import getRandom, { Rng } from "../../../../../../../../../../backend/server/controllers/render/utils/getRandom";
import { ColorObject } from "@hexforge/common/interfaces/color";
import getForestDecor from "./terrainDecor/getForestDecor";
import getHillsDecor from "./terrainDecor/getHillsDecor";
import getLandmarkDecor from "./terrainDecor/getLandmarkDecor";
import getMountainsDecor from "./terrainDecor/getMountainsDecor";
import getPlainsDecor from "./terrainDecor/getPlainsDecor";
import getSwampDecor from "./terrainDecor/getSwampDecor";


export default (rng: Rng, groundCover: GroundCover, hexIndex: number, neighbors: number[], colorPalette: ColorObject) => {
    const { background, landmark, subtype } = groundCover;
    const { hillColor, mountainColor } = colorPalette

    const startingDecor = landmark ? getLandmarkDecor(rng, landmark, hexIndex) : [] as React.JSX.Element[];

    if (background === PLAINS) {
        return Array.from({ length: getRandom(rng, [0, 0, 0, 1, 1, 1, 2]) }).reduce(getPlainsDecor(rng, hexIndex), startingDecor);
    } else if (background === SWAMP) {
        return Array.from({ length: getRandom(rng, 15, 20) }).reduce(getSwampDecor(rng, hexIndex, neighbors), startingDecor);
    } else if (background === FOREST && subtype === LIGHT) {
        return Array.from({ length: getRandom(rng, 8, 10) }).reduce(getForestDecor(rng, hexIndex, neighbors), startingDecor);
    } else if (background === FOREST) {
        return Array.from({ length: getRandom(rng, 25, 35) }).reduce(getForestDecor(rng, hexIndex, neighbors), startingDecor);
    } else if (background === HILLS) {
        return Array.from({ length: getRandom(rng, 5, 8) }).reduce(getHillsDecor(rng, hexIndex, hillColor), startingDecor);
    } else if (background === MOUNTAINS) {
        return Array.from({ length: getRandom(rng, 2, 3) }).reduce(getMountainsDecor(rng, hexIndex, neighbors, mountainColor), startingDecor);
    }

    return []
}