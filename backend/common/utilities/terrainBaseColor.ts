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
  [WATER]: "#425f73",
  [MARSH]: "#4f5d3a",
  [FOREST]: "rgb(72 78 57)",
  [HILLS]: "#d8d262",
  [MOUNTAINS]: "#696969",
  plains: "#7f896a",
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
