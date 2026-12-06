import type HexInfo from "../../../../interfaces/HexInfo";
import type Label from "../../../../interfaces/LabelInfo";
import DisplayLabel from "../DisplayLabel";
import DisplayBaseHex from "./components/DisplayBaseHex";
import DisplayHexBlur from "./components/DisplayHexBlur";
import DisplayHexDecoration from "./components/DisplayHexDecoration";
import DisplayPath from "./components/DisplayPath";
import DisplayWater from "./components/DisplayWater";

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
                <>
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
                            hexesPerRow={hexesPerRow}
                        />
                    ))}
                </>
            </div>
        </div>
    );
}