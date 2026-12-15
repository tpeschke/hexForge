/**
 * Grid layout shared by edge keys (what neighbours what) and placement
 * (where a hex is drawn): hexes sit in rows of `hexesPerRow`, and every
 * second row (index 1, 3, …) is shifted right by half a column.
 */

export interface HexCell {
  row: number;
  col: number;
  /** True for rows shifted right by half a column. */
  shifted: boolean;
}

export function getHexCell(index: number, hexesPerRow: number): HexCell {
  const row = Math.floor(index / hexesPerRow);
  return { row, col: index % hexesPerRow, shifted: row % 2 === 1 };
}

/** [row change, column change] to the neighbour across each edge (0 = up, then clockwise). */
export function edgeNeighbourDeltas(shifted: boolean): [number, number][] {
  const right = shifted ? 1 : 0;
  const left = shifted ? 0 : -1;
  return [
    [-2, 0], // 0 up
    [-1, right], // 1 upper right
    [1, right], // 2 lower right
    [2, 0], // 3 down
    [1, left], // 4 lower left
    [-1, left], // 5 upper left
  ];
}

/**
 * Neighbour hex index across each edge (0–5), or null when that edge is on
 * the map border / outside the hex array.
 */
export function hexEdgeNeighborIndices(
  index: number,
  hexesPerRow: number,
  hexCount: number
): (number | null)[] {
  const { row, col, shifted } = getHexCell(index, hexesPerRow);

  return edgeNeighbourDeltas(shifted).map(([dr, dc]) => {
    const r = row + dr;
    const c = col + dc;
    if (r < 0 || c < 0 || c >= hexesPerRow) return null;
    const other = r * hexesPerRow + c;
    if (other < 0 || other >= hexCount) return null;
    return other;
  });
}
