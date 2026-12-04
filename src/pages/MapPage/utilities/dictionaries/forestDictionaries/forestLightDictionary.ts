import {
  type LandmarkBackgrounds,
  CITY,
  RUINS,
  TOWER,
} from "../../../interfaces/HexInterfaces/landmark";
import cityForestLight1Pieces from "./lightForestPieces/city/cityForestLight1Pieces";
import forestLight1Pieces from "./lightForestPieces/noLandmark/forestLight1Pieces";
import ruinsForestLight1Pieces from "./lightForestPieces/ruins/ruinsForestLight1Pieces";
import towerForestLight1Pieces from "./lightForestPieces/tower/towerForestLight1Pieces";

const forestLightDictionary: string[][] = [forestLight1Pieces];
const forestLightCityDictionary: string[][] = [cityForestLight1Pieces];
const forestLightRuinsDictionary: string[][] = [ruinsForestLight1Pieces];
const forestLightTowerDictionary: string[][] = [towerForestLight1Pieces];

const getForestLightDictionary = (landmark?: LandmarkBackgrounds | null) => {
  switch (landmark) {
    case CITY:
      return forestLightCityDictionary;
    case RUINS:
      return forestLightRuinsDictionary;
    case TOWER:
      return forestLightTowerDictionary;
    default:
      return forestLightDictionary;
  }
};

export default getForestLightDictionary;
