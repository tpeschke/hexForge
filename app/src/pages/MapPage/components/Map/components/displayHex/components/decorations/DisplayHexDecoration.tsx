import { RenderedHex } from "@hexforge/common/interfaces/hex";
import { useDepthZIndex } from "../GeoUtils/depthSwap";
import getDecorations from "./getDecorations";
import { NeighorIndices } from "@hexforge/common/interfaces/map";

interface Props {
    hex: RenderedHex;
    hexesPerRow: number;
    neighborIndices: NeighorIndices;
}

export default ({ hex, hexesPerRow, neighborIndices}: Props) => {
    const { index } = hex;
    const isOddRow = Math.ceil((index + 1) / hexesPerRow) % 2;

    const decorations = getDecorations(hex, index, neighborIndices)

    useDepthZIndex(decorations.length, [`hex-${index}-pool`, `hex-${index}-grass`, `hex-${index}-tree`, `hex-${index}-hill`, `hex-${index}-mountain`, `hex-${index}-landmark`], { root: "#map" });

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