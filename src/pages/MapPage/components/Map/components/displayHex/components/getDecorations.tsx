import type { GroundCover } from "../../../../../interfaces/HexInfo";
import getRandom, { getRandomWeighted } from "../../../../../utilities/getRandom";
import getForestDecor from "./decorations/getForestDecor";
import getLandmarkDecor from "./decorations/getLandmarkDecor";
import getPlainsDecor from "./decorations/getPlainsDecor";

export default (groundCover: GroundCover, hexIndex: number) => {
    const { background, landmark, subtype } = groundCover;

    const startingDecor = landmark ? getLandmarkDecor(landmark, hexIndex) : [] as React.JSX.Element[];

    if (background === "plains") {
        return Array.from({ length: getRandomWeighted([0, 0, 0, 1, 1, 1, 2]) }).reduce(getPlainsDecor(hexIndex), startingDecor);
    } else if (background === "forest" && subtype === 'light') {
        return Array.from({ length: getRandom(5, 8) }).reduce(getForestDecor(hexIndex, [0]), startingDecor);
    } else if (background === "forest") {
        return Array.from({ length: getRandom(15, 20) }).reduce(getForestDecor(hexIndex, [1, 2]), startingDecor);
    }

    return []
}