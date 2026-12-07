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

export type River = 'rivers';
export type Road = 'roads';

export const RIVER: River = 'rivers';
export const ROAD: Road = 'roads';

export type PathTypes = River | Road;

export type PathTypeObject = {
    rivers: PathFacingOptions[],
    roads: PathFacingOptions[],
  }

export type GroundCover = {
  background: Terrain;
  landmark?: LandmarkBackgrounds | null;
  subtype?: SubtypeTypes;
  overlays: (Overlay | null | undefined)[];
  facings: (0 | 1)[];
  paths?: PathTypeObject;
};

export type PathFacingOptions = 0 | 1

export interface Overlay {
  background: string;
}
