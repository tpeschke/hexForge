import './Decor.css'
import getRandom, { getRandomWeighted } from "../../../../../../utilities/getRandom";
import hills from "./images/hills";
import { useTintedImage } from "./utils/tintImage";
import colorDictionary from './colors/colorDictionary';
import { useOverlapsClasses } from '../GeoUtils/checkingCollision';

interface Hill {
    hexIndex: number,
    index: number | string,
    size: number,
    top: number,
    left: number,
    color: string,
    hill: string,
    isFlipped: boolean
}

export default (hexIndex: number) => {
    return (hills: React.JSX.Element[], _: any, index: number) => {
        const mainHill = getHillObject(hexIndex, index);

        const sideHills = Array.from({ length: getRandomWeighted([1, 2, 3, 3, 4]) }).map((_: any, sideIndex: number) => {
            return <Hill key={`hex-${hexIndex}-hill-${index}-${sideIndex}`} {...getHillObject(hexIndex, `${index}-${sideIndex}`, mainHill.top, mainHill.left)} />
        });

        return [...hills, <Hill key={`hex-${hexIndex}-hill-${index}`} {...mainHill} />, ...sideHills]
    }
}

export function getHillObject(hexIndex: number, index: number | string, mainTop?: number, mainLeft?: number): Hill {
    const size = mainTop ? getRandom(45, 60) : getRandom(25, 45);
    const top = mainTop ? getRandom(mainTop - 3, mainTop - 8) : getRandom(20 - (size / 2), 115 - (size / 2));
    const left = mainLeft ? getRandom(mainLeft + 3, mainLeft - 3) : getRandom(20 - (size / 2), 115 - (size / 2));

    const color = colorDictionary.dirt[getRandom(0, colorDictionary.dirt.length - 1)];
    const hill = hills[getRandom(0, hills.length - 1)];

    const isFlipped = getRandom(0, 1) === 1;

    return {
        hexIndex,
        index,
        size,
        top,
        left,
        color,
        hill,
        isFlipped
    }
}

export function Hill({ hexIndex, index, size, top, left, color, hill, isFlipped }: Hill): React.JSX.Element {
    const [ref, overlaps, , offset] = useOverlapsClasses<HTMLDivElement>([`hex-${hexIndex}-landmark`, `hex-path-${hexIndex}`, 'hex-water'], {
        step: size
    });

    const tinted = useTintedImage(`${hill}`, color);

    const yOffsetIsAcceptable = top + (offset?.y ?? 0) > 12 || top + (offset?.y ?? 0) < 74
    const xOffsetIsAcceptable = top + (offset?.x ?? 0) > 27 || top + (offset?.x ?? 0) < 98

    if (overlaps || offset === null || !yOffsetIsAcceptable || !xOffsetIsAcceptable) {
        return <></>
    }

    return (
        <div
            key={`hex-${hexIndex}-hill-${index}`}
            style={{
                top: `${top + (offset?.y ?? 0)}px`,
                left: `${left + (offset?.x ?? 0)}px`,
                position: "absolute",
                transform: isFlipped ? "scaleX(-1)" : "none",
            }}>
            {tinted && (
                <img
                    src={tinted}
                    alt="hills"
                    draggable={false}
                    style={{
                        display: "block",
                        height: `${size}px`,
                        width: `${size}px`,
                        objectFit: "contain",
                    }}
                />
            )}
            <div ref={ref} className={"overlap-area hill" + ` hex-${hexIndex}-hill`}></div>
        </div>
    )
}