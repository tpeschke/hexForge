import { LandmarkBackgrounds } from "./landmarks";

export type Terrain = NonVariantTerrain | VariantTerrain;
export type NonVariantTerrain = Swamp | Plains | Hills | Mountains;
export type VariantTerrain = Water | Forest;

export interface TerrainWithSubtype {
  background: Terrain;
  landmark?: LandmarkBackgrounds | null;
  subtype?: SubtypeTypes;
}

export type Water = "water";
export type Swamp = "swamp";
export type Plains = "plains";
export type Hills = "hills";
export type Forest = "forest";
export type Mountains = "mountains";

export const WATER: Water = "water";
export const SWAMP: Swamp = "swamp";
export const PLAINS: Plains = "plains";
export const HILLS: Hills = "hills";
export const FOREST: Forest = "forest";
export const MOUNTAINS: Mountains = "mountains";

export type SubtypeTypes = ForestVariations | WaterVariations | undefined;
export type SubtypesTypesWithoutUndefined = Exclude<SubtypeTypes, undefined>;

export type ForestVariations = Heavy | Light;

export type Heavy = "heavy";
export const HEAVY: Heavy = "heavy";

export type Light = "light";
export const LIGHT: Light = "light";

export type WaterVariations = Island;

export type Island = "island";
export const ISLAND: Island = "island";