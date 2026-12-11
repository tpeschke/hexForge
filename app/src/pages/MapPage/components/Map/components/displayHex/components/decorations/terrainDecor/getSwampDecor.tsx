import '../Decor.css'
import { useOverlapsClasses } from "../../GeoUtils/checkingCollision";
import { useTintedImage } from "../utils/tintImage";
import { useMemo } from 'react';
import { swampGrasses } from '../images/swamp/swampPieces';
import colorDictionary from '../../../../../../../../../../../backend/server/controllers/render/colors/colorDictionary';
import getRandom, { Rng } from '../../../../../../../../../../../backend/server/controllers/render/utils/getRandom';

interface Swamp {
    hexIndex: number,
    index: number | string,
    size: number,
    top: number,
    left: number,
    swamp: string,
    isFlipped: boolean
}

export default (rng: Rng, hexIndex: number, neighbors: number[]) => {
    return (swampPieces: React.JSX.Element[], _: any, index: number) => {        
        return [...swampPieces, <SwampGrass key={`hex-${hexIndex}-swamp-${index}`} neighbors={neighbors} rng={rng} {...getGrassObject(rng, hexIndex, index)} />]
    }
}

function getGrassObject(rng: Rng, hexIndex: number, index: number | string): Swamp {
    const size = getRandom(rng, 10, 25);
    const top = getRandom(rng, 32 - (size / 2), 70 + (size / 2));
    const left = getRandom(rng, 32 + (size / 2), 70 + (size / 2))

    const swamp = swampGrasses[getRandom(rng, 0, swampGrasses.length - 1)];

    const isFlipped = getRandom(rng, 0, 1) === 1;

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
    rng: Rng
    neighbors: number[],
}

function SwampGrass({ rng, hexIndex, index, neighbors, size, top, left, swamp, isFlipped }: Props): React.JSX.Element {
    const classes = useMemo(() => {
        const hexes = [hexIndex, ...neighbors];
        return [...hexes.flatMap(h => [`hex-${h}-landmark`, `hex-path-${h}`]), "hex-water"];
    }, [hexIndex, neighbors]);

    const [ref, overlaps, , offset] = useOverlapsClasses<HTMLDivElement>(classes, {
        step: size, maxDistance: size * 2
    });

    const colorOptions = [...colorDictionary.lushPlants, ...colorDictionary.plants]
    const color = colorOptions[getRandom(rng, 0, colorOptions.length - 1)];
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