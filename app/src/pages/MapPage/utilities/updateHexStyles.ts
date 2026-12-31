import HexInfo from "@hexforge/common/interfaces/hex";
import {
  LandmarkBackgrounds,
  isLakeLandmark,
} from "@hexforge/common/interfaces/hexInnards/landmarks";
import {
  IslandLandCover,
  PLAINS,
  MARSH,
  TerrainWithSubtype,
  WATER,
  isLandCoverSubtype,
  isWaterIslandSubtype,
} from "@hexforge/common/interfaces/hexInnards/terrain";

export function isIslandHex(hex: HexInfo): boolean {
  return (
    hex.groundCover.background === WATER &&
    isWaterIslandSubtype(hex.groundCover.subtype)
  );
}

/**
 * Turn an Island / Large Island / Archipelago hex back into plain water.
 * Nested land cover and island coastline go with the island. Rivers, roads,
 * and landmarks stay. Other hexes are left unchanged.
 */
export function removeIslandFromWater(id: string) {
  return (hex: HexInfo): HexInfo => {
    if (hex.id !== id || !isIslandHex(hex)) {
      return hex;
    }

    return {
      ...hex,
      groundCover: {
        ...hex.groundCover,
        subtype: undefined,
        islandTerrain: undefined,
        islandCoastline: undefined,
      },
    };
  };
}

function toIslandLandCover(
  brush: TerrainWithSubtype
): IslandLandCover | undefined {
  if (brush.background === WATER) return undefined;
  // Plains resets to the default island look (no nested cover stored).
  if (brush.background === PLAINS) return undefined;
  return {
    background: brush.background,
    subtype: isLandCoverSubtype(brush.subtype) ? brush.subtype : undefined,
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
    const nextIsWaterOrMarsh =
      background.background === WATER || background.background === MARSH;

    // Water / marsh replaces landmark lakes; other landmarks may stay.
    const keptLandmark = nextIsWaterOrMarsh
      ? isLakeLandmark(hex.groundCover.landmark)
        ? null
        : background.landmark ?? hex.groundCover.landmark
      : background.landmark ?? hex.groundCover.landmark;

    const keepBodyCoastline =
      nextIsIsland || isLakeLandmark(keptLandmark ?? null);

    return {
      ...hex,
      groundCover: {
        ...hex.groundCover,
        background: background.background,
        landmark: keptLandmark,
        // Water / marsh over a lake drops the landmark and its name. City /
        // Ruins (and their names) stay when terrain is painted over them.
        landmarkLabel: keptLandmark ? hex.groundCover.landmarkLabel : undefined,
        // Always replace subtype — painting plain Water / Plains must clear
        // Island / Large Island / Archipelago, not leave the old one behind.
        subtype: background.subtype,
        islandTerrain: undefined,
        // Coastline only applies to water bodies / islands / landmark lakes.
        coastlineFacings: nextIsWaterOrMarsh && !nextIsIsland
          ? hex.groundCover.coastlineFacings
          : undefined,
        islandCoastline: keepBodyCoastline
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
    if (hex.id !== id) return hex;

    if (landmark === "remove") {
      return {
        ...hex,
        groundCover: {
          ...hex.groundCover,
          landmark: null,
          landmarkLabel: undefined,
          // Drop lake coastline with the landmark; island coastline stays on
          // water-island hexes that never used this field for ponds.
          islandCoastline: isLakeLandmark(hex.groundCover.landmark)
            ? undefined
            : hex.groundCover.islandCoastline,
        },
      };
    }

    // Landmark lakes only sit on land — ignore water / marsh hexes.
    if (
      isLakeLandmark(landmark) &&
      (hex.groundCover.background === WATER ||
        hex.groundCover.background === MARSH)
    ) {
      return hex;
    }

    const wasLake = isLakeLandmark(hex.groundCover.landmark);
    const nextIsLake = isLakeLandmark(landmark);

    return {
      ...hex,
      groundCover: {
        ...hex.groundCover,
        landmark,
        // First paint starts with an empty name. Switching City / Ruins /
        // Lake / Lakes on the same hex keeps the existing name.
        landmarkLabel: hex.groundCover.landmarkLabel ?? "",
        // Switching away from a lake landmark clears its coastline value.
        // Lake → Lakes (or vice versa) keeps the painted roughness.
        islandCoastline:
          nextIsLake
            ? hex.groundCover.islandCoastline
            : wasLake
              ? undefined
              : hex.groundCover.islandCoastline,
      },
    };
  };
}

/** Set a landmark's name without going through paint-on-hover terrain updates. */
export function updateLandmarkLabel(id: string, landmarkLabel: string) {
  return (hex: HexInfo): HexInfo => {
    if (hex.id !== id) return hex;
    if (!hex.groundCover.landmark) return hex;

    return {
      ...hex,
      groundCover: {
        ...hex.groundCover,
        landmarkLabel,
      },
    };
  };
}
