/**
 * Pure path-layer generation. No React, no DOM, so it can run on the server
 * (to populate `RenderedHex.paths`) or on the client.
 */
import HexInfo from "@hexforge/common/interfaces/hex";
import { MOUNTAINS } from "@hexforge/common/interfaces/hexInnards/terrain";
import { PathLayers } from "@hexforge/common/interfaces/render/pathTypes";
import { getHexCell } from "@hexforge/common/utilities/hexGrid";
import { hexEdgeKeys } from "./paths/hexEdgeKeys";
import { buildHexPaths, mountainFacings } from "./paths/pathGeometry";

/** Whether the neighbour across each edge (0–5) is a mountain hex. */
function neighbourIsMountain(
  index: number,
  hexes: Pick<HexInfo, "groundCover">[],
  hexesPerRow: number
): boolean[] {
  const { row, col, shifted } = getHexCell(index, hexesPerRow);
  const right = shifted ? 1 : 0;
  const left = shifted ? 0 : -1;
  const neighbours: [number, number][] = [
    [-2, 0],
    [-1, right],
    [1, right],
    [2, 0],
    [1, left],
    [-1, left],
  ];

  return neighbours.map(([dr, dc]) => {
    const r = row + dr;
    const c = col + dc;
    if (r < 0 || c < 0 || c >= hexesPerRow) return false;
    const other = r * hexesPerRow + c;
    if (other < 0 || other >= hexes.length) return false;
    return hexes[other].groundCover.background === MOUNTAINS;
  });
}

export function getPaths(
  hex: Pick<HexInfo, "index" | "groundCover">,
  hexes: Pick<HexInfo, "groundCover">[],
  hexesPerRow: number,
  seed: string | number = 0
): PathLayers | undefined {
  const { index, groundCover } = hex;
  const isMountain = groundCover.background === MOUNTAINS;
  if (!groundCover.paths && !isMountain) {
    return undefined;
  }

  const edgeKeys = hexEdgeKeys(index, hexesPerRow).map((key) => `${seed}:${key}`);

  const groups: Parameters<typeof buildHexPaths>[0] = [];

  if (groundCover.paths) {
    groups.push(
      { type: "rivers", facings: groundCover.paths.rivers, bridged: true },
      { type: "roads", facings: groundCover.paths.roads }
    );
  }

  if (isMountain) {
    groups.push({
      type: "mountains",
      facings: mountainFacings(neighbourIsMountain(index, hexes, hexesPerRow), edgeKeys),
      spurs: true,
    });
  }

  if (groups.length === 0) {
    return undefined;
  }

  return buildHexPaths(groups, `${seed}:${index}`, edgeKeys);
}
