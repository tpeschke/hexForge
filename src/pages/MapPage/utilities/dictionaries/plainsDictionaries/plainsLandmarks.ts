import {
  CITY,
  type LandmarkBackgrounds,
  RUINS,
  TOWER,
} from "../../../interfaces/HexInterfaces/landmark";

const plainsCity = "https://imgur.com/OoEquJo";
const plainsRuins = "https://imgur.com/mpocJZm";
const plainsTower = "https://imgur.com/E1FvA67";

export default function getPlainsLandmark(
  landmark?: LandmarkBackgrounds | null
): string | string[] {
  switch (landmark) {
    case CITY:
      return plainsCity;
    case RUINS:
      return plainsRuins;
    case TOWER:
      return plainsTower;
    default:
      return [];
  }
}
