import { GroundCover } from "@hexforge/common/interfaces/hex";
import getRandom, { Rng } from "../utils/getRandom";
import { ColorObject } from "@hexforge/common/interfaces/color";
import getLandmarkDecor from "./decor/getLandmarkDecor";
import { DecorItem } from "@hexforge/common/interfaces/render/decor";
import { isLakeLandmark } from "@hexforge/common/interfaces/hexInnards/landmarks";
import {
  ARCHIPELAGO,
  FOREST,
  HILLS,
  ISLANDS,
  IslandLandCover,
  LIGHT,
  MOUNTAINS,
  PLAINS,
  MARSH,
  WATER,
  WaterVariations,
  isWaterIslandSubtype,
  EVERGREEN,
  MIXED,
} from "@hexforge/common/interfaces/hexInnards/terrain";
import getPlainsDecor from "./decor/getPlainsDecor";
import getForestDecor from "./decor/forests/getForestDecor";
import getHillsDecor from "./decor/hills/getHillsDecor";
import getIslandDecor, { IslandDecorShape } from "./decor/getIslandDecor";
import { CenteredPlacementOptions } from "./decor/decorPlacement";
import getMarshDecor from "./decor/getMarshDecor";
import getHillsForestedDecor from "./decor/hills/getHillsForestedDecor";

type IslandShape = WaterVariations;

function islandPlacement(shape: IslandShape): CenteredPlacementOptions {
  if (shape === ISLANDS) {
    // Full-hex scatter — DisplayHex hides sprites that land on water via
    // hex-water collision. No maxRadius so trees aren't hex-centre clumps.
    return { sizeRange: [18, 28] };
  }
  if (shape === ARCHIPELAGO) {
    return { maxRadius: 10, sizeRange: [14, 22] };
  }
  // Single-hex island blob is ~radius 10.5 — keep sprites inside the land.
  return { maxRadius: 5, sizeRange: [12, 18] };
}

function islandDecorShape(shape: IslandShape): IslandDecorShape {
  if (shape === ISLANDS) return "chain";
  if (shape === ARCHIPELAGO) return "archipelago";
  return "island";
}

function decorateIslandLand(
  rng: Rng,
  hexIndex: number,
  colorPalette: ColorObject,
  startingDecor: DecorItem[],
  shape: IslandShape,
  cover: IslandLandCover | undefined
): DecorItem[] {
  const background = cover?.background ?? PLAINS;
  const placement = islandPlacement(shape);
  const decorShape = islandDecorShape(shape);

  if (background === FOREST) {
    const forestLight = cover?.subtype === LIGHT;
    // Large Island overplants a bit — water-collision hides shore spill.
    const length =
      shape === ISLANDS
        ? getRandom(rng, forestLight ? [8, 9, 10, 11] : [14, 16, 18, 20])
        : shape === ARCHIPELAGO
          ? getRandom(rng, forestLight ? [1, 1, 2, 2] : [1, 2, 2, 3])
          : getRandom(rng, forestLight ? [1, 1, 2] : [1, 2, 2, 3]);
    const support = forestLight ? [1, 1, 2] : [0, 1, 1, 2];
    return Array.from({ length }).reduce(
      getForestDecor(rng, hexIndex, support, FOREST, placement),
      startingDecor
    );
  }

  if (background === HILLS) {
    const length =
      shape === ISLANDS
        ? getRandom(rng, [5, 6, 7, 8])
        : shape === ARCHIPELAGO
          ? getRandom(rng, [1, 1, 2, 2])
          : getRandom(rng, [2, 2, 3, 3]);
    return Array.from({ length }).reduce(
      getHillsDecor(rng, hexIndex, colorPalette.hillColor, {
        ...placement,
        sizeRange: [20, 32],
      }),
      startingDecor
    );
  }

  if (background === MARSH) {
    const length =
      shape === ISLANDS
        ? getRandom(rng, [3, 4, 4, 5])
        : shape === ARCHIPELAGO
          ? getRandom(rng, [1, 1, 2])
          : getRandom(rng, [2, 2, 3]);
    return Array.from({ length }).reduce(
      getMarshDecor(rng, hexIndex, placement),
      startingDecor
    );
  }

  if (background === MOUNTAINS) {
    // Mountain ridges are path-planned on full mountain hexes; island mountains
    // are paint-marker tint only (no ridge mesh on water subtypes).
    return startingDecor;
  }

  // Default plains-like island bushes (counts match bare-island main).
  return Array.from({
    length:
      shape === ISLANDS
        ? getRandom(rng, [1, 2, 2, 3, 3, 4])
        : shape === ARCHIPELAGO
          ? getRandom(rng, [0, 0, 0, 1, 1, 2])
          : getRandom(rng, [0, 0, 1, 1, 1, 2]),
  }).reduce(getIslandDecor(rng, hexIndex, { shape: decorShape }), startingDecor);
}

