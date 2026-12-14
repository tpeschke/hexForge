import '../Decor.css'
import { useTintedImage } from "../utils/tintImage";
import { useOverlapsClasses } from '../../GeoUtils/checkingCollision';
import { Boulder } from "@hexforge/common/interfaces/render/decor";
import boulders from '../images/boulders';

export default (bigBush: Boulder, hexIndex: number, index: number) => {
    return <BoulderComponent key={`hex-${hexIndex}-boulder-${index}`} {...bigBush} />
}

export function BoulderComponent({ hexIndex, size, top, left, color, imageIndex, isFlipped }: Boulder): React.JSX.Element {
    const [ref, overlaps, , offset] = useOverlapsClasses<HTMLDivElement>([`hex-${hexIndex}-landmark`, `hex-path-${hexIndex}`, 'hex-water']);

    const bush = boulders[imageIndex]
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