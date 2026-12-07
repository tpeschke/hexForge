import '../Decor.css'
import getRandom from "../../../../../../../utilities/getRandom";
import mountains from "../images/mountains";
import { useTintedImage } from "../utils/tintImage";
import { useOverlapsClasses } from '../../GeoUtils/checkingCollision';
import shadeColor from '../colors/shadeColor';
import { useMemo } from 'react';

interface Mountain {
    hexIndex: number,
    index: number | string,
    size: number,
    top: number,
    left: number,
    mountain: string,
    isFlipped: boolean
}

export default (hexIndex: number, neighbors: number[], color: string) => {
    return (mountains: React.JSX.Element[], _: any, index: number) => {
        const mainMountain = getMountainObject(hexIndex, index);

        return [...mountains, <Mountain key={`hex-${hexIndex}-mountain-${index}`} neighbors={neighbors} color={color} {...mainMountain} />]
    }
}

export function getMountainObject(hexIndex: number, index: number | string): Mountain {
    const size = getRandom(35, 80);
    const top = getRandom(15 - (size / 2), 15 + (size / 2));
    const left = getRandom((size / 2) - 10, 15 + (size / 2))

        ;
    const mountain = mountains[getRandom(0, mountains.length - 1)];

    const isFlipped = getRandom(0, 1) === 1;

    return {
        hexIndex,
        index,
        size,
        top,
        left,
        mountain,
        isFlipped
    }
}

interface Props extends Mountain {
    neighbors: number[];
    color: string
}

export function Mountain({ hexIndex, index, neighbors, size, top, left, color, mountain, isFlipped }: Props): React.JSX.Element {
    const classes = useMemo(() => {
        const hexes = [hexIndex, ...neighbors];
        return [...hexes.flatMap(h => [`hex-${h}-pool`, `hex-${h}-landmark`, `hex-path-${h}`]), "hex-water"];
    }, [hexIndex, neighbors]);

    const [ref, overlaps, , offset] = useOverlapsClasses<HTMLDivElement>(classes, {
        step: size
    });

    const shade = shadeColor(color, getRandom(-25, 25))

    const tinted = useTintedImage(`${mountain}`, shade);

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
                        height: `${size}px`,
                        width: `${size}px`,
                        objectFit: "contain",
                    }}
                />
            )}
            <div ref={ref} className={"overlap-area mountain" + ` hex-${hexIndex}-mountain`}></div>
        </div>
    )
}