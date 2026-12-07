import type HexInfo from "../../interfaces/HexInfo";
import type { PathTypes } from "../../interfaces/HexInfo";

export default function deletePaths(
  id: string,
  index: number,
  hexesPerRow: number,
  pathType: PathTypes
) {
  return (hex: HexInfo, _: number, hexes: HexInfo[]): HexInfo => {
    if (hex.id === id && hex.groundCover.paths) {
      return {
        ...hex,
        groundCover: {
          ...hex.groundCover,
          paths: {
            ...hex.groundCover.paths,
            [pathType]: [0, 0, 0, 0, 0]
          }
        },
      };
    }

    return updateConnections(hex, index, hexesPerRow, hexes, pathType);
  };
}

function updateConnections(
  hex: HexInfo,
  index: number,
  hexesPerRow: number,
  hexes: HexInfo[],
  pathType: PathTypes
): HexInfo {
  const isOddRow = Math.floor(index / hexesPerRow) % 2 === 1;
  const offset = isOddRow ? 1 : 0;

  // [neighbor of the deleted hex, side of that neighbor which faces back]
  const neighbors: [HexInfo | undefined, number][] = [
    [hexes[index - hexesPerRow * 2], 3], // north
    [hexes[index - hexesPerRow + offset], 4], // north east
    [hexes[index + hexesPerRow + offset], 5], // south east
    [hexes[index + hexesPerRow * 2], 0], // south
    [hexes[index + hexesPerRow + offset - 1], 1], // south west
    [hexes[index - hexesPerRow + offset - 1], 2], // north west
  ];

  const match = neighbors.find(([neighbor]) => neighbor?.id === hex.id);

  return match ? clearFacings(hex, pathType, match[1]) : hex;
}

function clearFacings(
  hex: HexInfo,
  pathType: PathTypes,
  pathIndex: number
): HexInfo {
  const paths = hex.groundCover.paths;
  const facings = paths?.[pathType];

  if (!facings) {
    return hex;
  }

  const updatedFacings = [...facings];
  updatedFacings[pathIndex] = 0;

  return {
    ...hex,
    groundCover: {
      ...hex.groundCover,
      paths: {
        ...paths,
        [pathType]: updatedFacings,
      },
    },
  };
}