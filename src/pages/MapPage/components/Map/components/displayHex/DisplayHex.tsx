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

interface Props {
    seed: number;
    renderedHexes: HexInfo[];
    labels: Label[];
    rows: number;
    hexesPerRow: number;
    zoom: number
}

export default ({
    seed,
    renderedHexes,
    labels,
    rows,
    hexesPerRow,
    zoom
}: Props) => {
    const neighborIndices = useMemo(() => makeHexNeighbors(rows, hexesPerRow), [rows, hexesPerRow]);

    const mountainColor = colorDictionary.stone[getRandom(0, colorDictionary.stone.length - 1)]
    const hillColor = colorDictionary.dirt[getRandom(0, colorDictionary.dirt.length - 1)]

    return (
        <div
            id="map"
            className="map"
            style={{
                height: `${rows * 33}px`,
                width: `${hexesPerRow * 110.5}px`,
                transform: `scale(${zoom})`,
            }}
        >
            <div className="container">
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
                        mountainColor={mountainColor}
                        hillColor={hillColor}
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
                <DisplayWater hexes={renderedHexes} hexesPerRow={hexesPerRow} renderSeed={seed} />
                {renderedHexes.map((hex) => (
                    <DisplayHexDecoration
                        key={hex.id}
                        hex={hex}
                        neighborIndices={neighborIndices}
                        hexesPerRow={hexesPerRow}
                        mountainColor={mountainColor}
                        hillColor={hillColor}
                    />
                ))}
            </div>
        </div>
    );
}