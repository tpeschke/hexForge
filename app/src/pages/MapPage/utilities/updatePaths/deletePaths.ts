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
          paths: hex.groundCover.paths.map((element) =>
            element === pathType ? 0 : element
          ),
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
  const isOddColumn = Math.floor(index / hexesPerRow) % 2 === 1;

  const northHex = hexes[index - hexesPerRow * 2];

  let northEastHex = isOddColumn
    ? hexes[index - hexesPerRow + 1]
    : hexes[index - hexesPerRow];
  let southEastHex = isOddColumn
    ? hexes[index + hexesPerRow + 1]
    : hexes[index + hexesPerRow];

  let southHex = hexes[index + hexesPerRow * 2];

  let southWestHex = isOddColumn
    ? hexes[index + hexesPerRow]
    : hexes[index + hexesPerRow - 1];
  let northWestHex = isOddColumn
    ? hexes[index - hexesPerRow]
    : hexes[index - hexesPerRow - 1];

  if (northHex && northHex.id === hex.id && northHex.groundCover.paths) {
    return clearFacings(northHex, northHex.groundCover.paths, pathType, 3);
  } else if (
    northEastHex &&
    northEastHex.id === hex.id &&
    northEastHex.groundCover.paths
  ) {
    return clearFacings(
      northEastHex,
      northEastHex.groundCover.paths,
      pathType,
      4
    );
  } else if (
    southEastHex &&
    southEastHex.id === hex.id &&
    southEastHex.groundCover.paths
  ) {
    return clearFacings(
      southEastHex,
      southEastHex.groundCover.paths,
      pathType,
      5
    );
  } else if (southHex && southHex.id === hex.id && southHex.groundCover.paths) {
    return clearFacings(southHex, southHex.groundCover.paths, pathType, 0);
  } else if (
    southWestHex &&
    southWestHex.id === hex.id &&
    southWestHex.groundCover.paths
  ) {
    return clearFacings(
      southWestHex,
      southWestHex.groundCover.paths,
      pathType,
      1
    );
  } else if (
    northWestHex &&
    northWestHex.id === hex.id &&
    northWestHex.groundCover.paths
  ) {
    return clearFacings(
      northWestHex,
      northWestHex.groundCover.paths,
      pathType,
      2
    );
  }

  return hex;
}

function clearFacings(
  hex: HexInfo,
  path: PathTypes[] | undefined,
  pathType: PathTypes,
  pathIndex: number
): HexInfo {
  if (!path) {
    return hex;
  }

  let updatedPath = [...path];
  if (updatedPath[pathIndex] === pathType) {
    updatedPath[pathIndex] = 0;
  }

  return {
    ...hex,
    groundCover: {
      ...hex.groundCover,
      paths: updatedPath,
    },
  };
}
