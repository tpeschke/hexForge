/** Pure helper for positioning a hex's path overlay on the map. */

import { getHexCell } from "@hexforge/common/utilities/hexGrid";

const HEX_SPACING_X = 108;
const HEX_SPACING_Y = 31;
const UNSHIFTED_ROW_OFFSET_X = -41;
const SHIFTED_ROW_OFFSET_X = 13;
const OFFSET_Y = -35;

export interface PathPlacement {
  left: number;
  top: number;
}

export function getPathPlacement(index: number, hexesPerRow: number): PathPlacement {
  const { row, col, shifted } = getHexCell(index, hexesPerRow);

  return {
    left: col * HEX_SPACING_X + (shifted ? SHIFTED_ROW_OFFSET_X : UNSHIFTED_ROW_OFFSET_X),
    top: row * HEX_SPACING_Y + OFFSET_Y,
  };
}
