import { LandmarkBackgrounds } from "./landmarks";

export type Terrain = NonVariantTerrain | VariantTerrain;
export type NonVariantTerrain = Marsh | Plains | Hills | Mountains;
export type VariantTerrain = Water | Forest | Evergreen | Mixed;

export interface TerrainWithSubtype {
  background: Terrain;
  landmark?: LandmarkBackgrounds | null;
  subtype?: SubtypeTypes;
}

export type Water = "water";
export type Marsh = "marsh";
export type Plains = "plains";
export type Hills = "hills";
export type Forest = "forest";
export type Evergreen = "evergreen";
export type Mixed = "mixed";
export type Mountains = "mountains";

export const WATER: Water = "water";
export const MARSH: Marsh = "marsh";
export const PLAINS: Plains = "plains";
export const HILLS: Hills = "hills";
export const FOREST: Forest = "forest";
export const EVERGREEN: Evergreen = "evergreen";
export const MIXED: Mixed = "mixed";
export const MOUNTAINS: Mountains = "mountains";

export type SubtypeTypes = ForestVariations | HillVariations | WaterVariations | undefined;
export type SubtypesTypesWithoutUndefined = Exclude<SubtypeTypes, undefined>;

export type ForestVariations = Heavy | Light;
export type HillVariations = Forest | Evergreen | Mixed

export type Heavy = "heavy";
export const HEAVY: Heavy = "heavy";

export type Light = "light";
export const LIGHT: Light = "light";

export type WaterVariations = Island | Islands | Archipelago;

/** Single-hex island carved inside a water hex. */
export type Island = "island";
export const ISLAND: Island = "island";

/**
 * Multi-hex islands. Painted like terrain, but linked with path-style
 * edge facings so two chains can sit next to each other without merging.
 */
export type Islands = "islands";
export const ISLANDS: Islands = "islands";

/**
 * Multi-hex archipelago: path-linked like Large Island, but carved as
 * 3 or 5 separate islets per hex (may cross linked hex borders).
 */
export type Archipelago = "archipelago";
export const ARCHIPELAGO: Archipelago = "archipelago";

/** Any terrain that can sit on land, including nested island cover. */
export type LandTerrain = Exclude<Terrain, Water>;

/** Land subtypes that nested island cover can keep (forest density / hill trees). */
export type LandCoverSubtype = ForestVariations | HillVariations;

/**
 * Land cover nested on a water island hex. Omitted means default plains-like
 * island land (green base + bushes). Any non-water terrain may nest so new
 * land brushes do not need a separate island type.
 */
export type IslandLandCover = {
  background: LandTerrain;
  subtype?: LandCoverSubtype;
};

/** True for any water subtype that carves land inside a lake hex. */
export function isWaterIslandSubtype(
  subtype: SubtypeTypes | undefined
): subtype is WaterVariations {
  return subtype === ISLAND || subtype === ISLANDS || subtype === ARCHIPELAGO;
}

/** True when a subtype is a land-cover variation rather than a water island kind. */
export function isLandCoverSubtype(
  subtype: SubtypeTypes | undefined
): subtype is LandCoverSubtype {
  return (
    subtype === LIGHT ||
    subtype === HEAVY ||
    subtype === FOREST ||
    subtype === EVERGREEN ||
    subtype === MIXED
  );
}

/**
 * Land the hex should paint and render as.
 * Water-island hexes use nested `islandTerrain`, or plains when that is omitted.
 */
export function effectiveLandCover(groundCover: {
  background: Terrain;
  subtype?: SubtypeTypes;
  islandTerrain?: IslandLandCover;
}): { background: Terrain; subtype?: SubtypeTypes } {
  if (
    groundCover.background === WATER &&
    isWaterIslandSubtype(groundCover.subtype)
  ) {
    if (groundCover.islandTerrain) {
      return {
        background: groundCover.islandTerrain.background,
        subtype: groundCover.islandTerrain.subtype,
      };
    }
    return { background: PLAINS };
  }

  return {
    background: groundCover.background,
    subtype: groundCover.subtype,
  };
}