export default async (rng: Rng, groundCover: GroundCover, hexIndex: number, colorPalette: ColorObject): Promise<DecorItem[]> => {
  return new Promise(resolve => {
    const { landmark, background, subtype, islandTerrain } = groundCover;
    const { hillColor } = colorPalette

    // Lake / Lakes are carved as water, not sprite landmarks.
    const startingDecor =
      landmark && !isLakeLandmark(landmark)
        ? getLandmarkDecor(rng, landmark, hexIndex)
        : ([] as DecorItem[]);

    if (background === WATER && isWaterIslandSubtype(subtype)) {
      resolve(decorateIslandLand(
        rng,
        hexIndex,
        colorPalette,
        startingDecor,
        subtype,
        islandTerrain
      ));
    } else if (background === PLAINS) {
      resolve(Array.from({ length: getRandom(rng, [0, 1, 1, 1, 2]) }).reduce(getPlainsDecor(rng, hexIndex), startingDecor));
    } else if (background === MARSH) {
      resolve(Array.from({ length: getRandom(rng, 8, 10) }).reduce(getMarshDecor(rng, hexIndex), startingDecor));
    } else if (background === FOREST && subtype === LIGHT) {
      resolve(Array.from({ length: getRandom(rng, 8, 10) }).reduce(getForestDecor(rng, hexIndex, [1, 1, 2, 2, 3, 3, 4], FOREST), startingDecor));
    } else if (background === FOREST) {
      resolve(Array.from({ length: getRandom(rng, 30, 35) }).reduce(getForestDecor(rng, hexIndex, [0, 1, 1, 2], FOREST), startingDecor));
    } else if (background === EVERGREEN && subtype === LIGHT) {
      resolve(Array.from({ length: getRandom(rng, 8, 10) }).reduce(getForestDecor(rng, hexIndex, [1, 1, 2, 2, 3, 3, 4], EVERGREEN), startingDecor));
    } else if (background === EVERGREEN) {
      resolve(Array.from({ length: getRandom(rng, 30, 35) }).reduce(getForestDecor(rng, hexIndex, [0, 1, 1, 2], EVERGREEN), startingDecor));
    } else if (background === MIXED && subtype === LIGHT) {
      resolve(Array.from({ length: getRandom(rng, 8, 10) }).reduce(getForestDecor(rng, hexIndex, [1, 1, 2, 2, 3, 3, 4], MIXED), startingDecor));
    } else if (background === MIXED) {
      resolve(Array.from({ length: getRandom(rng, 30, 35) }).reduce(getForestDecor(rng, hexIndex, [0, 1, 1, 2], MIXED), startingDecor));
    } else if (background === HILLS) {
      if (subtype && subtype === FOREST) {
        resolve(Array.from({ length: getRandom(rng, 6, 10) }).reduce(getHillsForestedDecor(rng, hexIndex, hillColor, FOREST), startingDecor));
      } else if (subtype && subtype === EVERGREEN) {
        resolve(Array.from({ length: getRandom(rng, 6, 10) }).reduce(getHillsForestedDecor(rng, hexIndex, hillColor, EVERGREEN), startingDecor));
      }

      resolve(Array.from({ length: getRandom(rng, 4, 8) }).reduce(getHillsDecor(rng, hexIndex, hillColor), startingDecor));
    } else if (background === MOUNTAINS) {
      // Mountain ridges are drawn as paths, not decorations.
      resolve(startingDecor);
    }

    resolve(startingDecor)
  })
}
