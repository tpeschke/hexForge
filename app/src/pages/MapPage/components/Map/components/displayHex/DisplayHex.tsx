import { useMemo } from "react";
import type Label from "../../../../interfaces/LabelInfo";
import DisplayLabel from "../DisplayLabel";
import DisplayBaseHex from "./components/DisplayBaseHex";
import DisplayHexBlur from "./components/blurs/DisplayHexBlur";
import DisplayHexDecoration from "./components/decorations/DisplayHexDecoration";
import DisplayPath from "./components/path/DisplayPath";
import DisplayWater from "./components/DisplayWater";
import { getMapSize } from "../utils/multiplicationAmounts";
import DisplayHexBorders from "./components/DisplayHexBorders";
import { RenderedMap } from "@hexforge/common/interfaces/map";
import { planMountainRidges } from "../../../../../../../../backend/server/controllers/render/workhorses/getPaths";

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

        return (
            <>
                {
                    hexes.map((hex) => (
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
                    hexes.map((hex) => (
                        <DisplayHexBlur
                            key={`${hex.id}-blur`}
                            hex={hex}
                            hexesPerRow={hexesPerRow}
                        />
                    ))
                }
                {
                    hexes.map((hex) => (
                        <DisplayPath
                            key={`${hex.id}-path`}
                            hex={hex}
                            hexes={hexes}
                            hexesPerRow={hexesPerRow}
                            seed={seed}
                            mountainColor={mountainColor}
                            mountainPlan={mountainPlan}
                        />
                    ))
                }

                <DisplayWater
                    hexes={hexes}
                    hexesPerRow={hexesPerRow}
                    renderSeed={seed}
                    swampColors={swampColors}
                />

                {
                    hexes.map((hex) => (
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
