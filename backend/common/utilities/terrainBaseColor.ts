import {
  FOREST,
  HILLS,
  IslandLandCover,
  MOUNTAINS,
  SWAMP,
  Terrain,
  WATER,
} from "../interfaces/hexInnards/terrain";

/**
 * First swatch for each terrain — keep in sync with
 * `backend/server/controllers/render/colors/colorDictionary`.
 */
const TERRAIN_BASE_COLORS: Record<string, string> = {
  [WATER]: "#425f73",
  [SWAMP]: "#4f5d3a",
  [FOREST]: "rgb(72 78 57)",
  [HILLS]: "#d8d262",
  [MOUNTAINS]: "#696969",
  plains: "#7f896a",
};

export type TerrainRGB = [number, number, number];

/** Parse `#rgb` / `#rrggbb` / `rgb(r g b)` / `rgb(r, g, b)` into 0–255 channels. */
export function parseCssColor(color: string): TerrainRGB {
  const hex = color.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    let h = hex[1];
    if (h.length === 3) h = h.split("").map((c) => c + c).join("");
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const rgb = color.trim().match(/^rgb\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)\s*\)$/i);
  if (rgb) {
    return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  }
  return [127, 137, 106];
}

/**
 * Base multiply color for a terrain type (paint view + island land holes).
 * Matches the colours PaintableHex already uses for land brushes.
 */
export function terrainBaseColor(terrain: Terrain | undefined): string {
  if (!terrain) return TERRAIN_BASE_COLORS.plains;
  return TERRAIN_BASE_COLORS[terrain] ?? TERRAIN_BASE_COLORS.plains;
}

/**
 * Canvas fill for carved island land.
 * Forest uses plains green so dark tree sprites still contrast; paint-view
 * markers keep the darker forest swatch via `terrainBaseColor`.
 */
export function islandLandBaseColor(
  islandTerrain: IslandLandCover | undefined
): string {
  if (!islandTerrain || islandTerrain.background === FOREST) {
    return TERRAIN_BASE_COLORS.plains;
  }
  return terrainBaseColor(islandTerrain.background);
}

export function islandLandBaseRgb(
  islandTerrain: IslandLandCover | undefined
): TerrainRGB {
  return parseCssColor(islandLandBaseColor(islandTerrain));
}
