import { getHexCell } from "@hexforge/common/utilities/hexGrid";

/** [row change, column change] to the neighbour across each edge (0 = up, then clockwise). */
function edgeNeighbourDeltas(shifted: boolean): [number, number][] {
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
 * One key per edge (0 = up, then clockwise), shared by the two hexes on
 * either side of that edge. `buildHexPaths` seeds each edge crossing from
 * it, so a path leaves one hex exactly where it enters the next.
 *
 * Uses the layout in hexGrid: hexes in rows of `hexesPerRow`, with every
 * second row (index 1, 3, …) shifted right by half a column.
 */
export function hexEdgeKeys(index: number, hexesPerRow: number): string[] {
  const { row, col, shifted } = getHexCell(index, hexesPerRow);

  return edgeNeighbourDeltas(shifted).map(([dr, dc], edge) => {
    const r = row + dr;
    const c = col + dc;
    if (r < 0 || c < 0 || c >= hexesPerRow) return `${index}|edge${edge}`;
    const other = r * hexesPerRow + c;
    return index < other ? `${index}|${other}` : `${other}|${index}`;
  });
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
