import "../../Hex.css";
import type HexInfo from "../../../../../interfaces/HexInfo";

interface Props {
  hex: HexInfo;
  hexesPerRow: number;
}

export default function DisplayBaseHex({ hex, hexesPerRow }: Props) {
  const { index, style } = hex;

  const isOddRow = Math.ceil((index + 1) / hexesPerRow) % 2;

  const left = (index % hexesPerRow) * 108 + (!isOddRow ? 13 : -41);
  const top = Math.floor(index / hexesPerRow) * 31 - 35;

  return (
    <div
      className="square"
      data-hex-index={index}
      style={{
        ...style,
        left: `${left}px`,
        top: `${top}px`,
        background: `#7f896a url(https://i.imgur.com/6E9kSy0.png) center / 100% auto no-repeat`,
        backgroundBlendMode: `multiply`,
        WebkitMask: `url(https://i.imgur.com/6E9kSy0.png) center / 100% auto no-repeat`,
        mask: `url(https://i.imgur.com/6E9kSy0.png) center / 100% auto no-repeat`,
      }}
    >
      {/* <p className="index">{index}</p> */}
    </div >
  );
}
