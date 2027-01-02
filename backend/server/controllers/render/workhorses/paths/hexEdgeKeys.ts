import {
  edgeNeighbourDeltas,
  getHexCell,
  hexEdgeNeighborIndices,
} from "@hexforge/common/utilities/hexGrid";

export { hexEdgeNeighborIndices };

/**
 * One key per edge (0 = up, then clockwise), shared by the two hexes on
 * either side of that edge. `buildHexPaths` seeds each edge crossing from
 * it, so a path leaves one hex exactly where it enters the next.
 *
 * Uses the layout in hexGrid: hexes in rows of `hexesPerRow`, with every
 * second row (index 1, 3, …) shifted right by half a column.
 */
export function hexEdgeKeys(index: number, hexesPerRow: number, hexCount = Number.POSITIVE_INFINITY): string[] {
  const { row, col, shifted } = getHexCell(index, hexesPerRow);

  return edgeNeighbourDeltas(shifted).map(([dr, dc], edge) => {
    const r = row + dr;
    const c = col + dc;
    if (r < 0 || c < 0 || c >= hexesPerRow) return `${index}|edge${edge}`;
    const other = r * hexesPerRow + c;
    // Bottom-row neighbours can land past the hex array even when the column is valid.
    if (other < 0 || other >= hexCount) return `${index}|edge${edge}`;
    return index < other ? `${index}|${other}` : `${other}|${index}`;
  });
}
