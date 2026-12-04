import {
  CITY,
  type LandmarkBackgrounds,
  RUINS,
  TOWER,
} from "../../../interfaces/HexInterfaces/landmark";
import mountain1Pieces from "./noLandmark/mountain1Pieces";

const mountainDictionary: string[][] = [mountain1Pieces];

const getMountainDictionary = (landmark?: LandmarkBackgrounds | null) => {
  switch (landmark) {
    case CITY:
    case RUINS:
    case TOWER:
    default:
      return mountainDictionary;
  }
};

export default getMountainDictionary;
