import "../Hex.css";
import "../Hex-Colors.css";
import forestHeavyDefault from "../../../../utilities/dictionaries/forestDictionaries/forestHeavyDefault";
import hillDefault from "../../../../utilities/dictionaries/hillDictionaries/hillDefault";
import plainsVaritions from "../../../../utilities/dictionaries/plainsDictionaries/plainsVariations";
import waterDefault from "../../../../utilities/dictionaries/waterDefault";
import forestLightDefault from "../../../../utilities/dictionaries/forestDictionaries/forestLightDefault";
import {
  HILLS,
  FOREST,
  WATER,
  LIGHT,
  MOUNTAINS,
  type SubtypeTypes,
  type TerrainWithSubtype,
} from "../../../../interfaces/HexInterfaces/terrain";
import LandmarkDisplay from "./components/LandmarkDisplay";
import mountainDefault from "../../../../utilities/dictionaries/mountainDictionaries/mountainDefault";
import PathDot from "./components/PathDot";
import type HexInfo from "../../../../interfaces/HexInfo";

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

  const getDefaultBackground = (background: any) => {
    return getDefaultTerrain(background);
  };

  const getDefaultTerrain = (terrain: TerrainWithSubtype) => {
    switch (terrain.background) {
      case HILLS:
        return hillDefault;
      case FOREST:
        return getForestDefault(terrain.subtype);
      case WATER:
        return waterDefault;
      case MOUNTAINS:
        return mountainDefault;
      default:
        return plainsVaritions[0];
    }
  };

  const getForestDefault = (subtype?: SubtypeTypes) => {
    switch (subtype) {
      case LIGHT:
        return forestLightDefault;
      default:
        return forestHeavyDefault;
    }
  };

  return (
    <div
      className="hex painting plains"
      style={{
        ...style,
        background: `#7f896a url(${getDefaultBackground({
          background: groundCover.background,
          landmark: groundCover.landmark,
          subtype: groundCover.subtype,
        })}.png) center / 216% auto no-repeat`,
        backgroundBlendMode: `multiply`,
        WebkitMask: `url(https://i.imgur.com/6E9kSy0.png) center / 216% auto no-repeat`,
        mask: `url(https://i.imgur.com/6E9kSy0.png) center / 216% auto no-repeat`,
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

      <LandmarkDisplay landmark={groundCover.landmark} />
      <PathDot paths={groundCover.paths?.rivers} pathType="rivers" />
      <PathDot paths={groundCover.paths?.roads} pathType="roads" offset={6} />
    </div>
  );
}
