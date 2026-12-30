/**
 * Pure path-layer generation. No React, no DOM, so it can run on the server
 * (to populate `RenderedHex.paths`) or on the client.
 */
import HexInfo from "@hexforge/common/interfaces/hex";
import { MOUNTAINS } from "@hexforge/common/interfaces/hexInnards/terrain";
import { PathGroup, PathLayers } from "@hexforge/common/interfaces/render/pathTypes";
import { hexEdgeKeys } from "./paths/hexEdgeKeys";
import { planMountainRidges } from "./paths/mountainRidge";
import { buildHexPaths } from "./paths/pathGeometry";

export async function getPaths(
  hex: Pick<HexInfo, "index" | "groundCover">,
  hexesPerRow: number,
  seed: string | number = 0,
  allHexes?: Pick<HexInfo, "groundCover">[],
  /** Precomputed mountain facings for this hex (from `planMountainRidges`). */
  mountainFacings?: number[]
): Promise<PathLayers | undefined> {
  return new Promise(resolve => {
    const { index, groundCover } = hex;
    const isMountain = groundCover.background === MOUNTAINS;

    if (!groundCover.paths && !isMountain) {
      resolve(undefined);
    }

    const edgeKeys = hexEdgeKeys(index, hexesPerRow).map((key) => `${seed}:${key}`);
    const groups: PathGroup<"rivers" | "roads" | "mountains">[] = [];

    // Mountains sit under rivers/roads so crossings and bridges stay unchanged.
    if (isMountain) {
      const facings =
        mountainFacings ??
        (allHexes ? planMountainRidges(allHexes, hexesPerRow, seed)[index] : [0, 0, 0, 0, 0, 0]);
      groups.push({
        type: "mountains",
        facings,
        spurs: "ridge",
        calm: true,
      });
    }

    if (groundCover.paths) {
      groups.push(
        { type: "rivers", facings: groundCover.paths.rivers, bridged: true },
        // Calmer routes wander less, so a rendered road bends in wider curves.
        { type: "roads", facings: groundCover.paths.roads, calm: true }
      );
    }

    if (groups.length === 0) {
      resolve(undefined);
    }

    resolve(buildHexPaths(groups, `${seed}:${index}`, edgeKeys));
  })
}

export { planMountainRidges };
