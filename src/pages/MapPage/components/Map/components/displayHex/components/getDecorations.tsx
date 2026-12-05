import type { GroundCover } from "../../../../../interfaces/HexInfo";
import getRandom, { getRandomWeighted } from "../../../../../utilities/getRandom";
import getForestDecor from "./decorations/getForestDecor";
import getLandmarkDecor from "./decorations/getLandmarkDecor";
import getPlainsDecor from "./decorations/getPlainsDecor";

export default (groundCover: GroundCover, hexIndex: number) => {
    const { background, landmark } = groundCover;

    const startingDecor = landmark ? getLandmarkDecor(hexIndex) : [] as React.JSX.Element[];

    if (background === "plains") {
        return Array.from({ length: getRandomWeighted([0, 0, 0, 1, 1, 1, 2]) }).reduce(getPlainsDecor(hexIndex), startingDecor);
    } else if (background === "forest") {
        return Array.from({ length: getRandom(3, 5) }).reduce(getForestDecor(hexIndex), startingDecor);
    }

    return []
}