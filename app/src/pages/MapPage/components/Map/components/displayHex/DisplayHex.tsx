import { useMemo } from "react";
import type HexInfo from "../../../../interfaces/HexInfo";
import type Label from "../../../../interfaces/LabelInfo";
import getRandom, { createRng } from "../../../../utilities/getRandom";
import DisplayLabel from "../DisplayLabel";
import colorDictionary from "./components/decorations/colors/colorDictionary";
import DisplayBaseHex from "./components/DisplayBaseHex";
import DisplayHexBlur from "./components/DisplayHexBlur";
import DisplayHexDecoration from "./components/DisplayHexDecoration";
import DisplayPath from "./components/DisplayPath";
import DisplayWater from "./components/DisplayWater";
import { makeHexNeighbors } from "../utils/makeHexNeighbors";
import type { ColorObject } from "./components/interfaces/color";
import { heightMultipler, widthMultipler } from "../utils/multiplicationAmounts";
import DisplayHexBorders from "./components/DisplayHexBorders";

interface Props {
    seed: number;
    renderedHexes: HexInfo[];
    labels: Label[];
    rows: number;
    hexesPerRow: number;
    showHexOnDisplay: boolean
}

export default ({
    seed,
    renderedHexes,
    labels,
    rows,
    hexesPerRow,
    showHexOnDisplay
}: Props) => {
    const neighborIndices = useMemo(() => makeHexNeighbors(rows, hexesPerRow), [rows, hexesPerRow]);
    const childComponents = useMemo(() => {
        const rng = createRng(seed)

        const colorPalette: ColorObject = {
            hillColor: colorDictionary.dirt[getRandom(rng, 0, colorDictionary.dirt.length - 1)],
            mountainColor: colorDictionary.stone[getRandom(rng, 0, colorDictionary.stone.length - 1)]
        }

        const swampArrays: [string, string] = [colorDictionary.water[0], colorDictionary.swampWater[getRandom(rng, 0, colorDictionary.swampWater.length - 1)]]

        return (
            <>
                {
                    renderedHexes.map((hex) => (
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
                    renderedHexes.map((hex) => (
                        <DisplayHexBlur
                            key={`${hex.id}-blur`}
                            hex={hex}
                            hexesPerRow={hexesPerRow}
                            rng={rng}
                            colorPalette={colorPalette}
                        />
                    ))
                }
                {
                    renderedHexes.map((hex) => (
                        <DisplayPath
                            key={`${hex.id}-path`}
                            hex={hex}
                            hexesPerRow={hexesPerRow}
                            seed={seed}
                        />
                    ))
                }

                <DisplayWater
                    hexes={renderedHexes}
                    hexesPerRow={hexesPerRow}
                    renderSeed={seed}
                    swampColors={swampArrays}
                />

                {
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
                }
            </>
        )
    }, [seed])

    const hexBorders = useMemo(() => {
        return (
            showHexOnDisplay && renderedHexes.map((hex) => (
                <DisplayHexBorders
                    key={`${hex.id}-border`}
                    hex={hex}
                    hexesPerRow={hexesPerRow}
                />
            ))
        )
    }, [showHexOnDisplay])

    return (
        <div
            id="map"
            className="map"
        >
            <div className="container" style={{
                height: `${rows * heightMultipler}px`,
                width: `${hexesPerRow * widthMultipler}px`,
            }}>
                {childComponents}
                {hexBorders}
            </div>
        </div>
    );
}