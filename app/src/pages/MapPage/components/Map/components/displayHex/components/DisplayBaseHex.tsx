import HexInfo from "@hexforge/common/interfaces/hex";
import "../../Hex.css";
import { HEX_TERRAIN_TEXTURE_URL } from "../mapLoad";

interface Props {
  hex: HexInfo;
  hexesPerRow: number;
}

export default function DisplayBaseHex({ hex, hexesPerRow }: Props) {
  const { index } = hex;

  const isOddRow = Math.ceil((index + 1) / hexesPerRow) % 2;

  const left = (index % hexesPerRow) * 108 + (!isOddRow ? 13 : -41);
  const top = Math.floor(index / hexesPerRow) * 31 - 35;

  return (
    <div
      className="square"
      data-hex-index={index}
      style={{
        left: `${left}px`,
        top: `${top}px`,
        background: `#7f896a url(${HEX_TERRAIN_TEXTURE_URL}) center / 100% auto no-repeat`,
        backgroundBlendMode: `multiply`,
        WebkitMask: `url(${HEX_TERRAIN_TEXTURE_URL}) center / 100% auto no-repeat`,
        mask: `url(${HEX_TERRAIN_TEXTURE_URL}) center / 100% auto no-repeat`,
      }}
    >
      {/* <p className="index">{index}</p> */}
    </div >
  );
}
