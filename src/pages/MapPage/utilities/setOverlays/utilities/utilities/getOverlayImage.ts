import type { LandmarkBackgrounds } from "../../../../interfaces/HexInterfaces/landmark";
import { type Terrain, type SubtypeTypes, PLAINS, FOREST } from "../../../../interfaces/HexInterfaces/terrain";
import getFromVariationArray from "../../../getFromVariationArray";
import { type Directions, terrainBorderVariationDictionary, terrainBorderDictionary, type TerrainBorderDictionary } from "../../dictionaries/OverlayTerrainDictionary";

export default function getOverlayImage(
  background: Terrain | LandmarkBackgrounds,
  direction: Directions,
  subtype?: SubtypeTypes | null
): string | undefined {
  const overlayOptions = getDictionary(background, direction, subtype);
  return formatOverlay(overlayOptions);
}

function getDictionary(
  background: Terrain | LandmarkBackgrounds = PLAINS,
  direction: Directions,
  subtype?: SubtypeTypes | null
): string | string[] {
  if (background === FOREST) {
    if (subtype) {
      return terrainBorderVariationDictionary[background][subtype][direction];
    }
    return terrainBorderVariationDictionary[background].light[direction];
  }
  return terrainBorderDictionary[background][direction];
}

export function getOverlayImageViaDictionary(
  borderDictionary: TerrainBorderDictionary,
  direction: Directions
) {
  const overlayOptions = borderDictionary[direction];
  return formatOverlay(overlayOptions);
}

function formatOverlay(overlayOptions: string | string[]) {
  if (typeof overlayOptions === "string" && overlayOptions !== "") {
    return `no-repeat center/100% url("${overlayOptions}.png")`;
  } else if (typeof overlayOptions === "string") {
    return undefined;
  }

  return `no-repeat center/100% url("${getFromVariationArray(
    overlayOptions
  )}.png")`;
}
