import '../Decor.css'
import { useTintedImage } from "../utils/tintImage";
import { useHexPlacement } from '../../GeoUtils/checkingCollision';
import { Bush } from "@hexforge/common/interfaces/render/decor";
import bushes from '../images/bushes';
import { useMapLoadUnit } from '../../../mapLoad';

export default (bush: Bush, hexIndex: number, index: number, neighbors: number[]) => {
    return <BushComponent key={`hex-${hexIndex}-bush-${index}`} neighbors={neighbors} {...bush} />
}

interface Props extends Bush {
    neighbors: number[]
}

export function BushComponent({ opacity, neighbors, hexIndex, size, top, left, color, imageIndex, isFlipped }: Props): React.JSX.Element {
    const { ref, left: x, top: y, visible, ready } = useHexPlacement<HTMLDivElement>(
        hexIndex, neighbors, { left, top, maxDistance: size * 2 }
    )

    const bush = bushes[imageIndex]
    const tinted = useTintedImage(`${bush}`, color);
    useMapLoadUnit("decorations", `bush-${hexIndex}-${imageIndex}-${left}-${top}`, !!tinted && ready);

    return (
        <div
            style={{
                visibility: visible ? "visible" : "hidden",
                top: `${y ?? top}px`,
                left: `${x ?? left}px`,
                position: "absolute",
                transform: isFlipped ? "scaleX(-1)" : "none",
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
                        opacity,
                    }}
                />
            )}
            <div ref={ref} className={"overlap-area bush" + ` z-index-check-${hexIndex}`} style={{
                height: `${size}px`,
                width: `${size}px`,
            }}></div>
        </div>
    )
}