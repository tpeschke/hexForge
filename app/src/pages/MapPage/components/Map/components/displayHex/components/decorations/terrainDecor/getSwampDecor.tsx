import '../Decor.css'
import { useMemo } from 'react';
import { useOverlapsClasses } from '../../GeoUtils/checkingCollision';
import { Swamp } from "@hexforge/common/interfaces/render/decor";
import { useTintedImage } from '../utils/tintImage';
import { NeighorIndices } from '@hexforge/common/interfaces/map';
import { swampGrasses } from '../images/swamp/swampPieces';

export default (swamp: Swamp, hexIndex: number, index: number, neighbors: number[]) => {
    return <SwampComponent key={`hex-${hexIndex}-bush-${index}`} neighbors={neighbors} {...swamp} />
}

interface Props extends Swamp {
    neighbors: number[]
}

function SwampComponent({ neighbors, hexIndex, imageIndex, size, top, left, isFlipped, color }: Props): React.JSX.Element {
    const classes = useMemo(() => {
        const hexes = [hexIndex, ...neighbors];
        return [...hexes.flatMap(h => [`hex-${h}-landmark`, `hex-path-${h}`]), "hex-water"];
    }, [hexIndex, neighbors]);

    const [ref, overlaps, , offset] = useOverlapsClasses<HTMLDivElement>(classes, {
        step: size, maxDistance: size * 2
    });

    const image = swampGrasses[imageIndex]
    const tinted = useTintedImage(`${image}`, color);

    const yOffsetIsAcceptable = top + (offset?.y ?? 0) > 12 || top + (offset?.y ?? 0) < 74
    const xOffsetIsAcceptable = top + (offset?.x ?? 0) > 27 || top + (offset?.x ?? 0) < 98

    if (overlaps || offset === null || !yOffsetIsAcceptable || !xOffsetIsAcceptable) return <></>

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
            <div ref={ref} className={"overlap-area swamp-grass" + ` hex-${hexIndex}-grass`}></div>
        </div>
    )
}