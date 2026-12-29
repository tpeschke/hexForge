import { LandmarkBackgrounds } from "./hexInnards/landmarks";
import {
  CoastlineFacings,
  CoastlineRoughness,
} from "./hexInnards/coastline";
import { Terrain, SubtypeTypes, IslandLandCover } from "./hexInnards/terrain";
import Blur from "./render/blur";
import { DecorItem } from "./render/decor";
import { Layer } from "./render/pathTypes";

export default interface HexInfo {
  id: string;
  index: number;
  groundCover: GroundCover;
}

export interface RenderedHex extends HexInfo {
  neighbors: number[],
  blurs: Blur[],
  paths?: Partial<Record<PathTypes, Layer[]>>;
  decorations: DecorItem[]
}

export type River = 'rivers';
export type Road = 'roads';
export type MountainPath = 'mountains';

export const RIVER: River = 'rivers';
export const ROAD: Road = 'roads';
export const MOUNTAIN_PATH: MountainPath = 'mountains';

/** All path kinds that can appear on a rendered hex. */
export type PathTypes = River | Road | MountainPath;

export type PathTypeObject = {
  rivers: PathFacingOptions[],
  roads: PathFacingOptions[],
  /**
   * Edge links for multi-hex land-in-water strokes (`islands` / `archipelago`).
   * Not drawn as SVG strokes — only used to join components across hexes.
   */
  islands: PathFacingOptions[],
}

export type GroundCover = {
  background: Terrain;
  landmark?: LandmarkBackgrounds | null;
  /** Editable name shown under a landmark. Cleared when the landmark is removed. */
  landmarkLabel?: string;
  subtype?: SubtypeTypes;
  paths?: PathTypeObject;
  /**
   * Land cover for water island subtypes (`island` / `islands` / `archipelago`).
   * Omitted = default plains-like island land.
   */
  islandTerrain?: IslandLandCover;
  /**
   * Per-facing shoreline roughness for plain water / marsh hexes (0=up,
   * clockwise). Omitted facings / omitted field → default look (~5).
   */
  coastlineFacings?: CoastlineFacings;
  /**
   * Whole-body shoreline roughness for water islands
   * (`island` / `islands` / `archipelago`) and landmark lakes (`lake` / `lakes`).
   * Omitted → default look (~5).
   */
  islandCoastline?: CoastlineRoughness;
};

export type PathFacingOptions = 0 | 1