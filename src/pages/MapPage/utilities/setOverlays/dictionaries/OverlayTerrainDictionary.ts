import hillOverlay from "./hillOverlay";
import forestDictionary from "./forestOverlays/forestDictionary";
import mountainOverlay from "./mountainOverlay";
import type { LandmarkBackgrounds } from "../../../interfaces/HexInterfaces/landmark";
import type { NonVariantTerrain, VariantTerrain, SubtypesTypesWithoutUndefined } from "../../../interfaces/HexInterfaces/terrain";

export interface TerrainBorderDictionary {
  n: string | string[];
  ne: string | string[];
  se: string | string[];
  s: string | string[];
  sw: string | string[];
  nw: string | string[];
}

export type Directions = keyof TerrainBorderDictionary;

export const terrainBorderDictionary: {
  [key in NonVariantTerrain | LandmarkBackgrounds]: TerrainBorderDictionary;
} = {
  city: {
    se: "",
    s: "",
    n: "",
    ne: "",
    sw: "",
    nw: "",
  },
  ruins: {
    se: "",
    s: "",
    n: "",
    ne: "",
    sw: "",
    nw: "",
  },
  tower: {
    se: "",
    s: "",
    n: "",
    ne: "",
    sw: "",
    nw: "",
  },
  water: {
    se: "",
    s: "",
    n: "",
    ne: "",
    sw: "",
    nw: "",
  },
  plains: {
    se: "",
    s: "",
    n: "",
    ne: "",
    sw: "",
    nw: "",
  },
  hills: hillOverlay,
  mountains: mountainOverlay,
};

export const terrainBorderVariationDictionary: {
  [key in VariantTerrain]: {
    [key in SubtypesTypesWithoutUndefined]: TerrainBorderDictionary;
  };
} = {
  forest: forestDictionary,
};
