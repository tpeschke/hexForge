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
import { useDepthZIndex } from "./components/GeoUtils/depthSwap";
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
    showHexOnDisplay: boolean
}

export default ({
    renderedMap,
    labels,
    rows,
    hexesPerRow,
    showHexOnDisplay
}: Props) => {
    const { isMapReady } = useMapLoad();

    // One pass for the whole map so trees, mountains, and other sprites share a
    // stacking order based on their overlap-area feet, including across hexes.
    useDepthZIndex(renderedMap?.hexes.length ?? 0, ["z-index-check"], { root: "#map" });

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
                    hexes.map((hex) => (
                        <DisplayHexDecoration
                            key={`${hex.id}-decor`}
                            hex={hex}
                            hexesPerRow={hexesPerRow}
                        />
                    ))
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
                />
            ))
        )
    }, [showHexOnDisplay, renderedMap, hexesPerRow])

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
