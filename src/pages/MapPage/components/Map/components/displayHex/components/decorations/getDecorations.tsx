import type { GroundCover } from "../../../../../../interfaces/HexInfo";
import { PLAINS, FOREST, LIGHT, HILLS, MOUNTAINS } from "../../../../../../interfaces/HexInterfaces/terrain";
import getRandom, { getRandomWeighted } from "../../../../../../utilities/getRandom";
import getForestDecor from "./getForestDecor";
import getHillsDecor from "./getHillsDecor";
import getLandmarkDecor from "./getLandmarkDecor";
import getMountainsDecor from "./getMountainsDecor";
import getPlainsDecor from "./getPlainsDecor";


export default (groundCover: GroundCover, hexIndex: number, neighbors: number[], mountainColor: string, hillColor: string) => {
    const { background, landmark, subtype } = groundCover;

    const startingDecor = landmark ? getLandmarkDecor(landmark, hexIndex) : [] as React.JSX.Element[];

    if (background === PLAINS) {
        return Array.from({ length: getRandomWeighted([0, 0, 0, 1, 1, 1, 2]) }).reduce(getPlainsDecor(hexIndex), startingDecor);
    } else if (background === FOREST && subtype === LIGHT) {
        return Array.from({ length: getRandom(8, 10) }).reduce(getForestDecor(hexIndex, neighbors), startingDecor);
    } else if (background === FOREST) {
        return Array.from({ length: getRandom(25, 35) }).reduce(getForestDecor(hexIndex, neighbors), startingDecor);
    } else if (background === HILLS) {
        return Array.from({ length: getRandom(8, 10) }).reduce(getHillsDecor(hexIndex, hillColor), startingDecor);
    } else if (background === MOUNTAINS) {
        return Array.from({ length: getRandom(8, 10) }).reduce(getMountainsDecor(hexIndex, neighbors, mountainColor), startingDecor);
    }

    return []
}