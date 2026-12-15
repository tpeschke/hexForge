import HexInfo, { PathFacingOptions } from "@hexforge/common/interfaces/hex";
import {
  ARCHIPELAGO,
  ISLANDS,
  SubtypeTypes,
  WATER,
} from "@hexforge/common/interfaces/hexInnards/terrain";
import { hexEdgeNeighborIndices } from "@hexforge/common/utilities/hexGrid";

function emptyFacings(): PathFacingOptions[] {
  return [0, 0, 0, 0, 0, 0];
}

function ensureIslandPaths(hex: HexInfo): NonNullable<HexInfo["groundCover"]["paths"]> {
  const paths = hex.groundCover.paths
    ? { ...hex.groundCover.paths, islands: [...(hex.groundCover.paths.islands ?? [])] }
    : { rivers: [] as PathFacingOptions[], roads: [] as PathFacingOptions[], islands: emptyFacings() };
  while (paths.islands.length < 6) paths.islands.push(0);
  return paths;
}

/** Large Island and Archipelago both mesh-link via `paths.islands`. */
export function isPathLinkedIslandSubtype(subtype: SubtypeTypes | undefined): boolean {
  return subtype === ISLANDS || subtype === ARCHIPELAGO;
}

function isSameLinkedIslandHex(
  hex: HexInfo | undefined,
  subtype: SubtypeTypes | undefined
): boolean {
  return (
    !!hex &&
    hex.groundCover.background === WATER &&
    hex.groundCover.subtype === subtype &&
    isPathLinkedIslandSubtype(subtype)
  );
}

function withFacing(hex: HexInfo, edge: number): HexInfo {
  const paths = ensureIslandPaths(hex);
  const islands = [...paths.islands];
  islands[edge] = 1;
  return {
    ...hex,
    groundCover: {
      ...hex.groundCover,
      paths: { ...paths, islands },
    },
  };
}

/**
 * Mesh-link a newly painted path-linked island hex (Large Island or
 * Archipelago) to every neighbouring same-subtype hex in the current stroke
 * (and to the previous hex). Updates the whole array in place so earlier
 * indices keep reciprocal facings.
 */
export default function linkIslandChainHexes(
  hexes: HexInfo[],
  paintedIndex: number,
  previousHexIndex: number | null,
  hexesPerRow: number,
  strokeHexes: Set<number>,
  subtype: SubtypeTypes | undefined = ISLANDS
): HexInfo[] {
  strokeHexes.add(paintedIndex);
  const next = [...hexes];

  const neighbours = hexEdgeNeighborIndices(paintedIndex, hexesPerRow, next.length);
  const linkTo = new Set<number>();
  if (previousHexIndex !== null && previousHexIndex !== undefined) {
    linkTo.add(previousHexIndex);
  }
  for (const n of neighbours) {
    if (n === null) continue;
    if (!strokeHexes.has(n)) continue;
    if (!isSameLinkedIslandHex(next[n], subtype)) continue;
    linkTo.add(n);
  }

  let painted = next[paintedIndex];
  for (const otherIndex of linkTo) {
    const edge = neighbours.indexOf(otherIndex);
    if (edge < 0) continue;
    painted = withFacing(painted, edge);

    const back = hexEdgeNeighborIndices(otherIndex, hexesPerRow, next.length).indexOf(
      paintedIndex
    );
    if (back < 0) continue;
    next[otherIndex] = withFacing(next[otherIndex], back);
  }
  next[paintedIndex] = painted;
  return next;
}
