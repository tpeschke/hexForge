import HexInfo from "@hexforge/common/interfaces/hex";
import {
  clampCoastline,
  defaultCoastlineFacings,
  emptyCoastlineFacings,
  type CoastlineFacings,
  type CoastlineRoughness,
} from "@hexforge/common/interfaces/hexInnards/coastline";
import {
  SWAMP,
  WATER,
  isWaterIslandSubtype,
} from "@hexforge/common/interfaces/hexInnards/terrain";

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

/**
 * Paint coastline roughness onto a hex.
 * - Island / Large Island / Archipelago → whole-island value
 * - Plain water / swamp → the given facing (0–5)
 */
export default function updateCoastline(
  id: string,
  roughness: CoastlineRoughness,
  facing: number | null
) {
  const level = clampCoastline(roughness);

  return (hex: HexInfo): HexInfo => {
    if (hex.id !== id) return hex;

    if (isIslandWater(hex)) {
      return {
        ...hex,
        groundCover: {
          ...hex.groundCover,
          islandCoastline: level,
          // Island coasts are whole-blob; drop leftover water-facing data.
          coastlineFacings: undefined,
        },
      };
    }

    if (!isPlainWaterOrSwamp(hex)) return hex;

    if (facing == null || facing < 0 || facing > 5) {
      // No edge pick → paint every facing.
      return {
        ...hex,
        groundCover: {
          ...hex.groundCover,
          coastlineFacings: defaultCoastlineFacings(level),
          islandCoastline: undefined,
        },
      };
    }

    // Only the clicked facing is written; others stay unset (0) so the first
    // edge click doesn't fill the hex with default-5 marks.
    const existing =
      hex.groundCover.coastlineFacings ?? emptyCoastlineFacings();
    const next: CoastlineFacings = [...existing] as CoastlineFacings;
    next[facing] = level;

    return {
      ...hex,
      groundCover: {
        ...hex.groundCover,
        coastlineFacings: next,
        islandCoastline: undefined,
      },
    };
  };
}
