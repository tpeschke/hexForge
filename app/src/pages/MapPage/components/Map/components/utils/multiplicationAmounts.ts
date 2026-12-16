const HEX_W = 72;
const ROW_STEP = 31;   // vertical distance between staggered rows
const COL_STEP = 107;  // horizontal distance between hexes in a row

export const getMapSize = (rows: number, hexesPerRow: number) => {
  // full size of the hex layout, jagged edges included
  const width = (hexesPerRow - 1) * COL_STEP + COL_STEP / 2 + HEX_W;
  const height = (rows + 1) * ROW_STEP;

  return {
    container: { width, height },
    clip: {
      width: width - HEX_W / 2,      // 18px off each side
      height: height - ROW_STEP * 2, // 31px off top and bottom
    },
  };
};

/**
 * Visible map rect in container coordinates (the border-clip window is
 * centered on the hex container, so equal insets fall off each side).
 */
export const getMapClipRect = (rows: number, hexesPerRow: number) => {
  const { container, clip } = getMapSize(rows, hexesPerRow);
  const left = (container.width - clip.width) / 2;
  const top = (container.height - clip.height) / 2;
  return {
    left,
    top,
    right: container.width - left,
    bottom: container.height - top,
  };
};