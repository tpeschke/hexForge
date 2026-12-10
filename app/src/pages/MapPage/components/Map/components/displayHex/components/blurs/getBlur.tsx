import { FOREST, HILLS, MOUNTAINS, SWAMP, type Terrain } from "../../../../../../interfaces/HexInterfaces/terrain";

import blur1 from "./blur1.png";
import blur2 from "./blur2.png";
import blur3 from "./blur3.png";
import blur4 from "./blur4.png";
import blur5 from "./blur5.png";

import colorDictionary from "../decorations/colors/colorDictionary";
import { useTintedImage } from "../decorations/utils/tintImage";
import type { ColorObject } from "../interfaces/color";
import getRandom, { Rng } from "../../../../../../utilities/getRandom";

export default (hexIndex: number, background: Terrain, colorPalette: ColorObject, rng: Rng) => {
    if (background === SWAMP || background === FOREST || background === HILLS || background === MOUNTAINS) {
    return Array.from({ length: getRandom(rng, [1, 2, 2, 2, 2, 3]) }).map((_: any, index: number) => <Blur hexIndex={hexIndex} index={index} rng={rng} background={background} colorPalette={colorPalette} />);
    }
    return Array.from({ length: getRandom(rng, [0, 1, 1, 1, 2]) }).map((_: any, index: number) => <Blur hexIndex={hexIndex} index={index} rng={rng} />);
}

const blurs: string[] = [blur1, blur2, blur3, blur4, blur5]
const colors: string[] = ['black', ...colorDictionary.dirt]

function getColors(rng: Rng, background?: Terrain, colorPalette?: ColorObject) {
    if (background === SWAMP) {
        return colorDictionary.dirt[0]
    } else if (background === FOREST) {
        return colorDictionary.plants[0]
    } else if (background === HILLS && colorPalette?.hillColor) {
        return colorPalette.hillColor
    } else if (background === MOUNTAINS && colorPalette?.mountainColor) {
        return colorPalette.mountainColor
    }

    return colors[getRandom(rng, 0, colors.length - 1)];
}

function Blur({ hexIndex, index, background, colorPalette, rng }: { hexIndex: number, index: number, background?: Terrain, colorPalette?: ColorObject, rng: Rng }): React.JSX.Element {
    const size = background ? getRandom(rng, 40, 50) : getRandom(rng, 10, 125);
    const top = background ? '0' : getRandom(rng, -24, 24 - size) + 'px';
    const left = background ? '0' : getRandom(rng, -24, 24 - size) + 'px';

    const blurImage = background ? blurs[0] : blurs[getRandom(rng, 0, blurs.length - 1)];

    const color = getColors(rng, background, colorPalette)

    const tinted = useTintedImage(`${blurImage}`, color);

    const opacity = background ? Math.random() * (1 - 0.5) + 0.5 : Math.random() * (0.3 - 0.05) + 0.05;
    const blur = background ? Math.random() * (2 - 1) + 1 : Math.random() * (5 - 0.2) + 0.2;

    const isFlipped = getRandom(rng, 0, 1) === 1;
    const rotate = getRandom(rng, 0, 360);
    const scale = background ? 2 : getRandom(rng, 0.5, 3);

    return (
        <div
            key={`hex-${hexIndex}-blur-${index}-size-${size}`}
            className={`hex-${hexIndex}-blur-${index}`}
            style={{
                top: `${top}`,
                left: `${left}`,
                position: "absolute",
                filter: `blur(${blur}rem)`,
            }}
        >
            {tinted && (
                <img
                    src={tinted}
                    alt="ground texture"
                    draggable={false}
                    style={{
                        display: "block",
                        opacity,
                        transform: isFlipped ? `rotate(${rotate}deg) scaleX(-1) scale(${scale})` : `rotate(${rotate}deg) scale(${scale})`,
                        height: `${size}px`,
                        width: `${size}px`,
                        objectFit: "contain",
                    }}
                />
            )}
        </div>
    )
}