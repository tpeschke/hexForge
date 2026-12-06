import type HexInfo from "../../../../../interfaces/HexInfo";
import getDecorations from "./decorations/getDecorations";

interface Props {
    hex: HexInfo;
    hexesPerRow: number;
}


export default ({ hex, hexesPerRow }: Props) => {
    const { index, groundCover } = hex;
    const isOddRow = Math.ceil((index + 1) / hexesPerRow) % 2;

    const left = (index % hexesPerRow) * 108 + (!isOddRow ? 13 : -41);
    const top = Math.floor(index / hexesPerRow) * 31 - 35;

    return (
        <div
            className="square decor"
            style={{ left: `${left}px`, top: `${top}px` }}
        >
            {...getDecorations(groundCover, index)}
        </div>
    );
}