import './Decor.css'
import getRandom, { getRandomWeighted } from "../../../../../../utilities/getRandom";
import mountains from "./images/mountains";
import { useTintedImage } from "./utils/tintImage";
import colorDictionary from './colors/colorDictionary';
import { useOverlapsClasses } from '../GeoUtils/checkingCollision';

interface Mountain {
    hexIndex: number,
    index: number | string,
    size: number,
    top: number,
    left: number,
    color: string,
    mountain: string,
    isFlipped: boolean
}

export default (hexIndex: number) => {
    return (mountains: React.JSX.Element[], _: any, index: number) => {
        const mainMountain = getMountainObject(hexIndex, index);

        const sideMountains = Array.from({ length: getRandomWeighted([1, 2, 3, 3, 4]) }).map((_: any, sideIndex: number) => {
            return <Mountain key={`hex-${hexIndex}-mountain-${index}-${sideIndex}`} {...getMountainObject(hexIndex, `${index}-${sideIndex}`, mainMountain.top, mainMountain.left)} />
        });

        return [...mountains, <Mountain key={`hex-${hexIndex}-mountain-${index}`} {...mainMountain} />, ...sideMountains]
    }
}

export function getMountainObject(hexIndex: number, index: number | string, mainTop?: number, mainLeft?: number): Mountain {
    const size = mainTop ? getRandom(20, 35) : getRandom(25, 45);
    const top = mainTop ? getRandom(mainTop - 3, mainTop - 8) : getRandom(20 - (size / 2), 115 - (size / 2));
    const left = mainLeft ? getRandom(mainLeft + 3, mainLeft - 3) : getRandom(20 - (size / 2), 115 - (size / 2));

    const color = colorDictionary.stone[getRandom(0, colorDictionary.stone.length - 1)];
    const mountain = mountains[getRandom(0, mountains.length - 1)];

    const isFlipped = getRandom(0, 1) === 1;

    return {
        hexIndex,
        index,
        size,
        top,
        left,
        color,
        mountain,
        isFlipped
    }
}

export function Mountain({ hexIndex, index, size, top, left, color, mountain, isFlipped }: Mountain): React.JSX.Element {
    const [ref, overlaps, , offset] = useOverlapsClasses<HTMLDivElement>([`hex-${hexIndex}-landmark`, `hex-path-${hexIndex}`, 'hex-water'], {
        step: size
    });

    const tinted = useTintedImage(`${mountain}`, color);

    const yOffsetIsAcceptable = top + (offset?.y ?? 0) > 12 || top + (offset?.y ?? 0) < 74
    const xOffsetIsAcceptable = top + (offset?.x ?? 0) > 27 || top + (offset?.x ?? 0) < 98

    if (overlaps || offset === null || !yOffsetIsAcceptable || !xOffsetIsAcceptable) {
        return <></>
    }

    return (
        <div
            key={`hex-${hexIndex}-mountain-${index}`}
            style={{
                top: `${top + (offset?.y ?? 0)}px`,
                left: `${left + (offset?.x ?? 0)}px`,
                position: "absolute",
                transform: isFlipped ? "scaleX(-1)" : "none",
            }}>
            {tinted && (
                <img
                    src={tinted}
                    alt="mountains"
                    draggable={false}
                    style={{
                        display: "block",
                        height: `${size * 3}px`,
                        width: `${size}px`,
                        objectFit: "contain",
                    }}
                />
            )}
            <div ref={ref} className={"overlap-area mountain" + ` hex-${hexIndex}-mountain`}></div>
        </div>
    )
}