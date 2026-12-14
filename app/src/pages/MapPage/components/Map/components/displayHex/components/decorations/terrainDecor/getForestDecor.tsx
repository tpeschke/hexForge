import '../Decor.css'
import { Tree } from '@hexforge/common/interfaces/render/decor';
import { useMemo } from 'react';
import { useOverlapsClasses } from '../../GeoUtils/checkingCollision';
import { useTintedImage } from '../utils/tintImage';
import trees from '../images/trees';

export default (tree: Tree, hexIndex: number, index: number, neighbors: number[]) => {
    return <TreeComponent key={`hex-${hexIndex}-forest-${index}`} neighbors={neighbors} {...tree} />
}

interface Props extends Tree {
    neighbors: number[]
}

function TreeComponent({ neighbors, hexIndex, imageIndex, size, top, left, color, isFlipped }: Props): React.JSX.Element {
    const classes = useMemo(() => {
        const hexes = [hexIndex, ...neighbors];
        return [...hexes.flatMap(h => [`hex-${h}-landmark`, `hex-path-${h}`]), "hex-water"];
    }, [hexIndex, neighbors]);

    const [ref, overlaps, , offset] = useOverlapsClasses<HTMLDivElement>(classes, {
        step: size, maxDistance: size * 2
    });

    const image = trees[imageIndex]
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
                    alt="tree"
                    draggable={false}
                    style={{
                        display: "block",
                        width: `auto`,
                        height: `${size}px`,
                        objectFit: "contain",
                    }}
                />
            )}
            <div ref={ref} className={"overlap-area" + ` z-index-check-${hexIndex}`}></div>
        </div>
    )
}