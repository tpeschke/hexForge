import { GroundCover } from "@hexforge/common/interfaces/hex";
import getRandom, { Rng } from "../utils/getRandom";
import { ColorObject } from "@hexforge/common/interfaces/color";
import getLandmarkDecor from "./decor/getLandmarkDecor";
import { DecorItem } from "@hexforge/common/interfaces/render/decor";
import { isLakeLandmark } from "@hexforge/common/interfaces/hexInnards/landmarks";
import {
  ARCHIPELAGO,
  EVERGREEN,
  FOREST,
  HILLS,
  ISLANDS,
  LIGHT,
  MIXED,
  MOUNTAINS,
  PLAINS,
  MARSH,
  Terrain,
  SubtypeTypes,
  WATER,
  WaterVariations,
  effectiveLandCover,
  isWaterIslandSubtype,
} from "@hexforge/common/interfaces/hexInnards/terrain";
import getPlainsDecor from "./decor/getPlainsDecor";
import getForestDecor from "./decor/forests/getForestDecor";
import getHillsDecor from "./decor/hills/getHillsDecor";
import getIslandDecor, { IslandDecorShape } from "./decor/getIslandDecor";
import { CenteredPlacementOptions } from "./decor/decorPlacement";
import getMarshDecor from "./decor/getMarshDecor";
import getHillsForestedDecor from "./decor/hills/getHillsForestedDecor";

type IslandShape = WaterVariations;

type DecorContext = {
  placement?: CenteredPlacementOptions;
  island?: IslandShape;
};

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

/**
 * Sprite counts for land hexes, plus the island densities that already differed.
 * A new terrain kind with no island row inherits the land count.
 */
const LAND_COUNTS: Record<
  string,
  number[] | { min: number; max: number }
> = {
  plains: [0, 1, 1, 1, 2],
  marsh: { min: 8, max: 10 },
  forestLight: { min: 8, max: 10 },
  forestHeavy: { min: 30, max: 35 },
  hills: { min: 4, max: 8 },
  hillsForested: { min: 6, max: 10 },
};

const ISLAND_COUNTS: Record<
  string,
  Record<IslandShape, number[]>
> = {
  plains: {
    island: [0, 0, 1, 1, 1, 2],
    islands: [1, 2, 2, 3, 3, 4],
    archipelago: [0, 0, 0, 1, 1, 2],
  },
  marsh: {
    island: [2, 2, 3],
    islands: [3, 4, 4, 5],
    archipelago: [1, 1, 2],
  },
  forestLight: {
    island: [1, 1, 2],
    islands: [8, 9, 10, 11],
    archipelago: [1, 1, 2, 2],
  },
  forestHeavy: {
    island: [1, 2, 2, 3],
    islands: [14, 16, 18, 20],
    archipelago: [1, 2, 2, 3],
  },
  hills: {
    island: [2, 2, 3, 3],
    islands: [5, 6, 7, 8],
    archipelago: [1, 1, 2, 2],
  },
  hillsForested: {
    island: [2, 2, 3, 3],
    islands: [5, 6, 7, 8],
    archipelago: [1, 1, 2, 2],
  },
};

function decorLength(
  rng: Rng,
  kind: string,
  island?: IslandShape
): number {
  const islandRow = island ? ISLAND_COUNTS[kind]?.[island] : undefined;
  if (islandRow) return getRandom(rng, islandRow);

  const land = LAND_COUNTS[kind];
  if (!land) return 0;
  if (Array.isArray(land)) return getRandom(rng, land);
  return getRandom(rng, land.min, land.max);
}

function isForestedHillSubtype(
  subtype: SubtypeTypes
): subtype is typeof FOREST | typeof EVERGREEN | typeof MIXED {
  return subtype === FOREST || subtype === EVERGREEN || subtype === MIXED;
}

/**
 * Place sprites for a land cover. Land hexes and nested island land share this
 * so a new terrain type only needs a branch here.
 */
function decorateLandCover(
  rng: Rng,
  hexIndex: number,
  colorPalette: ColorObject,
  startingDecor: DecorItem[],
  background: Terrain,
  subtype: SubtypeTypes,
  context: DecorContext = {}
): DecorItem[] {
  const { placement, island } = context;
  const { hillColor } = colorPalette;

  if (island && (background === PLAINS || background === WATER)) {
    return Array.from({
      length: decorLength(rng, "plains", island),
    }).reduce(
      getIslandDecor(rng, hexIndex, { shape: islandDecorShape(island) }),
      startingDecor
    );
  }

  if (island && background === MOUNTAINS) {
    // Mountain ridges are path-planned on full mountain hexes; island mountains
    // are paint-marker tint only (no ridge mesh on water subtypes).
    return startingDecor;
  }

  if (background === PLAINS) {
    return Array.from({
      length: decorLength(rng, "plains"),
    }).reduce(getPlainsDecor(rng, hexIndex), startingDecor);
  }

  if (background === MARSH) {
    return Array.from({
      length: decorLength(rng, "marsh", island),
    }).reduce(getMarshDecor(rng, hexIndex, placement), startingDecor);
  }

  if (
    background === FOREST ||
    background === EVERGREEN ||
    background === MIXED
  ) {
    const forestLight = subtype === LIGHT;
    const kind = forestLight ? "forestLight" : "forestHeavy";
    const support = island
      ? forestLight
        ? [1, 1, 2]
        : [0, 1, 1, 2]
      : forestLight
        ? [1, 1, 2, 2, 3, 3, 4]
        : [0, 1, 1, 2];
    return Array.from({
      length: decorLength(rng, kind, island),
    }).reduce(
      getForestDecor(rng, hexIndex, support, background, placement),
      startingDecor
    );
  }

  if (background === HILLS) {
    const hillPlacement = island
      ? { ...placement, sizeRange: [20, 32] as [number, number] }
      : placement;

    if (isForestedHillSubtype(subtype)) {
      return Array.from({
        length: decorLength(rng, "hillsForested", island),
      }).reduce(
        getHillsForestedDecor(
          rng,
          hexIndex,
          hillColor,
          subtype,
          hillPlacement
        ),
        startingDecor
      );
    }

    return Array.from({
      length: decorLength(rng, "hills", island),
    }).reduce(
      getHillsDecor(rng, hexIndex, hillColor, hillPlacement),
      startingDecor
    );
  }

  if (background === MOUNTAINS) {
    // Mountain ridges are drawn as paths, not decorations.
    return startingDecor;
  }

  return startingDecor;
}

export default async (
  rng: Rng,
  groundCover: GroundCover,
  hexIndex: number,
  colorPalette: ColorObject
): Promise<DecorItem[]> => {
  const { landmark, background, subtype } = groundCover;

  // Lake / Lakes are carved as water, not sprite landmarks.
  const startingDecor =
    landmark && !isLakeLandmark(landmark)
      ? getLandmarkDecor(rng, landmark, hexIndex)
      : ([] as DecorItem[]);

  if (background === WATER && isWaterIslandSubtype(subtype)) {
    const cover = effectiveLandCover(groundCover);
    return decorateLandCover(
      rng,
      hexIndex,
      colorPalette,
      startingDecor,
      cover.background,
      cover.subtype,
      {
        placement: islandPlacement(subtype),
        island: subtype,
      }
    );
  }

  return decorateLandCover(
    rng,
    hexIndex,
    colorPalette,
    startingDecor,
    background,
    subtype
  );
};
