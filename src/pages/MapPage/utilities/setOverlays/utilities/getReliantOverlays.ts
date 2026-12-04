import type HexInfo from "../../../interfaces/HexInfo";
import setDirectionOverlay from "./reliantUtilities/setDirectionOverlay";

export default function getReliantOverlays(
  hexToLookAt: HexInfo,
  hexes: HexInfo[],
  hexesPerRow: number
) {
  const { index, groundCover } = hexToLookAt;

  const isOddColumn = Math.floor(index / hexesPerRow) % 2 === 1;
  const column =
    (index % hexesPerRow) +
    1 +
    Math.floor(index % hexesPerRow) +
    (isOddColumn ? 1 : 0);

  const northHex = hexes[index - hexesPerRow * 2];

  const northEastHex = isOddColumn
    ? hexes[index - hexesPerRow + 1]
    : hexes[index - hexesPerRow];
  const southEastHex = isOddColumn
    ? hexes[index + hexesPerRow + 1]
    : hexes[index + hexesPerRow];

  const southHex = hexes[index + hexesPerRow * 2];

  const southWestHex = isOddColumn
    ? hexes[index + hexesPerRow]
    : hexes[index + hexesPerRow - 1];
  const northWestHex = isOddColumn
    ? hexes[index - hexesPerRow]
    : hexes[index - hexesPerRow - 1];

  setDirectionOverlay(
    southHex,
    southEastHex,
    southWestHex,
    0,
    groundCover,
    "s"
  );

  if (column > 1) {
    setDirectionOverlay(
      southWestHex,
      southHex,
      northWestHex,
      1,
      groundCover,
      "sw"
    );
    setDirectionOverlay(
      northWestHex,
      southWestHex,
      northHex,
      2,
      groundCover,
      "nw"
    );
  } else {
    hexToLookAt.groundCover.facings[1] = 0;
    hexToLookAt.groundCover.facings[2] = 0;
  }

  setDirectionOverlay(
    northHex,
    northEastHex,
    northWestHex,
    3,
    groundCover,
    "n"
  );

  if (column < hexesPerRow * 2) {
    setDirectionOverlay(
      northEastHex,
      northHex,
      southEastHex,
      4,
      groundCover,
      "ne"
    );
    setDirectionOverlay(
      southEastHex,
      northEastHex,
      southHex,
      5,
      groundCover,
      "se"
    );
  } else {
    hexToLookAt.groundCover.facings[4] = 0;
    hexToLookAt.groundCover.facings[5] = 0;
  }
}
