import type HexInfo from "../../interfaces/HexInfo";
import getFacings from "./utilities/getFacings";

export default function populateFacingsAndResetOverlays(hex: HexInfo): HexInfo {
  return {
    ...hex,
    groundCover: {
      ...hex.groundCover,
      facings: getFacings(hex.groundCover.background),
      overlays: [null, null, null, null, null, null],
    },
  };
}
