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
import {
    SealClientSteps,
    TerrainTextureLoader,
    useMapLoad,
} from "./mapLoad";
import "./DisplayHex.css";

interface Props {
    renderedMap: RenderedMap | null;
    labels: Label[];
    rows: number;
    hexesPerRow: number;
    showHexOnDisplay: boolean,
    showHexPosition: boolean
}

export default ({
    renderedMap,
    labels,
    rows,
    hexesPerRow,
    showHexOnDisplay,
    showHexPosition
}: Props) => {
    const { isMapReady } = useMapLoad();

    const childComponents = useMemo(() => {
        if (!renderedMap) return null;

        const { seed, hexes, marshColors } = renderedMap

        return (
            <>
                <TerrainTextureLoader />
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
                            hexesPerRow={hexesPerRow}
                            pass="belowWater"
                        />
                    ))
                }

                <DisplayWater
                    hexes={hexes}
                    hexesPerRow={hexesPerRow}
                    renderSeed={seed}
                    marshColors={marshColors}
                />

                {
                    // Roads sit above lakes and marshes; rivers are painted with the water.
                    hexes.map((hex) => (
                        <DisplayPath
                            key={`${hex.id}-road`}
                            hex={hex}
                            hexesPerRow={hexesPerRow}
                            pass="roads"
                        />
                    ))
                }

                {
                    hexes.map((hex) => (
                        <DisplayHexDecoration
                            key={`${hex.id}-decor`}
                            hex={hex}
                            hexesPerRow={hexesPerRow}
                        />
                    ))
                }
                {
                    hexes.map((hex) => {
                        const name = hex.groundCover.landmarkLabel?.trim() ?? ""
                        if (!hex.groundCover.landmark || !name) return null

                        // Same display square origin as DisplayHexDecoration
                        // (108 / 31 stagger, 140×133). Center the name under
                        // the landmark, below the city/ruins sprite or lake.
                        const isOddRow = Math.ceil((hex.index + 1) / hexesPerRow) % 2
                        const squareLeft = (hex.index % hexesPerRow) * 108 + (!isOddRow ? 13 : -41)
                        const squareTop = Math.floor(hex.index / hexesPerRow) * 31 - 35

                        return (
                            <h4
                                key={`${hex.id}-landmark-label`}
                                className="landmark-label white"
                                style={{
                                    left: `${squareLeft + 70}px`,
                                    top: `${squareTop + 100}px`,
                                }}
                            >
                                {name}
                            </h4>
                        )
                    })
                }
                <SealClientSteps renderKey={seed} />
            </>
        )
    }, [renderedMap, labels, hexesPerRow])

    const hexBorders = useMemo(() => {
        if (!renderedMap) return null;

        return (
            showHexOnDisplay && renderedMap.hexes.map((hex) => (
                <DisplayHexBorders
                    key={`${hex.id}-border`}
                    hex={hex}
                    hexesPerRow={hexesPerRow}
                    showHexPosition={showHexPosition}
                />
            )
            ))
    }, [showHexOnDisplay, showHexPosition, renderedMap, hexesPerRow])

    const { container } = getMapSize(rows, hexesPerRow)

    if (!renderedMap) {
        return null;
    }

    return (
        <div
            id="map"
            className={"map" + (isMapReady ? " map--revealed" : " map--loading")}
            aria-hidden={!isMapReady}
        >
            <div className="container" style={container}>
                {childComponents}
                {hexBorders}
            </div>
        </div>
    );
}
