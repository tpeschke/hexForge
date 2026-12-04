import "../../Hex-Colors.css";
import getHillDictionary from "../../../../../utilities/dictionaries/hillDictionaries/hillDictionary";
import getFromVariationArray from "../../../../../utilities/getFromVariationArray";
import { Fragment } from "react";
import waterDictionay from "../../../../../utilities/dictionaries/waterDictionaries/waterDictionary";
import {
  WATER,
  FOREST,
  LIGHT,
  HILLS,
  MOUNTAINS,
  type SubtypeTypes,
  type Terrain,
} from "../../../../../interfaces/HexInterfaces/terrain";
import getForestLightDictionary from "../../../../../utilities/dictionaries/forestDictionaries/forestLightDictionary";
import getForestHeavyDictionary from "../../../../../utilities/dictionaries/forestDictionaries/forestHeavyDictionary";
import getPlainsLandmark from "../../../../../utilities/dictionaries/plainsDictionaries/plainsLandmarks";
import getMountainDictionary from "../../../../../utilities/dictionaries/mountainDictionaries/mountainDictionary";
import type { LandmarkBackgrounds } from "../../../../../interfaces/HexInterfaces/landmark";

interface Props {
  background: Terrain;
  landmark?: LandmarkBackgrounds | null;
  subtype?: SubtypeTypes | null;
  facings: (0 | 1)[] | undefined;
}

export default function AssembledBackground({
  background,
  landmark,
  subtype,
  facings = [0, 0, 0, 0, 0, 0],
}: Props) {
  const getPieces = (
    background: Terrain,
    subtype?: SubtypeTypes | null,
    landmark?: LandmarkBackgrounds | null
  ): string[] | string => {
    switch (background) {
      case WATER:
        return getFromVariationArray<string[]>(waterDictionay);
      case FOREST:
        return getForestVariationPieces(subtype, landmark);
      case HILLS:
        return getFromVariationArray<string[]>(getHillDictionary(landmark));
      case MOUNTAINS:
        return getFromVariationArray<string[]>(getMountainDictionary(landmark));
      default:
        return getPlainsLandmark(landmark);
    }
  };

  const getForestVariationPieces = (
    subtype?: SubtypeTypes | null,
    landmark?: LandmarkBackgrounds | null
  ): string[] => {
    switch (subtype) {
      case LIGHT:
        return getFromVariationArray<string[]>(
          getForestLightDictionary(landmark)
        );
      default:
        return getFromVariationArray<string[]>(
          getForestHeavyDictionary(landmark)
        );
    }
  };

  const pieces = getPieces(background, subtype, landmark);

  if (Array.isArray(pieces)) {
    return (
      <>
        {pieces.map((piece, index) => {
          if (facings[index] === 0) {
            return (
              <div
                key={index}
                className="square inner-square"
                style={{
                  background: `no-repeat center/100% url("${piece}.png")`,
                }}
              ></div >
            );
          }
          return <Fragment key={index}></Fragment>;
        })}
      </>
    );
  }

  return (
    <div
      className="square inner-square"
      style={{
        background: `no-repeat center/100% url("${pieces}.png")`,
      }}
    ></div>
  );
}
