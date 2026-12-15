import HexInfo from "@hexforge/common/interfaces/hex";
import "../../Hex.css";

interface Props {
  hex: HexInfo;
  hexesPerRow: number;
}

export default function DisplayBaseHex({ hex, hexesPerRow }: Props) {
  const { index } = hex;

  const isOddRow = Math.ceil((index + 1) / hexesPerRow) % 2;

  const left = (index % hexesPerRow) * 108 + (!isOddRow ? 13 : -41);
  const top = Math.floor(index / hexesPerRow) * 31 - 35;

  // Uniform plains base for every hex. Island land colour is painted into the
  // lake canvas (not revealed through transparent holes) so multi-hex islands
  // don't show hex-tile seams.
  return (
    <div
      className="square"
      data-hex-index={index}
      style={{
        left: `${left}px`,
        top: `${top}px`,
        background: `#7f896a url(https://i.imgur.com/6E9kSy0.png) center / 100% auto no-repeat`,
        backgroundBlendMode: `multiply`,
        WebkitMask: `url(https://i.imgur.com/6E9kSy0.png) center / 100% auto no-repeat`,
        mask: `url(https://i.imgur.com/6E9kSy0.png) center / 100% auto no-repeat`,
      }}
    >
      {/* <p className="index">{index}</p> */}
    </div>
  );
}
