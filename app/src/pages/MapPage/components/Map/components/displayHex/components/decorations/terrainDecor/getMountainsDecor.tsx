import { useEffect, useState } from 'react';
import { Mountain } from '@hexforge/common/interfaces/render/decor';
import '../Decor.css'
import mountains from '../images/mountains';
import { useHexPlacement } from '../../GeoUtils/checkingCollision';
import { useTintedImage } from '../utils/tintImage';
import { useMapLoadUnit } from '../../../mapLoad';

const MIN_MOUNTAIN_SCALE = 0.45;
const MOUNTAIN_BOUNDS = {
    x: { min: -60, max: 200 },
    y: { min: -60, max: 200 },
};

export default (hill: Mountain, hexIndex: number, index: number, neighbors: number[]) => {
    return <MountainComponent key={`hex-${hexIndex}-mountain-${index}`} neighbors={neighbors} {...hill} />
}

interface Props extends Mountain {
    neighbors: number[];
}

export function MountainComponent({ hexIndex, neighbors, imageIndex, size, top, left, color, groundColor, isFlipped, isRemovable }: Props): React.JSX.Element {
    const [scale, setScale] = useState(1);

    // Paths must clear the painted mountain. The foot box still handles water and landmarks.
    const { ref, left: x, top: y, visible, ready, offset } = useHexPlacement<HTMLDivElement>(
        hexIndex, neighbors, {
            left,
            top,
            maxDistance: size * 2,
            bounds: MOUNTAIN_BOUNDS,
            allPaths: true,
        }
    )

    useEffect(() => {
        setScale(1);
    }, [hexIndex, imageIndex, left, top, size]);

    // Move first. If the painted mountain still has nowhere to go, shrink toward the base and search again.
    useEffect(() => {
        if (!ready || offset !== null || scale <= MIN_MOUNTAIN_SCALE) return;
        setScale(current => Math.max(MIN_MOUNTAIN_SCALE, Math.round((current - 0.1) * 10) / 10));
    }, [ready, offset, scale]);

    const [foot, peak] = mountains[imageIndex]
    const tintedFoot = useTintedImage(`${foot}`, groundColor);
    const tintedPeak = useTintedImage(`${peak}`, color);
    const settled = ready && (offset !== null || scale <= MIN_MOUNTAIN_SCALE);
    useMapLoadUnit("paths", `mountain-${hexIndex}-${imageIndex}-${left}-${top}`, !!tintedPeak && settled);

    const hide = isRemovable && ready && !visible && (offset !== null || scale <= MIN_MOUNTAIN_SCALE);
    const transform = [
        isFlipped ? "scaleX(-1)" : "",
        scale !== 1 ? `scale(${scale})` : "",
    ].filter(Boolean).join(" ") || "none";

    return (
        <div
            style={{
                visibility: hide ? "hidden" : "visible",
                top: `${y ?? top}px`,
                left: `${x ?? left}px`,
                position: "absolute",
                transform,
                transformOrigin: "center bottom",
            }}>
            {(tintedPeak && tintedFoot) && (
                <div className='stacked-decor'>
                    <img
                        src={tintedFoot}
                        alt="mountains"
                        draggable={false}
                        style={{
                            display: "block",
                            width: `${size}px`,
                            objectFit: "contain",
                        }}
                    />
                    <img
                        src={tintedPeak}
                        alt="mountains"
                        draggable={false}
                        style={{
                            display: "block",
                            width: `${size}px`,
                            objectFit: "contain",
                        }}
                    />
                </div>
            )}
            <div ref={ref} className={"overlap-area mountain" + ` z-index-check-${hexIndex}`}></div>
        </div>
    )
}
