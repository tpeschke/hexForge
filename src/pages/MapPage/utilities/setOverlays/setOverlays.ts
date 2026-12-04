import type HexInfo from "../../interfaces/HexInfo";
import { WATER } from "../../interfaces/HexInterfaces/terrain";
import getNonReliantOverlays from "./utilities/getNonReliantOverlays";
import getReliantOverlays from "./utilities/getReliantOverlays";

export default function setOverlays(
  hex: HexInfo,
  hexes: HexInfo[],
  hexPerRow: number
): HexInfo {
  if (hex.groundCover.background === WATER) {
    getReliantOverlays(hex, hexes, hexPerRow);
  } else {
    getNonReliantOverlays(hex, hexes, hexPerRow);
  }

  return hex;
}
