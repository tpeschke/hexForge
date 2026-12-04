import type HexInfo from "../../../../interfaces/HexInfo";
import type { GroundCover, Overlay } from "../../../../interfaces/HexInfo";
import { PLAINS } from "../../../../interfaces/HexInterfaces/terrain";
import { getInOrOut } from "../../../populateFacingsAndResetOverlays/utilities/getFacings";
import type { Directions } from "../../dictionaries/OverlayTerrainDictionary";
import waterBorderDictionary from "../../dictionaries/waterOverlay";
import { getOverlayImageViaDictionary } from "../utilities/getOverlayImage";

export default function setDirectionOverlay(
  hexToLookAt: HexInfo | undefined,
  leftHex: HexInfo | undefined,
  rightHex: HexInfo | undefined,
  index: number,
  centerGroundCover: GroundCover,
  direction: Directions
) {
  if (!hexToLookAt) {
    centerGroundCover.facings[index] = 0;
    return;
  }

  const { background: centerBackground, facings: centerFacings } =
    centerGroundCover;
  const centerFacing = centerFacings ? centerFacings[index] : 1;

  const { background: backgroundToLookAt } = hexToLookAt.groundCover;

  let overlays: (Overlay | null | undefined)[] =
    hexToLookAt.groundCover.overlays;

  if (centerBackground === backgroundToLookAt) {
    centerFacings[index] = 0;
  } else if (
    centerBackground !== backgroundToLookAt &&
    backgroundToLookAt !== PLAINS &&
    centerFacings[index] === 0
  ) {
    centerFacings[index] = 1;
  } else if (centerFacing === 0) {
    const adjacentLeftFacing = leftHex?.groundCover.facings[(index - 1) % 6];
    const adjacentRightFacing = rightHex?.groundCover.facings[(index + 1) % 6];

    const background = getOverlayImageViaDictionary(
      waterBorderDictionary[
        `${
          adjacentLeftFacing === undefined ? getInOrOut() : adjacentLeftFacing
        }${
          adjacentRightFacing === undefined ? getInOrOut() : adjacentRightFacing
        }`
      ],
      direction
    );

    if (background) {
      overlays[index] = {
        background,
      };
    }
  }

  hexToLookAt = {
    ...hexToLookAt,
    groundCover: {
      ...hexToLookAt.groundCover,
      overlays,
    },
  };
}
