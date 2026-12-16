import HexInfo from "@hexforge/common/interfaces/hex";
import {
  SWAMP,
  WATER,
} from "@hexforge/common/interfaces/hexInnards/terrain";
import { hexEdgeNeighborIndices } from "@hexforge/common/utilities/hexGrid";
import {
  emptyCoastlineFacings,
  type CoastlineFacings,
} from "@hexforge/common/interfaces/hexInnards/coastline";

/** Water / swamp count as lake body — coastline only belongs on land-facing edges. */
export function isLakeBodyHex(hex: HexInfo | undefined | null): boolean {
  if (!hex) return false;
  const bg = hex.groundCover.background;
  return bg === WATER || bg === SWAMP;
}

/**
 * True when facing `facing` (0=up clockwise) does not border another water/swamp
 * hex. Map-border edges (no neighbour) count as coastal.
 */
export function isCoastalFacing(
  hexIndex: number,
  facing: number,
  hexes: HexInfo[],
  hexesPerRow: number
): boolean {
  if (facing < 0 || facing > 5) return false;
  const neighbours = hexEdgeNeighborIndices(hexIndex, hexesPerRow, hexes.length);
  const n = neighbours[facing];
  if (n == null) return true;
  const other = hexes.find((h) => h.index === n);
  return !isLakeBodyHex(other);
}

/** Per-facing coastal mask for a hex. */
export function coastalFacingMask(
  hexIndex: number,
  hexes: HexInfo[],
  hexesPerRow: number
): boolean[] {
  return [0, 1, 2, 3, 4, 5].map((facing) =>
    isCoastalFacing(hexIndex, facing, hexes, hexesPerRow)
  );
}

/** Zero out painted coastline values on water–water (non-coastal) facings. */
export function stripNonCoastalFacings(
  facings: CoastlineFacings | undefined,
  hexIndex: number,
  hexes: HexInfo[],
  hexesPerRow: number
): CoastlineFacings | undefined {
  if (!facings) return facings;
  const mask = coastalFacingMask(hexIndex, hexes, hexesPerRow);
  let changed = false;
  const next = [...facings] as CoastlineFacings;
  for (let i = 0; i < 6; i++) {
    if (!mask[i] && next[i] !== 0) {
      next[i] = 0;
      changed = true;
    }
  }
  if (!changed) return facings;
  if (next.every((v) => v === 0)) return emptyCoastlineFacings();
  return next;
}
