import HexInfo from "@hexforge/common/interfaces/hex";
import {
  WATER,
  isWaterIslandSubtype,
} from "@hexforge/common/interfaces/hexInnards/terrain";
import { islandLandBaseColor } from "@hexforge/common/utilities/terrainBaseColor";
import "../../Hex.css";

interface Props {
  hex: HexInfo;
  hexesPerRow: number;
}

export default function DisplayBaseHex({ hex, hexesPerRow }: Props) {
  const { index, groundCover } = hex;

  const isOddRow = Math.ceil((index + 1) / hexesPerRow) % 2;

  const left = (index % hexesPerRow) * 108 + (!isOddRow ? 13 : -41);
  const top = Math.floor(index / hexesPerRow) * 31 - 35;

  const isIsland =
    groundCover.background === WATER &&
    isWaterIslandSubtype(groundCover.subtype);
  // Island land holes reveal this base; tint from nested cover when set.
  const baseColor = isIsland
    ? islandLandBaseColor(groundCover.islandTerrain)
    : "#7f896a";

  return (
    <div
      className="square"
      data-hex-index={index}
      style={{
        left: `${left}px`,
        top: `${top}px`,
        background: `${baseColor} url(https://i.imgur.com/6E9kSy0.png) center / 100% auto no-repeat`,
        backgroundBlendMode: `multiply`,
        WebkitMask: `url(https://i.imgur.com/6E9kSy0.png) center / 100% auto no-repeat`,
        mask: `url(https://i.imgur.com/6E9kSy0.png) center / 100% auto no-repeat`,
      }}
    >
      {/* <p className="index">{index}</p> */}
    </div>
  );
}
