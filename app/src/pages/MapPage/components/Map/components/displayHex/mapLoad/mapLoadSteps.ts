export const MAP_LOAD_STEPS = [
  "generating",
  "terrain",
  "water",
  "paths",
  "decorations",
] as const;

export type MapLoadStepId = (typeof MAP_LOAD_STEPS)[number];

/** Steps whose work units live in the DisplayHex tree (after the POST). */
export type MapLoadClientStepId = Exclude<MapLoadStepId, "generating">;

export type MapLoadStepStatus = "pending" | "active" | "done";

export const MAP_LOAD_STEP_LABELS: Record<MapLoadStepId, string> = {
  generating: "Generating map data",
  terrain: "Drawing terrain",
  water: "Painting water",
  paths: "Drawing paths",
  decorations: "Placing decorations",
};

/** How long each frontier step keeps its spinner before a checkmark can appear. */
export const MAP_LOAD_SPINNER_MIN_MS = 550;

/** How long a completed step keeps its checkmark before the UI advances. */
export const MAP_LOAD_CHECKMARK_HOLD_MS = 650;

export const HEX_TERRAIN_TEXTURE_URL = "https://i.imgur.com/6E9kSy0.png";
