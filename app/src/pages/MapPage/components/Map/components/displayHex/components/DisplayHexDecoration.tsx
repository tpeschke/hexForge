import type HexInfo from "../../../../../interfaces/HexInfo";
import getDecorations from "./decorations/getDecorations";
import type { ColorObject } from "./interfaces/color";

interface Props {
    hex: HexInfo;
    hexesPerRow: number;
    neighborIndices: (index: number) => number[];
    colorPalette: ColorObject;
}


export default ({ hex, hexesPerRow, neighborIndices, colorPalette }: Props) => {
    const { index, groundCover } = hex;
    const isOddRow = Math.ceil((index + 1) / hexesPerRow) % 2;

    const left = (index % hexesPerRow) * 108 + (!isOddRow ? 13 : -41);
    const top = Math.floor(index / hexesPerRow) * 31 - 35;

    return (
        <div
            className="square decor"
            style={{ left: `${left}px`, top: `${top}px` }}
        >
            {...getDecorations(groundCover, index, neighborIndices(index), colorPalette)}
        </div>
    );
}