import '../Decor.css'
import bushes from "../images/bushes";
import { useTintedImage } from "../utils/tintImage";
import colorDictionary from '../../../../../../../../../../../backend/server/controllers/render/colors/colorDictionary';
import { useOverlapsClasses } from '../../GeoUtils/checkingCollision';
import getRandom, { Rng } from '../../../../../../../../../../../backend/server/controllers/render/utils/getRandom';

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

export default (rng: Rng, hexIndex: number) => {
    return (bushes: React.JSX.Element[], _: any, index: number) => {
        const mainBush = getBushObject(rng, hexIndex, index);

        return [...bushes, <Bush key={`hex-${hexIndex}-bush-${index}`} {...mainBush} />]
    }
}

export function getBushObject(rng: Rng, hexIndex: number, index: number | string, mainTop?: number, mainLeft?: number): Bush {
    const size = getRandom(rng, 40, 50);
    const top = mainTop ? getRandom(rng, mainTop - 2, mainTop - 3) : getRandom(rng, 37 - (size / 2), 115 - (size / 2));
    const left = mainLeft ? getRandom(rng, mainLeft + 3, mainLeft - 3) : getRandom(rng, 37 - (size / 2), 115 - (size / 2));

    const color = colorDictionary.plants[getRandom(rng, 0, colorDictionary.plants.length - 1)];
    const bush = bushes[getRandom(rng, 0, bushes.length - 1)];

    const isFlipped = getRandom(rng, 0, 1) === 1;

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
    const [ref, overlaps, , offset] = useOverlapsClasses<HTMLDivElement>([`hex-${hexIndex}-landmark`, `hex-path-${hexIndex}`, 'hex-water']);

    const tinted = useTintedImage(`${bush}`, color);

    if (overlaps || offset === null) {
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
                    alt="bush"
                    draggable={false}
                    style={{
                        display: "block",
                        height: `${size}px`,
                        width: `${size}px`,
                        objectFit: "contain",
                    }}
                />
            )}
            <div ref={ref} className={"overlap-area bush"} style={{
                height: `${size}px`,
                width: `${size}px`,
            }}></div>
        </div>
    )
}