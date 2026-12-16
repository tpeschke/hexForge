import '../Decor.css'
import { useTintedImage } from "../utils/tintImage";
import { useHexPlacement } from '../../GeoUtils/checkingCollision';
import { LongGrass } from "@hexforge/common/interfaces/render/decor";
import { longGrasses } from '../images/bushes';
import { useMapLoadUnit } from '../../../mapLoad';

export default (longGrass: LongGrass, hexIndex: number, index: number, neighbors: number[]) => {
    return <LongGrassComponent key={`hex-${hexIndex}-long-grass-${index}`} neighbors={neighbors} {...longGrass} />
}

interface Props extends LongGrass {
    neighbors: number[]
}

export function LongGrassComponent({ neighbors, hexIndex, size, top, left, color, imageIndex, isFlipped }: Props): React.JSX.Element {
    const { ref, left: x, top: y, visible, ready } = useHexPlacement<HTMLDivElement>(
        hexIndex, neighbors, { left, top, maxDistance: size * 2 }
    )
    const bush = longGrasses[imageIndex]
    const tinted = useTintedImage(`${bush}`, color);
    useMapLoadUnit("decorations", `long-grass-${hexIndex}-${imageIndex}-${left}-${top}`, !!tinted && ready);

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