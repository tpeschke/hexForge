import { Mountain } from '@hexforge/common/interfaces/render/decor';
import '../Decor.css'
import mountains from '../images/mountains';
import { useMemo } from 'react';
import { useOverlapsClasses } from '../../GeoUtils/checkingCollision';
import { useTintedImage } from '../utils/tintImage';

export default (hill: Mountain, hexIndex: number, index: number, neighbors: number[]) => {
    return <MountainComponent key={`hex-${hexIndex}-mountain-${index}`} neighbors={neighbors} {...hill} />
}

interface Props extends Mountain {
    neighbors: number[];
}

export function MountainComponent({ hexIndex, neighbors, imageIndex, size, top, left, color, isFlipped }: Props): React.JSX.Element {
    const classes = useMemo(() => {
        const hexes = [hexIndex, ...neighbors];
        return [...hexes.flatMap(h => [`hex-${h}-pool`, `hex-${h}-landmark`, `hex-path-${h}`]), "hex-water"];
    }, [hexIndex, neighbors]);

    const [ref, overlaps, , offset] = useOverlapsClasses<HTMLDivElement>(classes, {
        step: size
    });

    const mountain = mountains[imageIndex]
    const tinted = useTintedImage(`${mountain}`, color);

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