import { useMemo } from "react";
import type Label from "../../../../interfaces/LabelInfo";
import DisplayLabel from "../DisplayLabel";
import DisplayBaseHex from "./components/DisplayBaseHex";
import DisplayHexBlur from "./components/blurs/DisplayHexBlur";
import DisplayHexDecoration from "./components/decorations/DisplayHexDecoration";
import DisplayPath, { resolveMountainPaths } from "./components/path/DisplayPath";
import DisplayWater from "./components/DisplayWater";
import { getMapSize } from "../utils/multiplicationAmounts";
import DisplayHexBorders from "./components/DisplayHexBorders";
import { RenderedMap } from "@hexforge/common/interfaces/map";
import { MOUNTAINS } from "@hexforge/common/interfaces/hexInnards/terrain";
import { planMountainRidges } from "../../../../../../../../backend/server/controllers/render/workhorses/getPaths";
import { mountainsFromPathLayers } from "../../../../../../../../backend/server/controllers/render/workhorses/paths/mountainPathDecor";
import { createRng } from "../../../../../../../../backend/server/controllers/render/utils/getRandom";

interface Props {
    renderedMap: RenderedMap | null;
    labels: Label[];
    rows: number;
    hexesPerRow: number;
    showHexOnDisplay: boolean
}

export default ({
    renderedMap,
    labels,
    rows,
    hexesPerRow,
    showHexOnDisplay
}: Props) => {
    if (!renderedMap) {
        return <></>
    }

    const childComponents = useMemo(() => {
        const { seed, hexes, swampColors, mountainColor } = renderedMap
        const mountainPlan = planMountainRidges(hexes, hexesPerRow, seed)
        const tint = mountainColor ?? "#808080"

        const displayHexes = hexes.map((hex) => {
            if (hex.groundCover.background !== MOUNTAINS) {
                return hex
            }

            const paths = resolveMountainPaths(hex, hexes, hexesPerRow, seed, mountainPlan)
            const hasMountainDecor = hex.decorations.some((d) => d.type === "mountain")
            if (hasMountainDecor) {
                return { ...hex, paths }
            }

            const mountainDecor = mountainsFromPathLayers(
                paths?.mountains,
                hex.index,
                createRng(seed * 10007 + hex.index),
                tint
            )
            return {
                ...hex,
                paths,
                decorations: [
                    ...hex.decorations.filter((d) => d.type !== "mountain"),
                    ...mountainDecor,
                ],
            }
        })

        return (
            <>
                {
                    displayHexes.map((hex) => (
                        <DisplayBaseHex
                            key={`${hex.id}-base`}
                            hex={hex}
                            hexesPerRow={hexesPerRow}
                        />
                    ))
                }
                {
                    labels.map((label) => (
                        <DisplayLabel key={`${label.id}-label`} label={label} />
                    ))
                }
                {
                    displayHexes.map((hex) => (
                        <DisplayHexBlur
                            key={`${hex.id}-blur`}
                            hex={hex}
                            hexesPerRow={hexesPerRow}
                        />
                    ))
                }
                {
                    displayHexes.map((hex) => (
                        <DisplayPath
                            key={`${hex.id}-path`}
                            hex={hex}
                            hexes={displayHexes}
                            hexesPerRow={hexesPerRow}
                            seed={seed}
                            mountainPlan={mountainPlan}
                        />
                    ))
                }

                <DisplayWater
                    hexes={displayHexes}
                    hexesPerRow={hexesPerRow}
                    renderSeed={seed}
                    swampColors={swampColors}
                />

                {
                    displayHexes.map((hex) => (
                        <DisplayHexDecoration
                            key={`${hex.id}-decor`}
                            hex={hex}
                            hexesPerRow={hexesPerRow}
                        />
                    ))
                }
            </>
        )
    }, [renderedMap])

    const hexBorders = useMemo(() => {
        return (
            showHexOnDisplay && renderedMap.hexes.map((hex) => (
                <DisplayHexBorders
                    key={`${hex.id}-border`}
                    hex={hex}
                    hexesPerRow={hexesPerRow}
                />
            ))
        )
    }, [showHexOnDisplay])

    const { container } = getMapSize(rows, hexesPerRow)

    return (
        <div
            id="map"
            className="map"
        >
            <div className="container" style={container}>
                {childComponents}
                {hexBorders}
            </div>
        </div>
    );
}
