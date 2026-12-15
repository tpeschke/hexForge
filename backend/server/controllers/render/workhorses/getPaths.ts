/**
 * Pure path-layer generation. No React, no DOM, so it can run on the server
 * (to populate `RenderedHex.paths`) or on the client.
 */
import HexInfo from "@hexforge/common/interfaces/hex";
import { hexEdgeKeys } from "./paths/hexEdgeKeys";
import { buildHexPaths } from "./paths/pathGeometry";
import { PathLayers } from "@hexforge/common/interfaces/render/pathTypes";

export function getPaths(
  hex: Pick<HexInfo, "index" | "groundCover">,
  hexesPerRow: number,
  seed: string | number = 0
): PathLayers | undefined {
  const { index, groundCover } = hex;
  if (!groundCover.paths) {
    return undefined;
  }

  const edgeKeys = hexEdgeKeys(index, hexesPerRow).map((key) => `${seed}:${key}`);

  return buildHexPaths(
    [
      { type: "rivers", facings: groundCover.paths.rivers, bridged: true, spurs: true },
      { type: "roads", facings: groundCover.paths.roads, spurs: true },
    ],
    `${seed}:${index}`,
    edgeKeys
  );
}
