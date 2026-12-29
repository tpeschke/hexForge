import { NeighorIndices } from "@hexforge/common/interfaces/map";
import { hexEdgeNeighborIndices } from "@hexforge/common/utilities/hexGrid";

/**
 * Neighbours of each hex on the drawn map: rows of `hexesPerRow`, with every
 * second row shifted. Matches path placement and the display grid.
 */
export function makeHexNeighbors(rows: number, hexesPerRow: number): NeighorIndices {
  const hexCount = rows * hexesPerRow;
  return (index: number): number[] =>
    hexEdgeNeighborIndices(index, hexesPerRow, hexCount).filter((n): n is number => n !== null);
}
