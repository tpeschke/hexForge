import '../Decor.css'
import getRandom from "../../../../../../../utilities/getRandom";
import { useOverlapsClasses } from "../../GeoUtils/checkingCollision";
import { useTintedImage } from "../utils/tintImage";
import { useMemo } from 'react';
import { swampGrasses, swampPools } from '../images/swamp/swampPieces';
import shadeColor from '../colors/shadeColor';
import colorDictionary from '../colors/colorDictionary';

interface Swamp {
    hexIndex: number,
    index: number | string,
    size: number,
    top: number,
    left: number,
    swamp: string,
    isFlipped: boolean
}

export default (hexIndex: number, neighbors: number[], color: string) => {
    return (swampPieces: React.JSX.Element[], _: any, index: number) => {
        if (swampPieces.length <= 1) {
            return [...swampPieces, <SwampPool key={`hex-${hexIndex}-swamp-${index}`} neighbors={neighbors} color={color} {...getPoolObject(hexIndex, index)} />]
        }
        
        return [...swampPieces, <SwampGrass key={`hex-${hexIndex}-swamp-${index}`} neighbors={neighbors} color={color} {...getGrassObject(hexIndex, index)} />]
    }
}

function getGrassObject(hexIndex: number, index: number | string): Swamp {
    const size = getRandom(20, 30);
    const top = getRandom(34 - (size / 2), 52 + (size / 2));
    const left = getRandom(32 + (size / 2), 56 + (size / 2))

    const swamp = swampGrasses[getRandom(0, swampGrasses.length - 1)];

    const isFlipped = getRandom(0, 1) === 1;

    return {
        hexIndex,
        index,
        size,
        top,
        left,
        swamp,
        isFlipped
    }
}

interface Props extends Swamp {
    neighbors: number[],
    color: string
}

function SwampGrass({ hexIndex, index, neighbors, size, top, left, swamp, isFlipped }: Props): React.JSX.Element {
    const classes = useMemo(() => {
        const hexes = [hexIndex, ...neighbors];
        return [...hexes.flatMap(h => [`hex-${h}-landmark`, `hex-path-${h}`]), "hex-water"];
    }, [hexIndex, neighbors]);

    const [ref, overlaps, , offset] = useOverlapsClasses<HTMLDivElement>(classes, {
        step: size, maxDistance: size * 2
    });

    const colorOptions = [...colorDictionary.plants, ...colorDictionary.swampWater]
    const color = colorOptions[getRandom(0, colorOptions.length - 1)];
    const tinted = useTintedImage(`${swamp}`, color);

    const yOffsetIsAcceptable = top + (offset?.y ?? 0) > 12 || top + (offset?.y ?? 0) < 74
    const xOffsetIsAcceptable = top + (offset?.x ?? 0) > 27 || top + (offset?.x ?? 0) < 98

    if (overlaps || offset === null || !yOffsetIsAcceptable || !xOffsetIsAcceptable) return <></>

    return (
        <div
            key={`hex-${hexIndex}-pool-${index}`}
            style={{
                top: `${top + (offset?.y ?? 0)}px`,
                left: `${left + (offset?.x ?? 0)}px`,
                position: "absolute",
                transform: isFlipped ? "scaleX(-1)" : "none",
            }}>
            {tinted && (
                <img
                    src={tinted}
                    alt="grass"
                    draggable={false}
                    style={{
                        display: "block",
                        width: `auto`,
                        height: `${size}px`,
                        objectFit: "contain",
                    }}
                />
            )}
            <div ref={ref} className={"overlap-area swamp-grass" + ` hex-${hexIndex}-grass`}></div>
        </div>
    )
}

function getPoolObject(hexIndex: number, index: number | string): Swamp {
    const size = getRandom(20, 30);
    const top = getRandom(34 - (size / 2), 52 + (size / 2));
    const left = getRandom(10 + (size / 2), 38 + (size / 2))

    const swamp = swampPools[getRandom(0, swampPools.length - 1)];

    const isFlipped = getRandom(0, 1) === 1;

    return {
        hexIndex,
        index,
        size,
        top,
        left,
        swamp,
        isFlipped
    }
}

function SwampPool({ hexIndex, index, neighbors, size, top, left, color, swamp, isFlipped }: Props): React.JSX.Element {
    const classes = useMemo(() => {
        const hexes = [hexIndex, ...neighbors];
        return [...hexes.flatMap(h => [`hex-${h}-pool`, `hex-${h}-landmark`, `hex-path-${h}`]), "hex-water"];
    }, [hexIndex, neighbors]);

    const [ref, overlaps, , offset] = useOverlapsClasses<HTMLDivElement>(classes, {
        step: size, maxDistance: size * 2
    });

    const shade = shadeColor(color, getRandom(-25, 25))

    const tinted = useTintedImage(`${swamp}`, shade);

    const yOffsetIsAcceptable = top + (offset?.y ?? 0) > 12 || top + (offset?.y ?? 0) < 74
    const xOffsetIsAcceptable = top + (offset?.x ?? 0) > 27 || top + (offset?.x ?? 0) < 98

    if (overlaps || offset === null || !yOffsetIsAcceptable || !xOffsetIsAcceptable) return <></>

    return (
        <div
            key={`hex-${hexIndex}-pool-${index}`}
            style={{
                top: `${top + (offset?.y ?? 0)}px`,
                left: `${left + (offset?.x ?? 0)}px`,
                position: "absolute",
                transform: isFlipped ? "scaleX(-1)" : "none",
            }}>
            {tinted && (
                <img
                    src={tinted}
                    alt="pool"
                    draggable={false}
                    style={{
                        display: "block",
                        width: `auto`,
                        height: `${size}px`,
                        objectFit: "contain",
                    }}
                />
            )}
            <div ref={ref} className={"overlap-area swamp-pool" + ` hex-${hexIndex}-pool`}></div>
        </div>
    )
}