import { NeighorIndices } from "@hexforge/common/interfaces/map";

export function makeHexNeighbors(rows: number, hexesPerRow: number): NeighorIndices {
  const evenCols = Math.ceil(hexesPerRow / 2);

  // Odd columns are one hex shorter, so the last index row only holds even columns
  const valid = (c: number, r: number) =>
    c >= 0 && c < hexesPerRow && r >= 0 && r < (c % 2 ? rows - 1 : rows);

  const toIndex = (c: number, r: number) =>
    r * hexesPerRow + (c % 2 ? evenCols + (c - 1) / 2 : c / 2);

  const toCell = (i: number) => {
    const r = Math.floor(i / hexesPerRow);
    const rem = i % hexesPerRow;
    return rem < evenCols
      ? { c: rem * 2, r }
      : { c: (rem - evenCols) * 2 + 1, r };
  };

  // Flat-top, odd columns shifted down: [dc, dr]
  const EVEN: [number, number][] = [[0, -1], [0, 1], [1, -1], [1, 0], [-1, -1], [-1, 0]];
  const ODD: [number, number][] = [[0, -1], [0, 1], [1, 0], [1, 1], [-1, 0], [-1, 1]];

  return (index: number): number[] => {
    const { c, r } = toCell(index);
    if (!valid(c, r)) return [];
    return (c % 2 ? ODD : EVEN)
      .map(([dc, dr]) => [c + dc, r + dr] as const)
      .filter(([nc, nr]) => valid(nc, nr))
      .map(([nc, nr]) => toIndex(nc, nr));
  };
}