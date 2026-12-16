import '../Decor.css'
import { useTintedImage } from "../utils/tintImage";
import { BushBig } from "@hexforge/common/interfaces/render/decor";
import { bigBushes } from '../images/bushes';
import { useHexPlacement } from '../../GeoUtils/checkingCollision';
import { useMapLoadUnit } from '../../../mapLoad';

export default (bigBush: BushBig, hexIndex: number, index: number, neighbors: number[]) => {
    return <BigBushComponent key={`hex-${hexIndex}-big-bush-${index}`} neighbors={neighbors} {...bigBush} />
}

interface Props extends BushBig {
    neighbors: number[]
}

export function BigBushComponent({ neighbors, hexIndex, size, top, left, color, imageIndex, isFlipped }: Props): React.JSX.Element {
    const { ref, left: x, top: y, visible, ready } = useHexPlacement<HTMLDivElement>(
        hexIndex, neighbors, { left, top, maxDistance: size * 2 }
    )

    const bush = bigBushes[imageIndex]
    const tinted = useTintedImage(`${bush}`, color);
    useMapLoadUnit("decorations", `big-bush-${hexIndex}-${imageIndex}-${left}-${top}`, !!tinted && ready);

    return (
        <div
            style={{
                visibility: visible ? "visible" : "hidden",
                top: `${y ?? top}px`,
                left: `${x ?? left}px`,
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
            <div ref={ref} className={"overlap-area" + ` z-index-check-${hexIndex}`}></div>
        </div>
    )
}