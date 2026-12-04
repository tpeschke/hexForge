import { useState } from "react";
import { createInitialHexes } from "../utilities/createInitialHexes";
import updateHexStyles, {
  updateLandmarkHexStyle,
} from "../utilities/updateHexStyles";
import addPaths from "../utilities/updatePaths/addPaths";
import deletePaths from "../utilities/updatePaths/deletePaths";
import type HexInfo from "../interfaces/HexInfo";
import type { PathTypes } from "../interfaces/HexInfo";
import type { LandmarkBackgrounds } from "../interfaces/HexInterfaces/landmark";
import { type TerrainWithSubtype, FOREST, HEAVY } from "../interfaces/HexInterfaces/terrain";

type HookReturn = [
  [HexInfo[], HexInfo[], Function, Function],
  [
    boolean,
    Function,
    PathObject | null,
    Function,
    LandmarkBackgrounds | "remove" | null,
    Function
  ],
  [TerrainWithSubtype | null, Function]
];

export type PathPaintOptions = "add" | "delete";

export type PathObject = {
  action: PathPaintOptions;
  type: PathTypes;
};

export default function hexHooks(
  rows: number,
  hexesPerRow: number
): HookReturn {
  const [hexes, setHexes] = useState<HexInfo[]>(
    createInitialHexes(rows * hexesPerRow)
  );
  const [renderedHexes, setRenderedHexes] = useState<HexInfo[]>(hexes);

  const [isPainting, setIsPainting] = useState(false);

  const [terrainToPaint, setTerrainToPaint] =
    useState<TerrainWithSubtype | null>({
      background: FOREST,
      subtype: HEAVY,
    });

  const [isPaintingPath, setIsPaintingPath] = useState<PathObject | null>(null);

  const [isPaintingLandmark, setIsPaintingLandmark] = useState<
    LandmarkBackgrounds | "remove" | null
  >(null);

  const [previousHexIndex, setPreviousHexIndex] = useState<number | null>(null);

  const updateHex = (id: string, index: number, clickOverride?: boolean) => {
    if ((isPainting || clickOverride) && terrainToPaint) {
      const newHexes = hexes.map(updateHexStyles(id, terrainToPaint));
      setHexes(newHexes);
    } else if (
      (isPainting || clickOverride) &&
      isPaintingPath?.action === "add"
    ) {
      const newHexes = hexes.map(
        addPaths(
          id,
          previousHexIndex,
          setPreviousHexIndex,
          hexesPerRow,
          isPaintingPath.type
        )
      );
      setHexes(newHexes);
    } else if (
      (isPainting || clickOverride) &&
      isPaintingPath?.action === "delete"
    ) {
      const newHexes = hexes.map(
        deletePaths(id, index, hexesPerRow, isPaintingPath.type)
      );
      setHexes(newHexes);
    } else if ((isPainting || clickOverride) && isPaintingLandmark) {
      const newHexes = hexes.map(
        updateLandmarkHexStyle(id, isPaintingLandmark)
      );
      setHexes(newHexes);
    }
  };

  return [
    [hexes, renderedHexes, updateHex, setRenderedHexes],
    [
      isPainting,
      setIsPainting,
      isPaintingPath,
      setIsPaintingPath,
      isPaintingLandmark,
      setIsPaintingLandmark,
    ],
    [terrainToPaint, setTerrainToPaint],
  ];
}
