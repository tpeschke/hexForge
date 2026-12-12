import { useMemo } from "react";
import type Label from "../../../../interfaces/LabelInfo";
import DisplayLabel from "../DisplayLabel";
import DisplayBaseHex from "./components/DisplayBaseHex";
import DisplayHexBlur from "./components/blurs/DisplayHexBlur";
import DisplayHexDecoration from "./components/DisplayHexDecoration";
import DisplayPath from "./components/DisplayPath";
import DisplayWater from "./components/DisplayWater";
import { getMapSize } from "../utils/multiplicationAmounts";
import DisplayHexBorders from "./components/DisplayHexBorders";
import { RenderedMap } from "@hexforge/common/interfaces/map";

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
        const { hexes } = renderedMap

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
                {/* {
                    renderedHexes.map((hex) => (
                        <DisplayPath
                            key={`${hex.id}-path`}
                            hex={hex}
                            hexesPerRow={hexesPerRow}
                            seed={seed}
                        />
                    ))
                } */}

                {/* <DisplayWater
                    hexes={renderedHexes}
                    hexesPerRow={hexesPerRow}
                    renderSeed={seed}
                    swampColors={swampArrays}
                /> */}

                {/* {
                    renderedHexes.map((hex) => (
                        <DisplayHexDecoration
                            key={`${hex.id}-decor`}
                            hex={hex}
                            neighborIndices={neighborIndices}
                            hexesPerRow={hexesPerRow}
                            colorPalette={colorPalette}
                            rng={rng}
                        />
                    ))
                } */}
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