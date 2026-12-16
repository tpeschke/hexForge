import HexInfo from "@hexforge/common/interfaces/hex";
import {
  clampCoastline,
  emptyCoastlineFacings,
  type CoastlineFacings,
  type CoastlineRoughness,
} from "@hexforge/common/interfaces/hexInnards/coastline";
import {
  SWAMP,
  WATER,
  isWaterIslandSubtype,
} from "@hexforge/common/interfaces/hexInnards/terrain";
import { isCoastalFacing } from "./coastalFacings";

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
 * - Plain water / swamp → only a land-facing (coastal) edge; water–water edges
 *   are ignored
 */
export default function updateCoastline(
  id: string,
  roughness: CoastlineRoughness,
  facing: number | null,
  allHexes: HexInfo[],
  hexesPerRow: number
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

    // Must pick a real coastal edge — never paint water–water facings.
    if (facing == null || facing < 0 || facing > 5) return hex;
    if (!isCoastalFacing(hex.index, facing, allHexes, hexesPerRow)) {
      return hex;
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
