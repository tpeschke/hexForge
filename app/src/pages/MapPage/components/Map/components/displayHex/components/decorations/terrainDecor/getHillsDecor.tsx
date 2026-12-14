import '../Decor.css'
import { Hill, Tree } from '@hexforge/common/interfaces/render/decor';
import { useMemo } from 'react';
import { useOverlapsClasses } from '../../GeoUtils/checkingCollision';
import { useTintedImage } from '../utils/tintImage';
import hills from '../images/hills';

export default (hill: Hill, hexIndex: number, index: number, neighbors: number[]) => {
    return <HillComponent key={`hex-${hexIndex}-hill-${index}`} neighbors={neighbors} {...hill} />
}

interface Props extends Hill {
    neighbors: number[]
}

export function HillComponent({ hexIndex, imageIndex, size, top, left, color, isFlipped }: Props): React.JSX.Element {
    const [ref, overlaps, , offset] = useOverlapsClasses<HTMLDivElement>([`hex-${hexIndex}-landmark`, `hex-path-${hexIndex}`, 'hex-water'], {
        step: size
    });

    const hill = hills[imageIndex]
    const tinted = useTintedImage(`${hill}`, color);

    const yOffsetIsAcceptable = top + (offset?.y ?? 0) > 12 || top + (offset?.y ?? 0) < 74
    const xOffsetIsAcceptable = top + (offset?.x ?? 0) > 27 || top + (offset?.x ?? 0) < 98

    if (overlaps || offset === null || !yOffsetIsAcceptable || !xOffsetIsAcceptable) {
        return <></>
    }

    return (
        <div
            style={{
                top: `${top + (offset?.y ?? 0)}px`,
                left: `${left + (offset?.x ?? 0)}px`,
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