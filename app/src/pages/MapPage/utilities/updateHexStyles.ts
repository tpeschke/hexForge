import HexInfo from "@hexforge/common/interfaces/hex";
import { LandmarkBackgrounds } from "@hexforge/common/interfaces/hexInnards/landmarks";
import {
  IslandLandCover,
  PLAINS,
  SWAMP,
  TerrainWithSubtype,
  WATER,
  isWaterIslandSubtype,
} from "@hexforge/common/interfaces/hexInnards/terrain";

function isIslandHex(hex: HexInfo): boolean {
  return (
    hex.groundCover.background === WATER &&
    isWaterIslandSubtype(hex.groundCover.subtype)
  );
}

function toIslandLandCover(
  brush: TerrainWithSubtype
): IslandLandCover | undefined {
  if (brush.background === WATER) return undefined;
  // Plains resets to the default island look (no nested cover stored).
  if (brush.background === PLAINS) return undefined;
  return {
    background: brush.background as IslandLandCover["background"],
    subtype: brush.subtype as IslandLandCover["subtype"],
  };
}

/**
 * Apply a terrain brush to one hex.
 * Land brushes on island water nest into `islandTerrain` instead of replacing
 * the water/island subtype (and its path links).
 */
export default function updateHexStyles(
  id: string,
  background: TerrainWithSubtype
) {
  return (hex: HexInfo): HexInfo => {
    if (hex.id !== id) {
      return hex;
    }

    const brushIsIsland =
      background.background === WATER &&
      isWaterIslandSubtype(background.subtype);
    const brushIsLand = background.background !== WATER;

    // Paint forest/hills/etc. onto an existing island → nest land cover.
    if (isIslandHex(hex) && brushIsLand) {
      return {
        ...hex,
        groundCover: {
          ...hex.groundCover,
          islandTerrain: toIslandLandCover(background),
        },
      };
    }

    // Island tools onto an existing island → keep nested cover; reshape only.
    if (isIslandHex(hex) && brushIsIsland) {
      return {
        ...hex,
        groundCover: {
          ...hex.groundCover,
          background: WATER,
          subtype: background.subtype,
        },
      };
    }

    // Everything else replaces the hex terrain and clears nested island cover.
    const nextIsIsland =
      background.background === WATER &&
      isWaterIslandSubtype(background.subtype);
    const nextIsWaterOrSwamp =
      background.background === WATER || background.background === SWAMP;

    return {
      ...hex,
      groundCover: {
        ...hex.groundCover,
        background: background.background,
        landmark: background.landmark ?? hex.groundCover.landmark,
        // Always replace subtype — painting plain Water / Plains must clear
        // Island / Large Island / Archipelago, not leave the old one behind.
        subtype: background.subtype,
        islandTerrain: undefined,
        // Coastline only applies to water bodies / islands.
        coastlineFacings: nextIsWaterOrSwamp && !nextIsIsland
          ? hex.groundCover.coastlineFacings
          : undefined,
        islandCoastline: nextIsIsland
          ? hex.groundCover.islandCoastline
          : undefined,
      },
    };
  };
}

export function updateLandmarkHexStyle(
  id: string,
  landmark: LandmarkBackgrounds | null | "remove"
) {
  return (hex: HexInfo): HexInfo => {
    if (hex.id === id && landmark !== "remove") {
      return {
        ...hex,
        groundCover: {
          ...hex.groundCover,
          landmark,
        },
      };
    } else if (hex.id === id) {
      return {
        ...hex,
        groundCover: {
          ...hex.groundCover,
          landmark: null,
        },
      };
    }

    return hex;
  };
}
