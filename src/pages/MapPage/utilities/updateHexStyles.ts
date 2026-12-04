import type HexInfo from "../interfaces/HexInfo";
import type { LandmarkBackgrounds } from "../interfaces/HexInterfaces/landmark";
import type { TerrainWithSubtype } from "../interfaces/HexInterfaces/terrain";

export default function updateHexStyles(
  id: string,
  background: TerrainWithSubtype
) {
  return (hex: HexInfo): HexInfo => {
    if (hex.id === id) {
      return {
        ...hex,
        groundCover: {
          ...hex.groundCover,
          ...background,
        },
      };
    }

    return hex;
  };
}

export function updateLandmarkHexStyle(
  id: string,
  landmark: LandmarkBackgrounds | null | "remove"
) {
  return (hex: HexInfo): HexInfo => {
    if (hex.id === id && landmark !== "remove") {
      return {
        ...hex,
        groundCover: {
          ...hex.groundCover,
          landmark,
        },
      };
    } else if (hex.id === id) {
      return {
        ...hex,
        groundCover: {
          ...hex.groundCover,
          landmark: null,
        },
      };
    }

    return hex;
  };
}
