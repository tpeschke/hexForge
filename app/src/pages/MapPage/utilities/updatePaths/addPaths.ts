import type { PathFacingOptions, PathTypes } from "../../interfaces/HexInfo";
import type HexInfo from "../../interfaces/HexInfo";

export default function addPaths(
  id: string,
  previousHexIndex: number | null,
  setPreviousHexIndex: Function,
  hexesPerRow: number,
  pathType: PathTypes
) {
  return (hex: HexInfo, _: number, hexes: HexInfo[]): HexInfo => {
    if (!hex.groundCover.paths) {
      hex.groundCover.paths = {
        rivers: [],
        roads: []
      }
    }

    const isFewerThanThree =
      !hex.groundCover.paths ||
      hex.groundCover.paths[pathType].filter((element: any) => element === pathType).length <
      3;
    if (hex.id === id && isFewerThanThree) {
      const updatedPathInfo = updateConnections(
        hex.groundCover.paths?.[pathType],
        hex.index,
        hexesPerRow,
        previousHexIndex
      );

      if (previousHexIndex || previousHexIndex === 0) {
        const previousHex = hexes[previousHexIndex];

        if (!previousHex.groundCover.paths) {
          previousHex.groundCover.paths = {
            'rivers': [],
            'roads': []
          }
        }

        const previousHasFewerThanThree =
          previousHex.groundCover.paths &&
          previousHex.groundCover.paths[pathType].filter(
            (element: any) => element === pathType
          ).length < 3;

        if (previousHasFewerThanThree) {
          hexes[previousHexIndex] = {
            ...previousHex,
            groundCover: {
              ...previousHex.groundCover,
              paths: {
                ...previousHex.groundCover.paths,
                [pathType]: updateConnections(
                  previousHex.groundCover.paths[pathType],
                  previousHexIndex,
                  hexesPerRow,
                  hex.index
                )
              },
            },
          };
        }
      }

      setPreviousHexIndex(hex.index);

      return {
        ...hex,
        groundCover: {
          ...hex.groundCover,
          paths: {
            ...hex.groundCover.paths,
            [pathType]: updatedPathInfo
          },
        },
      };
    } else if (hex.id === id && !isFewerThanThree) {
      setPreviousHexIndex(null);
    }

    return hex;
  };
}

function updateConnections(
  paths: PathFacingOptions[] | undefined = [0, 0, 0, 0, 0, 0],
  currentIndex: number,
  hexesPerRow: number,
  previousHexIndex: number | null
): PathFacingOptions[] {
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
    paths[0] = 1;
  } else if (northEastHexIndex === previousHexIndex) {
    paths[1] = 1;
  } else if (southEastHexIndex === previousHexIndex) {
    paths[2] = 1;
  } else if (southHexIndex === previousHexIndex) {
    paths[3] = 1;
  } else if (southWestHexIndex === previousHexIndex) {
    paths[4] = 1;
  } else if (northWestHexIndex === previousHexIndex) {
    paths[5] = 1;
  }

  return [...paths];
}
