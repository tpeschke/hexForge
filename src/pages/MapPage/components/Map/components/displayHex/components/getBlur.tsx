import type { Terrain } from "../../../../../interfaces/HexInterfaces/terrain";
import getRandom, { getRandomWeighted } from "../../../../../utilities/getRandom";

import blur1 from "./blurs/blur1.png";
import blur2 from "./blurs/blur2.png";
import blur3 from "./blurs/blur3.png";
import blur4 from "./blurs/blur4.png";
import blur5 from "./blurs/blur5.png";
import colorDictionary from "./decorations/colors/colorDictionary";
import { useTintedImage } from "./decorations/utils/tintImage";

export default (hexIndex: number, background: Terrain) => {
    if (background === "forest") {
        return Array.from({ length: getRandomWeighted([1, 1, 1, 2, 2, 3]) }).map((_: any, index: number) => <Blur hexIndex={hexIndex} index={index} />);
    }
    return Array.from({ length: getRandomWeighted([0, 1, 1, 1, 2]) }).map((_: any, index: number) => <Blur hexIndex={hexIndex} index={index} />);
}

const blurs: string[] = [blur1, blur2, blur3, blur4, blur5]
const colors: string[] = ['black', ...colorDictionary.dirt]

function Blur({ hexIndex, index }: { hexIndex: number, index: number }): React.JSX.Element {
    const size = getRandom(10, 125);
    const top = getRandom(-24, 24 - size);
    const left = getRandom(-24, 24 - size);

    const blurImage = blurs[getRandom(0, blurs.length - 1)];
    const color = colors[getRandom(0, colors.length - 1)];

    const tinted = useTintedImage(`${blurImage}`, color);

    const opacity = Math.random() * (0.3 - 0.05) + 0.05;
    const blur = Math.random() * (5 - 0.2) + 0.2;

    const isFlipped = getRandom(0, 1) === 1;
    const rotate = getRandom(0, 360);
    const scale = getRandom(0.5, 3);

    return (
        <div
            key={`hex-${hexIndex}-blur-${index}-size-${getRandom(0, 1000)}`}
            style={{
                top: `${top}px`,
                left: `${left}px`,
                position: "relative",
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