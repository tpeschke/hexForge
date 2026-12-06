import './LandmarkDisplay.css'
import {
  CITY,
  RUINS,
  TOWER,
  type LandmarkBackgrounds,
} from "../../../../../interfaces/HexInterfaces/landmark";
import cityDefault from "./landmarkImages/city.png";
import ruinsDefault from "./landmarkImages/ruins.png";
import towerDefault from "../../../../../utilities/dictionaries/landmarks/towerDefault";
import type { SubtypeTypes } from '../../../../../interfaces/HexInterfaces/terrain';

interface Props {
  landmark?: LandmarkBackgrounds | null;
  terrain: string | null;
  subtype?: SubtypeTypes
}

export default function LandmarkDisplay({ landmark, terrain, subtype }: Props) {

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

  let landmarkComponent = <></>
  if (landmark) {
    landmarkComponent = (
      <div
        className="icon landmark-image"
        style={{
          background: `#222 url(${landmarkImage}) center / 100% auto no-repeat`,
        }}
      ></div>
    )
  }

  let terrainComponent = <></>
  if (terrain && (subtype && subtype === 'heavy')) {
    terrainComponent = (
      <>
        <div
          className={"icon terrain-image left"}
          style={{
            background: `no-repeat center/100% url("${terrain}")`,
          }}
        ></div>
        <div
          className={"icon terrain-image center"}
          style={{
            background: `no-repeat center/150% url("${terrain}")`,
          }}
        ></div>
        <div
          className={"icon terrain-image right"}
          style={{
            background: `no-repeat center/100% url("${terrain}")`,
          }}
        ></div>
      </>
    )
  } else if (terrain && subtype) {
    terrainComponent = (
      <div
        className={"icon terrain-image" + (landmark ? ' left' : '')}
        style={{
          background: `no-repeat center/100% url("${terrain}")`,
        }}
      ></div>
    )
  }

  return (
    <div className='landmark-display'>
      {terrainComponent}
      {landmarkComponent}
    </div>
  );
}
