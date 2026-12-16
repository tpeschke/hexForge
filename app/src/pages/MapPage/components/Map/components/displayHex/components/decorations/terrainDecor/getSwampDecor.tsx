import '../Decor.css'
import { useHexPlacement } from '../../GeoUtils/checkingCollision';
import { Swamp } from "@hexforge/common/interfaces/render/decor";
import { useTintedImage } from '../utils/tintImage';
import { swampGrasses } from '../images/swamp/swampPieces';
import { useMapLoadUnit } from '../../../mapLoad';

export default (swamp: Swamp, hexIndex: number, index: number, neighbors: number[]) => {
    return <SwampComponent key={`hex-${hexIndex}-swamp-${index}`} neighbors={neighbors} {...swamp} />
}

interface Props extends Swamp {
    neighbors: number[]
}

function SwampComponent({ neighbors, hexIndex, imageIndex, size, top, left, isFlipped, color }: Props): React.JSX.Element {
    const { ref, left: x, top: y, visible, ready } = useHexPlacement<HTMLDivElement>(
        hexIndex, neighbors, { left, top, maxDistance: size * 2 }
    )

    const image = swampGrasses[imageIndex]
    const tinted = useTintedImage(`${image}`, color);
    useMapLoadUnit("decorations", `swamp-${hexIndex}-${imageIndex}-${left}-${top}`, !!tinted && ready);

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
            <div ref={ref} className={"overlap-area swamp-grass" + ` z-index-check-${hexIndex}`}></div>
        </div>
    )
}