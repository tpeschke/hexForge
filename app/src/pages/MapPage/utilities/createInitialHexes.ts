import type HexInfo from "../interfaces/HexInfo";
import { PLAINS } from "../interfaces/HexInterfaces/terrain";
import makeID from "./makeID";

export function createInitialHexes(numberOfInitialHexes: number): HexInfo[] {
  return [...Array(numberOfInitialHexes)].map((_, index) => {
    return {
      id: makeID(25),
      index,
      groundCover: {
        background: PLAINS,
        overlays: [null, null, null, null, null, null],
        facings: [],
      },
      style: {
        background: PLAINS,
        color: "unset",
      },
    };
  });
}
