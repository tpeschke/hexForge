import '../Decor.css'
import { Hill } from '@hexforge/common/interfaces/render/decor';
import { useHexPlacement } from '../../GeoUtils/checkingCollision';
import { useTintedImage } from '../utils/tintImage';
import hills from '../images/hills';
import { useMapLoadUnit } from '../../../mapLoad';

export default (hill: Hill, hexIndex: number, index: number, neighbors: number[]) => {
    return <HillComponent key={`hex-${hexIndex}-hill-${index}`} neighbors={neighbors} {...hill} />
}

interface Props extends Hill {
    neighbors: number[]
}

export function HillComponent({ neighbors, hexIndex, imageIndex, size, top, left, color, isFlipped }: Props): React.JSX.Element {
    const { ref, left: x, top: y, visible, ready } = useHexPlacement<HTMLDivElement>(
        hexIndex, neighbors, { left, top, maxDistance: size * 2 }
    )

    const hill = hills[imageIndex]
    const tinted = useTintedImage(`${hill}`, color);
    useMapLoadUnit("decorations", `hill-${hexIndex}-${imageIndex}-${left}-${top}`, !!tinted && ready);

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
            <div ref={ref} className={"overlap-area hill" + ` z-index-check-${hexIndex}`}></div>
        </div>
    )
}