import type { PathTypes } from "../../interfaces/HexInfo";
import type HexInfo from "../../interfaces/HexInfo";

export default function addPaths(
  id: string,
  previousHexIndex: number | null,
  setPreviousHexIndex: Function,
  hexesPerRow: number,
  pathType: PathTypes
) {
  return (hex: HexInfo, _: number, hexes: HexInfo[]): HexInfo => {
    const isFewerThanThree =
      !hex.groundCover.paths ||
      hex.groundCover.paths.filter((element) => element === pathType).length <
        3;
    if (hex.id === id && isFewerThanThree) {
      const updatedPathInfo = updateConnections(
        hex.groundCover.paths,
        pathType,
        hex.index,
        hexesPerRow,
        previousHexIndex
      );

      if (previousHexIndex || previousHexIndex === 0) {
        const previousHex = hexes[previousHexIndex];
        const previousHasFewerThanThree =
          previousHex.groundCover.paths &&
          previousHex.groundCover.paths.filter(
            (element) => element === pathType
          ).length < 3;

        if (previousHasFewerThanThree) {
          hexes[previousHexIndex] = {
            ...previousHex,
            groundCover: {
              ...previousHex.groundCover,
              paths: updateConnections(
                previousHex.groundCover.paths,
                pathType,
                previousHexIndex,
                hexesPerRow,
                hex.index
              ),
            },
          };
        }
      }

      setPreviousHexIndex(hex.index);

      return {
        ...hex,
        groundCover: {
          ...hex.groundCover,
          paths: updatedPathInfo,
        },
      };
    } else if (hex.id === id && !isFewerThanThree) {
      setPreviousHexIndex(null);
    }

    return hex;
  };
}

function updateConnections(
  paths: PathTypes[] | undefined = [0, 0, 0, 0, 0, 0],
  pathType: PathTypes,
  currentIndex: number,
  hexesPerRow: number,
  previousHexIndex: number | null
): PathTypes[] {
  if (!previousHexIndex) {
    return [...paths];
  }

  const isOddColumn = Math.floor(currentIndex / hexesPerRow) % 2 === 1;

  const northHexIndex = currentIndex - hexesPerRow * 2;

  const northEastHexIndex = isOddColumn
    ? currentIndex - hexesPerRow + 1
    : currentIndex - hexesPerRow;
  const southEastHexIndex = isOddColumn
    ? currentIndex + hexesPerRow + 1
    : currentIndex + hexesPerRow;

  const southHexIndex = currentIndex + hexesPerRow * 2;

  const southWestHexIndex = isOddColumn
    ? currentIndex + hexesPerRow
    : currentIndex + hexesPerRow - 1;
  const northWestHexIndex = isOddColumn
    ? currentIndex - hexesPerRow
    : currentIndex - hexesPerRow - 1;

  if (northHexIndex === previousHexIndex) {
    paths[0] = pathType;
  } else if (northEastHexIndex === previousHexIndex) {
    paths[1] = pathType;
  } else if (southEastHexIndex === previousHexIndex) {
    paths[2] = pathType;
  } else if (southHexIndex === previousHexIndex) {
    paths[3] = pathType;
  } else if (southWestHexIndex === previousHexIndex) {
    paths[4] = pathType;
  } else if (northWestHexIndex === previousHexIndex) {
    paths[5] = pathType;
  }

  return [...paths];
}
