import { useMemo, useState } from "react";
import { createInitialHexes } from "../utilities/createInitialHexes";
import updateHexStyles, {
  updateLandmarkHexStyle,
} from "../utilities/updateHexStyles";
import addPaths from "../utilities/updatePaths/addPaths";
import deletePaths from "../utilities/updatePaths/deletePaths";
import HexInfo, { PathTypeObject } from "@hexforge/common/interfaces/hex";
import { LandmarkBackgrounds } from "@hexforge/common/interfaces/hexInnards/landmarks";
import { TerrainWithSubtype, WATER } from "@hexforge/common/interfaces/hexInnards/terrain";

type HookReturn = [
  [HexInfo[], Function],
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
  type: keyof PathTypeObject;
};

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

  const [previousHexIndex, setPreviousHexIndex] = useState<number | null>(null);

  const updateHex = (id: string, index: number, clickOverride?: boolean) => {
    if ((isPainting || clickOverride) && terrainToPaint) {
      const newHexes = rawHexes.map(updateHexStyles(id, terrainToPaint));
      setRawHexes(newHexes);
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

  return [
    [rawHexes, updateHex],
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
