/**
 * Pure path-layer generation. No React, no DOM, so it can run on the server
 * (to populate `RenderedHex.paths`) or on the client.
 */
import HexInfo from "@hexforge/common/interfaces/hex";
import { MOUNTAINS } from "@hexforge/common/interfaces/hexInnards/terrain";
import { PathGroup, PathLayers } from "@hexforge/common/interfaces/render/pathTypes";
import { hexEdgeKeys, hexEdgeNeighborIndices } from "./paths/hexEdgeKeys";
import { buildHexPaths, mountainFacings } from "./paths/pathGeometry";

export function getPaths(
  hex: Pick<HexInfo, "index" | "groundCover">,
  hexesPerRow: number,
  seed: string | number = 0,
  allHexes?: Pick<HexInfo, "groundCover">[]
): PathLayers | undefined {
  const { index, groundCover } = hex;
  const isMountain = groundCover.background === MOUNTAINS;

  if (!groundCover.paths && !isMountain) {
    return undefined;
  }

  const edgeKeys = hexEdgeKeys(index, hexesPerRow).map((key) => `${seed}:${key}`);
  const groups: PathGroup<"rivers" | "roads" | "mountains">[] = [];

  // Mountains sit under rivers/roads so crossings and bridges stay unchanged.
  if (isMountain) {
    const neighbours = allHexes
      ? hexEdgeNeighborIndices(index, hexesPerRow, allHexes.length)
      : [null, null, null, null, null, null];
    const neighbourIsMountain = neighbours.map(
      (n) => n !== null && allHexes?.[n]?.groundCover.background === MOUNTAINS
    );
    groups.push({
      type: "mountains",
      facings: mountainFacings(neighbourIsMountain, edgeKeys),
      spurs: true,
    });
  }

  if (groundCover.paths) {
    groups.push(
      { type: "rivers", facings: groundCover.paths.rivers, bridged: true },
      { type: "roads", facings: groundCover.paths.roads }
    );
  }

  if (groups.length === 0) {
    return undefined;
  }

  return buildHexPaths(groups, `${seed}:${index}`, edgeKeys);
}
