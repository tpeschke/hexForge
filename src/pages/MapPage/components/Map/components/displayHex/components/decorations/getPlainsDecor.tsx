import './Decor.css'
import getRandom, { getRandomWeighted } from "../../../../../../utilities/getRandom";
import { useOverlapsClasses } from "../utils/checkingCollision";
import bushes from "./images/bushes";
import { useTintedImage } from "./utils/tintImage";

interface Bush {
    hexIndex: number,
    index: number | string,
    size: number,
    top: number,
    left: number,
    color: string,
    bush: string,
    isFlipped: boolean
}

export default (hexIndex: number) => {
    return (bushes: React.JSX.Element[], _: any, index: number) => {
        const mainBush = getBushObject(hexIndex, index);

        const sideBushes = Array.from({ length: getRandomWeighted([0, 1, 1, 2]) }).map((_: any, sideIndex: number) => {
            return <Bush key={`hex-${hexIndex}-bush-${index}-${sideIndex}`} {...getBushObject(hexIndex, `${index}-${sideIndex}`, mainBush.top, mainBush.left)} />
        });

        return [...bushes, <Bush key={`hex-${hexIndex}-bush-${index}`} {...mainBush} />, ...sideBushes]
    }
}


const colors: string[] = ['rgb(72 78 57)', 'rgb(52, 56, 41)', 'rgb(89, 97, 70)', 'rgb(78, 72, 57)', 'rgb(127, 131, 84)']

export function getBushObject(hexIndex: number, index: number | string, mainTop?: number, mainLeft?: number): Bush {
    const size = getRandom(15, 25);
    const top = mainTop ? getRandom(mainTop - 2, mainTop - 3) : getRandom(37 - (size / 2), 115 - (size / 2));
    const left = mainLeft ? getRandom(mainLeft + 3, mainLeft - 3) : getRandom(37 - (size / 2), 115 - (size / 2));

    const color = colors[getRandom(0, colors.length - 1)];
    const bush = bushes[getRandom(0, bushes.length - 1)];

    const isFlipped = getRandom(0, 1) === 1;

    return {
        hexIndex,
        index,
        size,
        top,
        left,
        color,
        bush,
        isFlipped
    }
}

export function Bush({ hexIndex, index, size, top, left, color, bush, isFlipped }: Bush): React.JSX.Element {
    const [ref, overlaps] = useOverlapsClasses<HTMLDivElement>([`hex-${hexIndex}-landmark`, `hex-path-${hexIndex}`]);

    const tinted = useTintedImage(`${bush}`, color);

    if (overlaps) {
        return <></>
    }

    return (
        <div
            key={`hex-${hexIndex}-bush-${index}`}
            style={{
                top: `${top}px`,
                left: `${left}px`,
                position: "absolute",
                transform: isFlipped ? "scaleX(-1)" : "none",
                zIndex: 1
            }}>
            {tinted && (
                <img
                    src={tinted}
                    alt="tree"
                    draggable={false}
                    style={{
                        display: "block",
                        height: `${size}px`,
                        width: `${size}px`,
                        objectFit: "contain",
                    }}
                />
            )}
            <div ref={ref} className="overlap-area"></div>
        </div>
    )
}