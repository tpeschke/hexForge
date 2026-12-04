import type HexInfo from "../../../../interfaces/HexInfo";
import type { GroundCover, Overlay } from "../../../../interfaces/HexInfo";
import { type Terrain, PLAINS, WATER, HILLS, FOREST, MOUNTAINS } from "../../../../interfaces/HexInterfaces/terrain";
import type { Directions } from "../../dictionaries/OverlayTerrainDictionary";
import getHigherOrLower from "../utilities/getHigherOrLower";
import getOverlayImage from "../utilities/getOverlayImage";

export default function setDirectionOverlay(
  hexToLookAt: HexInfo | undefined,
  index: number,
  centerGroundCover: GroundCover,
  direction: Directions
) {
  if (!hexToLookAt) {
    return null;
  }

  const {
    background: centerBackground,
    facings: centerFacings,
    subtype: centerSubtype,
  } = centerGroundCover;
  const centerFacing = centerFacings ? centerFacings[index] : null;

  const {
    facings: facingsToLookAt,
    background: backgroundToLookAt,
    subtype: subtypeToLookAt,
  } = hexToLookAt.groundCover;

  const hexesDontMatch = backgroundToLookAt !== centerBackground;

  let overlays: (Overlay | null | undefined)[] =
    hexToLookAt.groundCover.overlays;

  if (!hexesDontMatch) {
    const background = getOverlayImage(
      backgroundToLookAt,
      direction,
      subtypeToLookAt
    );

    if (background) {
      overlays[index] = {
        background,
      };
    }
  } else if (centerFacing === 1 && facingsToLookAt[index] === 0) {
    const order: Terrain[] = [PLAINS, WATER, HILLS, FOREST, MOUNTAINS];
    const background = getOverlayImage(
      backgroundToLookAt,
      direction,
      subtypeToLookAt
    );
    if (background) {
      overlays[index] = {
        background,
      };
    }
  } else if (centerFacing === 0 && facingsToLookAt[index] === 0) {
    overlays[index] = getHigherOrLower(
      backgroundToLookAt,
      centerBackground,
      direction,
      centerSubtype
    );
  } else if (centerFacing === 0 && facingsToLookAt[index] === 1) {
    overlays[index] = getHigherOrLower(
      backgroundToLookAt,
      centerBackground,
      direction,
      centerSubtype
    );
  }

  hexToLookAt = {
    ...hexToLookAt,
    groundCover: {
      ...hexToLookAt.groundCover,
      overlays,
    },
  };
}
