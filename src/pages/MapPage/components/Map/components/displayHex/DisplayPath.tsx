import "../Hex.css";
import type HexInfo from "../../../../interfaces/HexInfo";
import RenderPath from "./components/path/RenderPath";
import { buildHexPaths } from "./components/path/utils/pathGeometry";
import { hexEdgeKeys } from "./components/path/utils/hexEdgeKeys";
import { useLayoutEffect, useMemo } from "react";

interface Props {
    hex: HexInfo;
    hexesPerRow: number;
}

export default function DisplayPath({ hex, hexesPerRow }: Props) {
    useLayoutEffect(() => {
        window.dispatchEvent(new Event("river-drawn"));
    });

    const { index, groundCover } = hex;

    const edgeKeys = useMemo(() => hexEdgeKeys(index, hexesPerRow), [index, hexesPerRow]);

    // Built together so roads route around rivers. Later groups draw on top.
    const layers = useMemo(
        () =>
            buildHexPaths(
                [
                    { type: "rivers", facings: groundCover.paths?.rivers, bridged: true },
                    { type: "roads", facings: groundCover.paths?.roads },
                ],
                `${index}`,
                edgeKeys
            ),
        [groundCover.paths, index, edgeKeys]
    );

    const isOddRow = Math.ceil((index + 1) / hexesPerRow) % 2;

    const left = (index % hexesPerRow) * 108 + (!isOddRow ? 13 : -41);
    const top = Math.floor(index / hexesPerRow) * 31 - 35;

    if (!groundCover.paths) {
        return null;
    }

    return (
        <div
            className="square path"
            style={{
                left: `${left}px`,
                top: `${top}px`
            }}
        >
            <RenderPath layers={layers.rivers} hexIndex={`${index}`} />
            <RenderPath layers={layers.roads} pathType="roads" hexIndex={`${index}`} />
        </div>
    );
}