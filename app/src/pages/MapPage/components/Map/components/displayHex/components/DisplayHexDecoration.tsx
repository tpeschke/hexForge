import { useEffect, useState } from "react";
import type HexInfo from "../../../../../interfaces/HexInfo";
import getDecorations from "./decorations/getDecorations";
import type { ColorObject } from "./interfaces/color";
import { useDepthZIndex } from "./GeoUtils/depthSwap";
import { Rng } from "../../../../../utilities/getRandom";

interface Props {
    hex: HexInfo;
    hexesPerRow: number;
    neighborIndices: (index: number) => number[];
    colorPalette: ColorObject;
    rng: Rng
}

export default ({ hex, hexesPerRow, neighborIndices, colorPalette, rng }: Props) => {
    const { index, groundCover } = hex;
    const isOddRow = Math.ceil((index + 1) / hexesPerRow) % 2;

    const decorations = getDecorations(rng, groundCover, index, neighborIndices(index), colorPalette)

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