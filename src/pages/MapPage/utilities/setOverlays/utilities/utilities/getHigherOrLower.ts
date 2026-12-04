import type { Overlay } from "../../../../interfaces/HexInfo";
import { type Terrain, type SubtypeTypes, PLAINS, WATER, HILLS, FOREST, MOUNTAINS } from "../../../../interfaces/HexInterfaces/terrain";
import type { Directions } from "../../dictionaries/OverlayTerrainDictionary";
import getOverlayImage from "./getOverlayImage";

export default function getHigherOrLower(
  centerHexTerrain: Terrain,
  surroundingHexTerrain: Terrain,
  direction: Directions,
  subtype?: SubtypeTypes
): Overlay | null {
  const order: Terrain[] = [PLAINS, WATER, HILLS, FOREST, MOUNTAINS];
  const centerIndex = order.indexOf(centerHexTerrain);
  const surroundingIndex = order.indexOf(surroundingHexTerrain);

  if (centerIndex < surroundingIndex) {
    const background = getOverlayImage(
      surroundingHexTerrain,
      direction,
      subtype
    );

    if (background) {
      return {
        background,
      };
    }
  }

  return null;
}
