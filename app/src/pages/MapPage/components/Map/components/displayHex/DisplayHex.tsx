import { useMemo } from "react";
import type HexInfo from "../../../../interfaces/HexInfo";
import type Label from "../../../../interfaces/LabelInfo";
import getRandom from "../../../../utilities/getRandom";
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

interface Props {
    seed: number;
    renderedHexes: HexInfo[];
    labels: Label[];
    rows: number;
    hexesPerRow: number;
}

export default ({
    seed,
    renderedHexes,
    labels,
    rows,
    hexesPerRow,
}: Props) => {
    const neighborIndices = useMemo(() => makeHexNeighbors(rows, hexesPerRow), [rows, hexesPerRow]);
    const childComponents = useMemo(() => {
        const colorPalette: ColorObject = {
            swampWaterColor: colorDictionary.swampWater[getRandom(0, colorDictionary.swampWater.length - 1)],
            hillColor: colorDictionary.dirt[getRandom(0, colorDictionary.dirt.length - 1)],
            mountainColor: colorDictionary.stone[getRandom(0, colorDictionary.stone.length - 1)]
        }

        function getTwoColors(colors: string[]): [string, string] {
            const first = Math.floor(Math.random() * colors.length);
            let second = Math.floor(Math.random() * (colors.length - 1));
            if (second >= first) second++;
            return [colors[first], colors[second]];
        }

        const swampArrays = getTwoColors(colorDictionary.swampWater)

        return (
            <div className="container" style={{
                height: `${rows * heightMultipler}px`,
                width: `${hexesPerRow * widthMultipler}px`,
            }}>
                {renderedHexes.map((hex) => (
                    <DisplayBaseHex
                        key={hex.id}
                        hex={hex}
                        hexesPerRow={hexesPerRow}
                    />
                ))}
                {labels.map((label) => (
                    <DisplayLabel key={label.id} label={label} />
                ))}
                {renderedHexes.map((hex) => (
                    <DisplayHexBlur
                        key={hex.id}
                        hex={hex}
                        hexesPerRow={hexesPerRow}
                        colorPalette={colorPalette}
                    />
                ))}
                {renderedHexes.map((hex) => (
                    <DisplayPath
                        key={hex.id}
                        hex={hex}
                        hexesPerRow={hexesPerRow}
                        seed={seed}
                    />
                ))}

                <DisplayWater
                    hexes={renderedHexes}
                    hexesPerRow={hexesPerRow}
                    renderSeed={seed}
                    swampColors={swampArrays}
                />

                {renderedHexes.map((hex) => (
                    <DisplayHexDecoration
                        key={hex.id}
                        hex={hex}
                        neighborIndices={neighborIndices}
                        hexesPerRow={hexesPerRow}
                        colorPalette={colorPalette}
                    />
                ))}
            </div>
        )
    }, [seed, renderedHexes, labels, rows, hexesPerRow])

    return (
        <div
            id="map"
            className="map"
        >
            {childComponents}
        </div>
    );
}