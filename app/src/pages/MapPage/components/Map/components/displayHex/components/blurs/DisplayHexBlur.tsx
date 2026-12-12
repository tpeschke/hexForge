import { RenderedHex } from "@hexforge/common/interfaces/hex";
import Blur from "./Blur";

interface Props {
    hex: RenderedHex;
    hexesPerRow: number;
}

export default ({ hex, hexesPerRow }: Props) => {
    const { index: hexIndex, blurs } = hex;
    const isOddRow = Math.ceil((hexIndex + 1) / hexesPerRow) % 2;

    const left = (hexIndex % hexesPerRow) * 108 + (!isOddRow ? 13 : -41);
    const top = Math.floor(hexIndex / hexesPerRow) * 31 - 35;

    return (
        <div
            className="square blur"
            style={{ left: `${left}px`, top: `${top}px` }}
        >
            {blurs.map((blur, index) => (
                <Blur key={`hex-${hexIndex}-blur-${index}-size-${blur.size}`} hexIndex={hexIndex} index={index} blurInfo={blur} />
            ))}
        </div>
    );
}