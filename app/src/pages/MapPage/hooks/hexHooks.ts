import { useEffect, useRef, useState } from "react";
import { createInitialHexes } from "../utilities/createInitialHexes";
import updateHexStyles, {
  isIslandHex,
  removeIslandFromWater,
  updateLandmarkHexStyle,
  updateLandmarkLabel as applyLandmarkLabel,
} from "../utilities/updateHexStyles";
import addPaths from "../utilities/updatePaths/addPaths";
import deletePaths from "../utilities/updatePaths/deletePaths";
import linkIslandChainHexes, {
  isPathLinkedIslandSubtype,
} from "../utilities/updatePaths/linkIslandChain";
import clearIslandLinks from "../utilities/updatePaths/clearIslandLinks";
import updateCoastline from "../utilities/updateCoastline";
import { stripNonCoastalFacings } from "../utilities/coastalFacings";
import HexInfo, { PathTypeObject } from "@hexforge/common/interfaces/hex";
import { LandmarkBackgrounds } from "@hexforge/common/interfaces/hexInnards/landmarks";
import type { CoastlinePaintValue } from "../utilities/updateCoastline";
import {
  TerrainWithSubtype,
  WATER,
  isWaterIslandSubtype,
} from "@hexforge/common/interfaces/hexInnards/terrain";

/** Drop coastline marks on edges that now face another water/marsh hex. */
function sanitizeCoastalFacings(
  hexes: HexInfo[],
  hexesPerRow: number
): HexInfo[] {
  return hexes.map((hex) => {
    const next = stripNonCoastalFacings(
      hex.groundCover.coastlineFacings,
      hex.index,
      hexes,
      hexesPerRow
    );
    if (next === hex.groundCover.coastlineFacings) return hex;
    return {
      ...hex,
      groundCover: {
        ...hex.groundCover,
        coastlineFacings: next,
      },
    };
  });
}

type HookReturn = [
  [HexInfo[], Function, (id: string, landmarkLabel: string) => void],
  [
    boolean,
    Function,
    PathObject | null,
    Function,
    LandmarkBackgrounds | "remove" | null,
    Function,
    CoastlinePaintValue | null,
    Function,
    boolean,
    Function
  ],
  [TerrainWithSubtype | null, Function]
];

export type PathPaintOptions = "add" | "delete";

export type PathObject = {
  action: PathPaintOptions;
  type: keyof PathTypeObject;
};

export type HexPaintEvent = {
  facing?: number | null;
};

function isPathLinkedIslandTerrain(terrain: TerrainWithSubtype | null): boolean {
  return (
    terrain?.background === WATER && isPathLinkedIslandSubtype(terrain.subtype)
  );
}

