import type { GroundCover } from "../../../../../../interfaces/HexInfo";
import { PLAINS, FOREST, LIGHT, HILLS, MOUNTAINS, SWAMP } from "../../../../../../interfaces/HexInterfaces/terrain";
import getRandom, { getRandomWeighted } from "../../../../../../utilities/getRandom";
import type { ColorObject } from "../interfaces/color";
import getForestDecor from "./terrainDecor/getForestDecor";
import getHillsDecor from "./terrainDecor/getHillsDecor";
import getLandmarkDecor from "./terrainDecor/getLandmarkDecor";
import getMountainsDecor from "./terrainDecor/getMountainsDecor";
import getPlainsDecor from "./terrainDecor/getPlainsDecor";
import getSwampDecor from "./terrainDecor/getSwampDecor";


export default (groundCover: GroundCover, hexIndex: number, neighbors: number[], colorPalette: ColorObject) => {
    const { background, landmark, subtype } = groundCover;
    const { swampWaterColor, hillColor, mountainColor } = colorPalette

    const startingDecor = landmark ? getLandmarkDecor(landmark, hexIndex) : [] as React.JSX.Element[];

    if (background === PLAINS) {
        return Array.from({ length: getRandomWeighted([0, 0, 0, 1, 1, 1, 2]) }).reduce(getPlainsDecor(hexIndex), startingDecor);
    } else if (background === SWAMP) {
        return Array.from({ length: getRandom(15, 20) }).reduce(getSwampDecor(hexIndex, neighbors, swampWaterColor), startingDecor);
    } else if (background === FOREST && subtype === LIGHT) {
        return Array.from({ length: getRandom(8, 10) }).reduce(getForestDecor(hexIndex, neighbors), startingDecor);
    } else if (background === FOREST) {
        return Array.from({ length: getRandom(25, 35) }).reduce(getForestDecor(hexIndex, neighbors), startingDecor);
    } else if (background === HILLS) {
        return Array.from({ length: getRandom(5, 8) }).reduce(getHillsDecor(hexIndex, hillColor), startingDecor);
    } else if (background === MOUNTAINS) {
        return Array.from({ length: getRandom(8, 10) }).reduce(getMountainsDecor(hexIndex, neighbors, mountainColor), startingDecor);
    }

    return []
}