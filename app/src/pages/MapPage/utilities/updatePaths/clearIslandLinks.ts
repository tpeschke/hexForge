import HexInfo, { PathFacingOptions } from "@hexforge/common/interfaces/hex";
import { hexEdgeNeighborIndices } from "@hexforge/common/utilities/hexGrid";

function emptyFacings(): PathFacingOptions[] {
  return [0, 0, 0, 0, 0, 0];
}

/**
 * Wipe island-chain edge links on a hex and clear the reciprocal facings on
 * its neighbours. Used when overpainting Archipelago / Large Island with
 * plain Water (or any non-linked terrain) so the thick land stroke doesn't
 * linger on the paint view.
 */
export default function clearIslandLinks(
  hexes: HexInfo[],
  clearedIndex: number,
  hexesPerRow: number
): HexInfo[] {
  const next = hexes.map((hex, i) => {
    if (i !== clearedIndex) return hex;
    if (!hex.groundCover.paths?.islands?.some((f) => f > 0)) return hex;
    return {
      ...hex,
      groundCover: {
        ...hex.groundCover,
        paths: {
          ...hex.groundCover.paths,
          islands: emptyFacings(),
        },
      },
    };
  });

  const neighbours = hexEdgeNeighborIndices(clearedIndex, hexesPerRow, next.length);
  neighbours.forEach((n, edge) => {
    if (n === null) return;
    const neighbor = next[n];
    const facings = neighbor.groundCover.paths?.islands;
    if (!facings?.some((f) => f > 0)) return;

    const back = hexEdgeNeighborIndices(n, hexesPerRow, next.length).indexOf(
      clearedIndex
    );
    if (back < 0 || !facings[back]) return;

    const islands = [...facings];
    islands[back] = 0;
    // Also clear the edge that pointed at the cleared hex if indices differ.
    if (edge !== back && islands[edge]) islands[edge] = 0;

    next[n] = {
      ...neighbor,
      groundCover: {
        ...neighbor.groundCover,
        paths: {
          rivers: neighbor.groundCover.paths?.rivers ?? emptyFacings(),
          roads: neighbor.groundCover.paths?.roads ?? emptyFacings(),
          ...neighbor.groundCover.paths,
          islands,
        },
      },
    };
  });

  return next;
}
