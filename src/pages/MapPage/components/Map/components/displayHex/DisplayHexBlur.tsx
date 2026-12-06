import type HexInfo from "../../../../interfaces/HexInfo";
import getBlur from "./components/getBlur";
import { useDepthZIndex } from "./components/GeoUtils/depthSwap";

interface Props {
    hex: HexInfo;
    hexesPerRow: number;
}


export default ({ hex, hexesPerRow }: Props) => {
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
            {...getBlur(index, background)}
        </div>
    );
}