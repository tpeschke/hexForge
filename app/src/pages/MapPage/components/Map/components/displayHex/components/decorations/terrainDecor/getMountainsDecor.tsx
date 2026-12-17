import { Mountain } from '@hexforge/common/interfaces/render/decor';
import '../Decor.css'
import mountains from '../images/mountains';
import { useHexPlacement } from '../../GeoUtils/checkingCollision';
import { useTintedImage } from '../utils/tintImage';
import { useMapLoadUnit } from '../../../mapLoad';

export default (hill: Mountain, hexIndex: number, index: number, neighbors: number[]) => {
    return <MountainComponent key={`hex-${hexIndex}-mountain-${index}`} neighbors={neighbors} {...hill} />
}

interface Props extends Mountain {
    neighbors: number[];
}

export function MountainComponent({ hexIndex, neighbors, imageIndex, size, top, left, color, isFlipped, isRemovable }: Props): React.JSX.Element {
    const { ref, left: x, top: y, visible, ready } = useHexPlacement<HTMLDivElement>(
        hexIndex, neighbors, { left, top }
    )
console.log(imageIndex)
    const mountain = mountains[imageIndex]
    const tinted = useTintedImage(`${mountain}`, color);
    useMapLoadUnit("paths", `mountain-${hexIndex}-${imageIndex}-${left}-${top}`, !!tinted && ready);

    return (
        <div
            style={{
                visibility: (!visible && isRemovable) ? "hidden" : "visible",
                top: `${y ?? top}px`,
                left: `${x ?? left}px`,
                position: "absolute",
                transform: isFlipped ? "scaleX(-1)" : "none",
            }}>
            {tinted && (
                <img
                    src={tinted}
                    alt="mountains"
                    draggable={false}
                    style={{
                        display: "block",
                        height: `${size}px`,
                        width: `${size}px`,
                        objectFit: "contain",
                    }}
                />
            )}
            <div ref={ref} className={"overlap-area mountain" + ` z-index-check-${hexIndex}`}></div>
        </div>
    )
}