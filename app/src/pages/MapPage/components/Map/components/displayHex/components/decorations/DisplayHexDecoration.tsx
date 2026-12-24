import { RenderedHex } from "@hexforge/common/interfaces/hex";
import { useDepthZIndex } from "../GeoUtils/depthSwap";
import getDecorations from "./getDecorations";

interface Props {
    hex: RenderedHex;
    hexesPerRow: number;
}

export default ({ hex, hexesPerRow}: Props) => {
    const { index, neighbors } = hex;
    const isOddRow = Math.ceil((index + 1) / hexesPerRow) % 2;

    const decorations = getDecorations(hex, index)

    // Sort this hex with its neighbors so sprites that spill across a shared
    // edge still compare overlap-area feet, without scanning the whole map.
    useDepthZIndex(
        hex.decorations.length,
        [index, ...neighbors].map((hexIndex) => `z-index-check-${hexIndex}`),
        { root: "#map" },
    )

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