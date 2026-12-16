import { GroundCover } from "@hexforge/common/interfaces/hex";
import getRandom, { Rng } from "../utils/getRandom";
import { ColorObject } from "@hexforge/common/interfaces/color";
import getLandmarkDecor from "./decor/getLandmarkDecor";
import { DecorItem } from "@hexforge/common/interfaces/render/decor";
import { ARCHIPELAGO, FOREST, HILLS, ISLAND, ISLANDS, LIGHT, MOUNTAINS, PLAINS, SWAMP, WATER } from "@hexforge/common/interfaces/hexInnards/terrain";
import getPlainsDecor from "./decor/getPlainsDecor";
import getSwampDecor from "./decor/getSwampDecor";
import getForestDecor from "./decor/getForestDecor";
import getHillsDecor from "./decor/getHillsDecor";
import getIslandDecor from "./decor/getIslandDecor";

export default (rng: Rng, groundCover: GroundCover, hexIndex: number, colorPalette: ColorObject) => {
    const { landmark, background, subtype } = groundCover;
    const { hillColor } = colorPalette

    const startingDecor = landmark ? getLandmarkDecor(rng, landmark, hexIndex) : [] as DecorItem[];

    if (background === WATER && subtype === ISLAND) {
        // Often bare: single-hex land is small, and oversized rolls are dropped.
        return Array.from({ length: getRandom(rng, [0, 0, 1, 1, 1, 2]) }).reduce(
            getIslandDecor(rng, hexIndex, { shape: 'island' }),
            startingDecor
        );
    } else if (background === WATER && subtype === ISLANDS) {
        // Larger landmass → a few more bushes, kept near the chain spine.
        return Array.from({ length: getRandom(rng, [1, 2, 2, 3, 3, 4]) }).reduce(
            getIslandDecor(rng, hexIndex, { shape: 'chain' }),
            startingDecor
        );
    } else if (background === WATER && subtype === ARCHIPELAGO) {
        // Sparse / often empty — islets are tiny and unfit rolls are skipped.
        return Array.from({ length: getRandom(rng, [0, 0, 0, 1, 1, 2]) }).reduce(
            getIslandDecor(rng, hexIndex, { shape: 'archipelago' }),
            startingDecor
        );
    } else if (background === PLAINS) {
        return Array.from({ length: getRandom(rng, [0, 0, 0, 1, 1, 1, 2]) }).reduce(getPlainsDecor(rng, hexIndex), startingDecor);
    } else if (background === SWAMP) {
        return Array.from({ length: getRandom(rng, 8, 12) }).reduce(getSwampDecor(rng, hexIndex), startingDecor);
    } else if (background === FOREST && subtype === LIGHT) {
        return Array.from({ length: getRandom(rng, 8, 10) }).reduce(getForestDecor(rng, hexIndex, [1, 1, 2, 2, 3, 3, 4]), startingDecor);
    } else if (background === FOREST) {
        return Array.from({ length: getRandom(rng, 30, 35) }).reduce(getForestDecor(rng, hexIndex, [0, 1, 1, 2]), startingDecor);
    } else if (background === HILLS) {
        return Array.from({ length: getRandom(rng, 5, 8) }).reduce(getHillsDecor(rng, hexIndex, hillColor), startingDecor);
    } else if (background === MOUNTAINS) {
        // Mountain ridges are drawn as paths, not decorations.
        return startingDecor;
    }

    return startingDecor
}