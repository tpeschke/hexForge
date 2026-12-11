import '../Decor.css'
import hills from "../images/hills";
import { useTintedImage } from "../utils/tintImage";
import { useOverlapsClasses } from '../../GeoUtils/checkingCollision';
import shadeColor from '../../../../../../../../../../../backend/server/controllers/render/colors/shadeColor';
import getRandom, { Rng } from '../../../../../../../../../../../backend/server/controllers/render/utils/getRandom';

interface Hill {
    hexIndex: number,
    index: number | string,
    size: number,
    top: number,
    left: number,
    hill: string,
    isFlipped: boolean
}

export default (rng: Rng, hexIndex: number, color: string) => {
    return (hills: React.JSX.Element[], _: any, index: number) => {
        const mainHill = getHillObject(rng, hexIndex, index);

        return [...hills, <Hill key={`hex-${hexIndex}-hill-${index}`} rng={rng} color={color} {...mainHill} />]
    }
}

export function getHillObject(rng: Rng, hexIndex: number, index: number | string): Hill {
    const size = getRandom(rng, 25, 45);
    const top = getRandom(rng, 34 - (size / 2), 52 + (size / 2));
    const left = getRandom(rng, 10 + (size / 2), 38 + (size / 2))

    const hill = hills[getRandom(rng, 0, hills.length - 1)];

    const isFlipped = getRandom(rng, 0, 1) === 1;

    return {
        hexIndex,
        index,
        size,
        top,
        left,
        hill,
        isFlipped
    }
}

interface Props extends Hill {
    rng: Function;
    color: string
}

export function Hill({ rng, hexIndex, index, size, top, left, color, hill, isFlipped }: Props): React.JSX.Element {
    const [ref, overlaps, , offset] = useOverlapsClasses<HTMLDivElement>([`hex-${hexIndex}-landmark`, `hex-path-${hexIndex}`, 'hex-water'], {
        step: size
    });

    const shade = shadeColor(color, rng(-35, -10))

    const tinted = useTintedImage(`${hill}`, shade);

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