import type HexInfo from "../../../interfaces/HexInfo";
import setDirectionOverlay from "./nonReliantUtilities/setDirectionOverlay";

export default function getNonReliantOverlays(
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

  setDirectionOverlay(southHex, 0, groundCover, "s");

  if (column > 1) {
    setDirectionOverlay(southWestHex, 1, groundCover, "sw");
    setDirectionOverlay(northWestHex, 2, groundCover, "nw");
  }

  setDirectionOverlay(northHex, 3, groundCover, "n");

  if (column < hexesPerRow * 2) {
    setDirectionOverlay(northEastHex, 4, groundCover, "ne");
    setDirectionOverlay(southEastHex, 5, groundCover, "se");
  }
}
