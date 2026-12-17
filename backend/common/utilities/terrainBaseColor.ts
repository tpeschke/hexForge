import {
  FOREST,
  HILLS,
  IslandLandCover,
  MOUNTAINS,
  MARSH,
  Terrain,
  WATER,
} from "../interfaces/hexInnards/terrain";

/**
 * First swatch for each terrain — keep in sync with
 * `backend/server/controllers/render/colors/colorDictionary`.
 */
const TERRAIN_BASE_COLORS: Record<string, string> = {
  [WATER]: "#6e93b8",
  [MARSH]: "#c5e383",
  [FOREST]: "#7aa345",
  [HILLS]: "#c7a754",
  [MOUNTAINS]: "#b4924b",
  plains: "#9aca67",
};

/**
 * Base multiply color for a terrain type (paint view markers).
 * Matches the colours PaintableHex already uses for land brushes.
 */
export function terrainBaseColor(terrain: Terrain | undefined): string {
  if (!terrain) return TERRAIN_BASE_COLORS.plains;
  return TERRAIN_BASE_COLORS[terrain] ?? TERRAIN_BASE_COLORS.plains;
}

/** Paint-view marker colour for nested island cover; omitted = plains green. */
export function islandLandBaseColor(
  islandTerrain: IslandLandCover | undefined
): string {
  return terrainBaseColor(islandTerrain?.background);
}
