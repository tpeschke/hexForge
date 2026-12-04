import type HexInfo from "../interfaces/HexInfo";
import { PLAINS } from "../interfaces/HexInterfaces/terrain";
import plainsVaritions from "./dictionaries/plainsDictionaries/plainsVariations";
import getFromVariationArray from "./getFromVariationArray";
import makeID from "./makeID";
import getFacings from "./populateFacingsAndResetOverlays/utilities/getFacings";

export function createInitialHexes(numberOfInitialHexes: number): HexInfo[] {
  return [...Array(numberOfInitialHexes)].map((_, index) => {
    return {
      id: makeID(25),
      index,
      groundCover: {
        background: PLAINS,
        overlays: [null, null, null, null, null, null],
        facings: getFacings(PLAINS),
      },
      style: {
        background: `no-repeat center/100% url("${getFromVariationArray(
          plainsVaritions
        )}.png")`,
        color: "unset",
      },
    };
  });
}
