import "../Hex.css";
import "../Hex-Colors.css";
import baseHex from './terrainImages/baseHex.png'
import swampDefault from './terrainImages/swamp.png'
import forestDefault from "./terrainImages/forest.png";
import hillsDefault from './terrainImages/hills.png'
import mountainsDefault from './terrainImages/mountains.png'
import {
  FOREST,
  HILLS,
  MOUNTAINS,
  SWAMP,
  WATER,
  type TerrainWithSubtype,
} from "../../../../interfaces/HexInterfaces/terrain";
import LandmarkDisplay from "./components/LandmarkDisplay";
import PathDot from "./components/PathDot";
import type HexInfo from "../../../../interfaces/HexInfo";
import colorDictionary from "../displayHex/components/decorations/colors/colorDictionary";

interface Props {
  hex: HexInfo;
  hexesPerRow: number;
  updateHex: Function;
  showHexPosition: boolean;
}

export default function PaintableHex({
  hex,
  updateHex,
  hexesPerRow,
  showHexPosition,
}: Props) {
  const { id, index, style, groundCover } = hex;

  const isOddRow = Math.ceil((index + 1) / hexesPerRow) % 2;

  const isOddColumn = Math.floor(index / hexesPerRow) % 2 === 1;
  const column =
    (index % hexesPerRow) +
    1 +
    Math.floor(index % hexesPerRow) +
    (isOddColumn ? 1 : 0);
  const row = Math.floor(index / 14) + 1;

  const left = (index % hexesPerRow) * 108 + (!isOddRow ? 54 : 0);
  const top = Math.floor(index / hexesPerRow) * 31;

  const getDefaultBackground = (terrain: TerrainWithSubtype): { image: string | null, color: string } => {
    switch (terrain.background) {
      case WATER:
        return {
          image: null,
          color: colorDictionary.water[0]
        };
      case SWAMP:
        return {
          image: swampDefault,
          color: colorDictionary.swampWater[0]
        };
      case FOREST:
        return {
          image: forestDefault,
          color: colorDictionary.plants[0]
        };
      case HILLS:
        return {
          image: hillsDefault,
          color: colorDictionary.dirt[0]
        };
      case MOUNTAINS:
        return {
          image: mountainsDefault,
          color: colorDictionary.stone[0]
        };
      default:
        return {
          image: null,
          color: colorDictionary.grass[0]
        };
    }
  };

  const { image, color } = getDefaultBackground(groundCover)

  return (
    <div
      className="hex painting plains"
      style={{
        ...style,
        background: `${color} url(${baseHex}) center / 216% auto no-repeat`,
        backgroundBlendMode: `multiply`,
        WebkitMask: `url(${baseHex}) center / 216% auto no-repeat`,
        mask: `url(${baseHex}) center / 216% auto no-repeat`,
        left: `${left}px`,
        top: `${top}px`,
      }}
      onClick={(_) => updateHex(id, index, true)}
      onMouseOver={(_) => updateHex(id, index)}
    >
      {/* <p className="index">{index}</p> */}
      {showHexPosition && (
        <p className="hex-number">
          {column} - {row}
        </p>
      )}

      <LandmarkDisplay landmark={groundCover.landmark} terrain={image} subtype={groundCover.subtype} />
      <PathDot paths={groundCover.paths?.rivers} pathType="rivers" />
      <PathDot paths={groundCover.paths?.roads} pathType="roads" offset={7} />
    </div>
  );
}
