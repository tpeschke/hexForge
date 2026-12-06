import type { GroundCover } from "../../../../../interfaces/HexInfo";
import { FOREST, HILLS, LIGHT, MOUNTAINS, PLAINS } from "../../../../../interfaces/HexInterfaces/terrain";
import getRandom, { getRandomWeighted } from "../../../../../utilities/getRandom";
import getForestDecor from "./decorations/getForestDecor";
import getHillsDecor from "./decorations/getHillsDecor";
import getLandmarkDecor from "./decorations/getLandmarkDecor";
import getMountainsDecor from "./decorations/getMountainsDecor";
import getPlainsDecor from "./decorations/getPlainsDecor";

export default (groundCover: GroundCover, hexIndex: number) => {
    const { background, landmark, subtype } = groundCover;

    const startingDecor = landmark ? getLandmarkDecor(landmark, hexIndex) : [] as React.JSX.Element[];

    if (background === PLAINS) {
        return Array.from({ length: getRandomWeighted([0, 0, 0, 1, 1, 1, 2]) }).reduce(getPlainsDecor(hexIndex), startingDecor);
    } else if (background === FOREST && subtype === LIGHT) {
        return Array.from({ length: getRandom(5, 8) }).reduce(getForestDecor(hexIndex, [0]), startingDecor);
    } else if (background === FOREST) {
        return Array.from({ length: getRandom(15, 20) }).reduce(getForestDecor(hexIndex, [1, 2]), startingDecor);
    } else if (background === HILLS) {
        return Array.from({ length: getRandom(8, 10) }).reduce(getHillsDecor(hexIndex), startingDecor);
    } else if (background === MOUNTAINS) {
        return Array.from({ length: getRandom(8, 10) }).reduce(getMountainsDecor(hexIndex), startingDecor);
    }

    return []
}