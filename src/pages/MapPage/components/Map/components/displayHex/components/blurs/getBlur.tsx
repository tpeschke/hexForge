import { FOREST, HILLS, MOUNTAINS, type Terrain } from "../../../../../../interfaces/HexInterfaces/terrain";
import getRandom, { getRandomWeighted } from "../../../../../../utilities/getRandom";

import blur1 from "./blur1.png";
import blur2 from "./blur2.png";
import blur3 from "./blur3.png";
import blur4 from "./blur4.png";
import blur5 from "./blur5.png";

import colorDictionary from "../decorations/colors/colorDictionary";
import { useTintedImage } from "../decorations/utils/tintImage";

export default (hexIndex: number, background: Terrain, mountainColor: string, hillColor: string) => {
    if (background === FOREST || background === HILLS || background === MOUNTAINS) {
        return Array.from({ length: getRandomWeighted([1, 2, 2, 2, 2, 3]) }).map((_: any, index: number) => <Blur hexIndex={hexIndex} index={index} background={background} mountainColor={mountainColor} hillColor={hillColor} />);
    }
    return Array.from({ length: getRandomWeighted([0, 1, 1, 1, 2]) }).map((_: any, index: number) => <Blur hexIndex={hexIndex} index={index} />);
}

const blurs: string[] = [blur1, blur2, blur3, blur4, blur5]
const colors: string[] = ['black', ...colorDictionary.dirt]

function getColors(background?: Terrain, mountainColor?: string, hillColor?: string) {
    if (background === FOREST) {
        return colorDictionary.plants[0]
    } else if (background === HILLS && hillColor) {
        return hillColor
    } else if (background === MOUNTAINS && mountainColor) {
        return mountainColor
    }

    return colors[getRandom(0, colors.length - 1)];
}

function Blur({ hexIndex, index, background, mountainColor, hillColor }: { hexIndex: number, index: number, background?: Terrain, mountainColor?: string, hillColor?: string }): React.JSX.Element {
    const size = getRandom(10, 125);
    const top = background ? '0' : getRandom(-24, 24 - size) + 'px';
    const left = background ? '0' : getRandom(-24, 24 - size) + 'px';

    const blurImage =  background ? blurs[0] : blurs[getRandom(0, blurs.length - 1)];

    const color = getColors(background, mountainColor, hillColor)

    const tinted = useTintedImage(`${blurImage}`, color);

    const opacity = background ? Math.random() * (1 - 0.5) + 0.5 : Math.random() * (0.3 - 0.05) + 0.05;
    const blur = background ? Math.random() * (2 - 1) + 1 : Math.random() * (5 - 0.2) + 0.2;

    const isFlipped = getRandom(0, 1) === 1;
    const rotate = getRandom(0, 360);
    const scale = getRandom(0.5, 3);

    return (
        <div
            key={`hex-${hexIndex}-blur-${index}-size-${getRandom(0, 1000)}`}
            className={`hex-${hexIndex}-blur-${index}`}
            style={{
                top: `${top}`,
                left: `${left}`,
                position: "absolute",
                filter: `blur(${blur}rem)`,
                zIndex: 1,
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