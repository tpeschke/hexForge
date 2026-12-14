import '../Decor.css'
import { useTintedImage } from "../utils/tintImage";
import { useOverlapsClasses } from '../../GeoUtils/checkingCollision';
import { LongGrass } from "@hexforge/common/interfaces/render/decor";
import { longGrasses } from '../images/bushes';

export default (longGrass: LongGrass, hexIndex: number, index: number) => {
    return <LongGrassComponent key={`hex-${hexIndex}-long-grass-${index}`} {...longGrass} />
}

export function LongGrassComponent({ hexIndex, size, top, left, color, imageIndex, isFlipped }: LongGrass): React.JSX.Element {
    const [ref, overlaps, , offset] = useOverlapsClasses<HTMLDivElement>([`hex-${hexIndex}-landmark`, `hex-path-${hexIndex}`, 'hex-water']);

    const bush = longGrasses[imageIndex]
    const tinted = useTintedImage(`${bush}`, color);

    if (overlaps || offset === null) {
        return <></>
    }

    return (
        <div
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
                    alt="long grass"
                    draggable={false}
                    style={{
                        display: "block",
                        height: `${size}px`,
                        width: `${size}px`,
                        objectFit: "contain",
                    }}
                />
            )}
            <div ref={ref} className={"overlap-area"  + ` hex-${hexIndex}-long-grass`}></div>
        </div>
    )
}