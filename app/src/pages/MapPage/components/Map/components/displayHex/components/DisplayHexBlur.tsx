import { RenderedHex } from "@hexforge/common/interfaces/hex";
import Blur from "./blurs/Blur";

interface Props {
    hex: RenderedHex;
    hexesPerRow: number;
}

export default ({ hex, hexesPerRow }: Props) => {
    const { index, blurs } = hex;
    const isOddRow = Math.ceil((index + 1) / hexesPerRow) % 2;

    const left = (index % hexesPerRow) * 108 + (!isOddRow ? 13 : -41);
    const top = Math.floor(index / hexesPerRow) * 31 - 35;

    return (
        <div
            className="square blur"
            style={{ left: `${left}px`, top: `${top}px` }}
        >
            {blurs.map(blur => (
                <Blur hexIndex={0} index={0} blurInfo={blur} />
            ))}
        </div>
    );
}