import type HexInfo from "../../../../../interfaces/HexInfo";
import { Rng } from "../../../../../utilities/getRandom";
import getBlur from "./blurs/getBlur";
import type { ColorObject } from "./interfaces/color";

interface Props {
    hex: HexInfo;
    hexesPerRow: number;
    colorPalette: ColorObject;
    rng: Rng
}


export default ({ hex, hexesPerRow, colorPalette, rng }: Props) => {
    const { index, groundCover } = hex;
    const { background } = groundCover;
    const isOddRow = Math.ceil((index + 1) / hexesPerRow) % 2;

    const left = (index % hexesPerRow) * 108 + (!isOddRow ? 13 : -41);
    const top = Math.floor(index / hexesPerRow) * 31 - 35;
    
    return (
        <div
            className="square blur"
            style={{ left: `${left}px`, top: `${top}px` }}
        >
            {...getBlur(index, background, colorPalette, rng)}
        </div>
    );
}