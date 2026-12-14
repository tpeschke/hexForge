import { RenderedHex } from "@hexforge/common/interfaces/hex";
import { useDepthZIndex } from "../GeoUtils/depthSwap";
import getDecorations from "./getDecorations";

interface Props {
    hex: RenderedHex;
    hexesPerRow: number;
}

export default ({ hex, hexesPerRow}: Props) => {
    const { index } = hex;
    const isOddRow = Math.ceil((index + 1) / hexesPerRow) % 2;

    const decorations = getDecorations(hex, index)

    useDepthZIndex(decorations.length, [`hex-${index}-pool`, `hex-${index}-big-bush`, `hex-${index}-grass`, `hex-${index}-long-grass`, `hex-${index}-boulder`, `hex-${index}-tree`, `hex-${index}-hill`, `hex-${index}-mountain`, `hex-${index}-landmark`], { root: "#map" });

    const left = (index % hexesPerRow) * 108 + (!isOddRow ? 13 : -41);
    const top = Math.floor(index / hexesPerRow) * 31 - 35;

    return (
        <div
            className="square decor"
            style={{ left: `${left}px`, top: `${top}px` }}
        >
            {...decorations}
        </div>
    );
}