import { type LandmarkBackgrounds } from "./HexInterfaces/landmark";
import { type Terrain, type SubtypeTypes } from "./HexInterfaces/terrain";

export default interface HexInfo {
  id: string;
  index: number;
  groundCover: GroundCover;
  style: {
    background: string;
    color: string;
  };
}

export type River = 1;
export type Road = 2;

export const RIVER: River = 1;
export const ROAD: Road = 2;

export type PathTypes = 0 | River | Road;

export type GroundCover = {
  background: Terrain;
  landmark?: LandmarkBackgrounds | null;
  subtype?: SubtypeTypes;
  overlays: (Overlay | null | undefined)[];
  facings: (0 | 1)[];
  paths?: PathTypes[];
};

export interface Overlay {
  background: string;
}
