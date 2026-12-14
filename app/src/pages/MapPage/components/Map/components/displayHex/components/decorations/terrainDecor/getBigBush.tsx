import '../Decor.css'
import { useTintedImage } from "../utils/tintImage";
import { useOverlapsClasses } from '../../GeoUtils/checkingCollision';
import { BushBig } from "@hexforge/common/interfaces/render/decor";
import { bigBushes } from '../images/bushes';

export default (bigBush: BushBig, hexIndex: number, index: number) => {
    return <BigBushComponent key={`hex-${hexIndex}-big-bush-${index}`} {...bigBush} />
}

export function BigBushComponent({ hexIndex, size, top, left, color, imageIndex, isFlipped }: BushBig): React.JSX.Element {
    const [ref, overlaps, , offset] = useOverlapsClasses<HTMLDivElement>([`hex-${hexIndex}-landmark`, `hex-path-${hexIndex}`, 'hex-water']);

    const bush = bigBushes[imageIndex]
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
            <div ref={ref} className={"overlap-area"  + ` z-index-check-${hexIndex}`}></div>
        </div>
    )
}