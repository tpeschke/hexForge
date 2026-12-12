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
