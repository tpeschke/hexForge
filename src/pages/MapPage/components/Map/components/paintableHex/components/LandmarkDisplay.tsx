import {
  CITY,
  RUINS,
  TOWER,
  type LandmarkBackgrounds,
} from "../../../../../interfaces/HexInterfaces/landmark";
import cityDefault from "../../../../../utilities/dictionaries/landmarks/cityDefault";
import ruinsDefault from "../../../../../utilities/dictionaries/landmarks/ruinsDefault";
import towerDefault from "../../../../../utilities/dictionaries/landmarks/towerDefault";

interface Props {
  landmark?: LandmarkBackgrounds | null;
}

export default function LandmarkDisplay({ landmark }: Props) {
  const getLandmarkImage = (landmark?: LandmarkBackgrounds | null) => {
    switch (landmark) {
      case CITY:
        return cityDefault;
      case RUINS:
        return ruinsDefault;
      case TOWER:
        return towerDefault;
      default:
        return null;
    }
  };

  const landmarkImage = getLandmarkImage(landmark);

  if (!landmarkImage) return <></>;

  return (
    <div
      className="hex inner-square"
      style={{
        background: `no-repeat center/50% url("${landmarkImage}.png")`,
      }}
    ></div>
  );
}
