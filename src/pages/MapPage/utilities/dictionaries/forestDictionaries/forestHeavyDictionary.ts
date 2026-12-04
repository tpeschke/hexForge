import {
  type LandmarkBackgrounds,
  CITY,
  RUINS,
  TOWER,
} from "../../../interfaces/HexInterfaces/landmark";
import cityForestHeavy1Pieces from "./heavyForestPieces/city/cityForestHeavy1Pieces";
import forestHeavy1Pieces from "./heavyForestPieces/noLandmark/forestHeavy1Pieces";
import forestHeavy2Pieces from "./heavyForestPieces/noLandmark/forestHeavy2Pieces";
import ruinsForestHeavy1Pieces from "./heavyForestPieces/ruins/ruinsForestHeavy1Pieces";
import towerForestHeavy1Pieces from "./heavyForestPieces/tower/towerForestHeavy1Pieces";

const forestHeavyDictionary: string[][] = [
  forestHeavy1Pieces,
  forestHeavy2Pieces,
];
const cityForestHeavyDictionary: string[][] = [cityForestHeavy1Pieces];
const ruinsForestHeavyDictionary: string[][] = [ruinsForestHeavy1Pieces];
const towerForestHeavyDictionary: string[][] = [towerForestHeavy1Pieces];

const getForestHeavyDictionary = (landmark?: LandmarkBackgrounds | null) => {
  switch (landmark) {
    case CITY:
      return cityForestHeavyDictionary;
    case RUINS:
      return ruinsForestHeavyDictionary;
    case TOWER:
      return towerForestHeavyDictionary;
    default:
      return forestHeavyDictionary;
  }
};

export default getForestHeavyDictionary;
