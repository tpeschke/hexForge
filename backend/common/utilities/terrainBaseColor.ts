import {
  FOREST,
  HILLS,
  IslandLandCover,
  MOUNTAINS,
  MARSH,
  Terrain,
  WATER,
  LIGHT,
  HEAVY,
  SubtypeTypes,
  EVERGREEN,
  MIXED,
} from "../interfaces/hexInnards/terrain";

const PLAINS_COLOR = "#9aca67"

/**
 * First swatch for each terrain — keep in sync with
 * `backend/server/controllers/render/colors/colorDictionary`.
 */
const TERRAIN_BASE_COLORS: Record<string, string | Record<string, string>> = {
  [WATER]: "#6e93b8",
  [MARSH]: "#c5e383",
  [FOREST]: {
    [LIGHT]: "#7aa345",
    [HEAVY]: "#658738"
  },
  [EVERGREEN]: {
    [LIGHT]: "#7aa345",
    [HEAVY]: "#658738"
  },
  [MIXED]: {
    [LIGHT]: "#7aa345",
    [HEAVY]: "#658738"
  },
  [HILLS]: {
    default: "#c7a754",
    [FOREST]: "#88c754",
    [EVERGREEN]: "#88c754",
    [MIXED]: "#88c754"
  },
  [MOUNTAINS]: "#b4924b",
  plains: PLAINS_COLOR,
};

/**
 * Base multiply color for a terrain type (paint view markers).
 * Matches the colours PaintableHex already uses for land brushes.
 * Lookup-table terrains fall back to `default` when subtype is omitted
 * (plain hills), then plains if the key is still missing.
 */
export function terrainBaseColor(terrain: Terrain | undefined, subtype?: SubtypeTypes | 'default'): string {
  if (!terrain) return PLAINS_COLOR;

  const color = TERRAIN_BASE_COLORS[terrain];

  if (typeof color === "string") return color;
  if (!color) return PLAINS_COLOR;

  if (subtype && color[subtype]) return color[subtype];
  return color.default ?? PLAINS_COLOR;
}

/** Paint-view marker colour for nested island cover; omitted = plains green. */
export function islandLandBaseColor(
  islandTerrain: IslandLandCover | undefined
): string {
  return terrainBaseColor(islandTerrain?.background, islandTerrain?.subtype);
}
