import '../Decor.css'
import { useTintedImage } from "../utils/tintImage";
import { useOverlapsClasses } from '../../GeoUtils/checkingCollision';
import { Bush } from "@hexforge/common/interfaces/render/decor";
import bushes from '../images/bushes';

export default (bush: Bush, hexIndex: number, index: number) => {
    return <BushComponent key={`hex-${hexIndex}-bush-${index}`} {...bush} />
}

export function BushComponent({ hexIndex, size, top, left, color, imageIndex, isFlipped }: Bush): React.JSX.Element {
    const [ref, overlaps, , offset] = useOverlapsClasses<HTMLDivElement>([`hex-${hexIndex}-landmark`, `hex-path-${hexIndex}`, 'hex-water']);

    const bush = bushes[imageIndex]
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