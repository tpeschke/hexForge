import HexInfo from "@hexforge/common/interfaces/hex";
import {
  clampCoastline,
  emptyCoastlineFacings,
  type CoastlineFacings,
  type CoastlineRoughness,
} from "@hexforge/common/interfaces/hexInnards/coastline";
import { isLakeLandmark } from "@hexforge/common/interfaces/hexInnards/landmarks";
import {
  SWAMP,
  WATER,
  isWaterIslandSubtype,
} from "@hexforge/common/interfaces/hexInnards/terrain";
import { nearestCoastalFacing } from "./coastalFacings";

/** Paint level, or clear a coastal modifier. */
export type CoastlinePaintValue = CoastlineRoughness | "remove";

function isPlainWaterOrSwamp(hex: HexInfo): boolean {
  const { background, subtype } = hex.groundCover;
  if (background === SWAMP) return true;
  return background === WATER && !isWaterIslandSubtype(subtype);
}

function isIslandWater(hex: HexInfo): boolean {
  return (
    hex.groundCover.background === WATER &&
    isWaterIslandSubtype(hex.groundCover.subtype)
  );
}

function isLandmarkLake(hex: HexInfo): boolean {
  return (
    isLakeLandmark(hex.groundCover.landmark) &&
    hex.groundCover.background !== WATER &&
    hex.groundCover.background !== SWAMP
  );
}

/**
 * Paint or clear coastline roughness on a hex.
 * - Island / Large Island / Archipelago → whole-island value (or clear)
 * - Landmark Lake / Lakes → whole-feature value (or clear)
 * - Plain water / swamp → nearest land-facing edge to the pointer
 */
export default function updateCoastline(
  id: string,
  paint: CoastlinePaintValue,
  facing: number | null,
  allHexes: HexInfo[],
  hexesPerRow: number
) {
  const removing = paint === "remove";
  const level = removing ? 0 : clampCoastline(paint);

  return (hex: HexInfo): HexInfo => {
    if (hex.id !== id) return hex;

    if (isIslandWater(hex) || isLandmarkLake(hex)) {
      return {
        ...hex,
        groundCover: {
          ...hex.groundCover,
          islandCoastline: removing ? undefined : (level as CoastlineRoughness),
          coastlineFacings: undefined,
        },
      };
    }

    if (!isPlainWaterOrSwamp(hex)) return hex;

    // Snap to the nearest coastal edge so corner / near-miss pointer hits work.
    const coastal =
      facing == null
        ? null
        : nearestCoastalFacing(hex.index, facing, allHexes, hexesPerRow);
    if (coastal == null) return hex;

    const existing =
      hex.groundCover.coastlineFacings ?? emptyCoastlineFacings();
    const next: CoastlineFacings = [...existing] as CoastlineFacings;
    next[coastal] = removing ? 0 : (level as CoastlineRoughness);

    const allClear = next.every((v) => v === 0);

    return {
      ...hex,
      groundCover: {
        ...hex.groundCover,
        coastlineFacings: allClear ? emptyCoastlineFacings() : next,
        islandCoastline: undefined,
      },
    };
  };
}