export default function hexHooks(
  rows: number,
  hexesPerRow: number
): HookReturn {
  const [rawHexes, setRawHexes] = useState<HexInfo[]>(
    createInitialHexes(rows * hexesPerRow)
  );
  const [isPainting, setIsPainting] = useState(false);

  const [terrainToPaint, setTerrainToPaint] =
    useState<TerrainWithSubtype | null>({
      background: WATER,
    });

  const [isPaintingPath, setIsPaintingPath] = useState<PathObject | null>(null);

  const [isPaintingLandmark, setIsPaintingLandmark] = useState<
    LandmarkBackgrounds | "remove" | null
  >(null);

  const [coastlineToPaint, setCoastlineToPaint] =
    useState<CoastlinePaintValue | null>(null);

  const [isRemovingIslands, setIsRemovingIslands] = useState(false);

  const [previousHexIndex, setPreviousHexIndex] = useState<number | null>(null);
  /** Island-chain hexes painted in the current mouse stroke (for mesh linking). */
  const islandStrokeRef = useRef<Set<number>>(new Set());

  // End of a stroke: don't link the next stroke into the last one.
  useEffect(() => {
    if (!isPainting) {
      setPreviousHexIndex(null);
      islandStrokeRef.current = new Set();
    }
  }, [isPainting]);

  const updateHex = (
    id: string,
    index: number,
    clickOverride?: boolean,
    paintEvent?: HexPaintEvent
  ) => {
    if ((isPainting || clickOverride) && isRemovingIslands) {
      setPreviousHexIndex(null);
      islandStrokeRef.current = new Set();
      const target = rawHexes.find((h) => h.id === id);
      if (target && isIslandHex(target)) {
        const withTerrain = rawHexes.map(removeIslandFromWater(id));
        setRawHexes(
          sanitizeCoastalFacings(
            clearIslandLinks(withTerrain, index, hexesPerRow),
            hexesPerRow
          )
        );
      }
      return;
    }

    if ((isPainting || clickOverride) && coastlineToPaint != null) {
      setPreviousHexIndex(null);
      islandStrokeRef.current = new Set();
      const facing = paintEvent?.facing ?? null;
      setRawHexes(
        rawHexes.map(
          updateCoastline(
            id,
            coastlineToPaint,
            facing,
            rawHexes,
            hexesPerRow
          )
        )
      );
      return;
    }

    if ((isPainting || clickOverride) && terrainToPaint) {
      // Large Island / Archipelago are terrain, but link like paths so two
      // neighbouring strokes stay separate unless this stroke mesh-connects them.
      if (isPathLinkedIslandTerrain(terrainToPaint)) {
        const withTerrain = rawHexes.map(updateHexStyles(id, terrainToPaint));
        const withLinks = linkIslandChainHexes(
          withTerrain,
          index,
          previousHexIndex,
          hexesPerRow,
          islandStrokeRef.current,
          terrainToPaint.subtype
        );
        setPreviousHexIndex(index);
        setRawHexes(sanitizeCoastalFacings(withLinks, hexesPerRow));
      } else {
        const target = rawHexes.find((h) => h.id === id);
        const nestingLandOnIsland =
          target != null &&
          target.groundCover.background === WATER &&
          isWaterIslandSubtype(target.groundCover.subtype) &&
          terrainToPaint.background !== WATER;

        setPreviousHexIndex(null);
        islandStrokeRef.current = new Set();
        const withTerrain = rawHexes.map(updateHexStyles(id, terrainToPaint));

        // Land nested onto an island must keep Large Island / Archipelago links.
        // Anything that replaces the water subtype still clears them.
        const next = nestingLandOnIsland
          ? withTerrain
          : clearIslandLinks(withTerrain, index, hexesPerRow);
        setRawHexes(sanitizeCoastalFacings(next, hexesPerRow));
      }
    } else if (
      (isPainting || clickOverride) &&
      isPaintingPath?.action === "add"
    ) {
      const newHexes = rawHexes.map(
        addPaths(
          id,
          previousHexIndex,
          setPreviousHexIndex,
          hexesPerRow,
          isPaintingPath.type
        )
      );
      setRawHexes(newHexes);
    } else if (
      (isPainting || clickOverride) &&
      isPaintingPath?.action === "delete"
    ) {
      const newHexes = rawHexes.map(
        deletePaths(id, index, hexesPerRow, isPaintingPath.type)
      );
      setRawHexes(newHexes);
    } else if ((isPainting || clickOverride) && isPaintingLandmark) {
      const newHexes = rawHexes.map(
        updateLandmarkHexStyle(id, isPaintingLandmark)
      );
      setRawHexes(newHexes);
    }
  };

  const updateLandmarkLabel = (id: string, landmarkLabel: string) => {
    setRawHexes((hexes) => hexes.map(applyLandmarkLabel(id, landmarkLabel)));
  };

  return [
    [rawHexes, updateHex, updateLandmarkLabel],
    [
      isPainting,
      setIsPainting,
      isPaintingPath,
      setIsPaintingPath,
      isPaintingLandmark,
      setIsPaintingLandmark,
      coastlineToPaint,
      setCoastlineToPaint,
      isRemovingIslands,
      setIsRemovingIslands,
    ],
    [terrainToPaint, setTerrainToPaint],
  ];
}
