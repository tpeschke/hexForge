import {
  CITY,
  type LandmarkBackgrounds,
  RUINS,
  TOWER,
} from "../../../interfaces/HexInterfaces/landmark";
import cityHill1Pieces from "./city/cityHill1Pieces";
import hill1Pieces from "./noLandmarks/hill1Pieces";
import hill2Pieces from "./noLandmarks/hill2Pieces";
import ruinsHill1Pieces from "./ruins/ruinsHill1Pieces";
import towerHill1Pieces from "./tower/towerHill1Pieces";

const hillDictionary: string[][] = [hill1Pieces, hill2Pieces];
const hillCityDictionary: string[][] = [cityHill1Pieces];
const hillRuinsDictionary: string[][] = [ruinsHill1Pieces];
const hillTowerDictionary: string[][] = [towerHill1Pieces];

const getHillDictionary = (landmark?: LandmarkBackgrounds | null) => {
  switch (landmark) {
    case CITY:
      return hillCityDictionary;
    case RUINS:
      return hillRuinsDictionary;
    case TOWER:
      return hillTowerDictionary;
    default:
      return hillDictionary;
  }
};

export default getHillDictionary;
