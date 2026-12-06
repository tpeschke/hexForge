import type HexInfo from "../../../../../interfaces/HexInfo";
import getBlur from "./blurs/getBlur";
import { useDepthZIndex } from "./GeoUtils/depthSwap";

interface Props {
    hex: HexInfo;
    hexesPerRow: number;
    mountainColor: string;
    hillColor: string
}


export default ({ hex, hexesPerRow, mountainColor, hillColor }: Props) => {
    const { index, groundCover } = hex;
    const { background } = groundCover;
    const isOddRow = Math.ceil((index + 1) / hexesPerRow) % 2;

    const left = (index % hexesPerRow) * 108 + (!isOddRow ? 13 : -41);
    const top = Math.floor(index / hexesPerRow) * 31 - 35;

    useDepthZIndex([`hex-${index}-tree`, `hex-${index}-mountain`, `hex-${index}-hill`, `hex-${index}-landmark`], { root: "#map" });

    return (
        <div
            className="square blur"
            style={{ left: `${left}px`, top: `${top}px` }}
        >
            {...getBlur(index, background, mountainColor, hillColor)}
        </div>
    );
}