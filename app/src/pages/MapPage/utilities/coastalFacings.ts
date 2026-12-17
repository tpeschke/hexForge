import HexInfo from "@hexforge/common/interfaces/hex";
import {
  MARSH,
  WATER,
} from "@hexforge/common/interfaces/hexInnards/terrain";
import { hexEdgeNeighborIndices } from "@hexforge/common/utilities/hexGrid";
import {
  emptyCoastlineFacings,
  type CoastlineFacings,
} from "@hexforge/common/interfaces/hexInnards/coastline";

/** Water / marsh count as lake body — coastline only belongs on land-facing edges. */
export function isLakeBodyHex(hex: HexInfo | undefined | null): boolean {
  if (!hex) return false;
  const bg = hex.groundCover.background;
  return bg === WATER || bg === MARSH;
}

/**
 * True when facing `facing` (0=up clockwise) does not border another water/marsh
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

/**
 * Snap a pointer facing to the nearest coastal edge on this hex.
 * Makes coastline painting forgiving near corners / water–water neighbours.
 */
export function nearestCoastalFacing(
  hexIndex: number,
  facing: number,
  hexes: HexInfo[],
  hexesPerRow: number
): number | null {
  if (facing < 0 || facing > 5) return null;
  if (isCoastalFacing(hexIndex, facing, hexes, hexesPerRow)) return facing;
  // Prefer immediate neighbours, then further around the hex.
  for (const delta of [1, 5, 2, 4, 3]) {
    const f = (facing + delta) % 6;
    if (isCoastalFacing(hexIndex, f, hexes, hexesPerRow)) return f;
  }
  return null;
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
