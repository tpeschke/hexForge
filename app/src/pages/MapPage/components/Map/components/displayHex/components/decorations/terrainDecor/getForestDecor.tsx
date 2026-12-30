import '../Decor.css'
import { Tree } from '@hexforge/common/interfaces/render/decor';
import { useHexPlacement } from '../../GeoUtils/checkingCollision';
import { useTintedImage } from '../utils/tintImage';
import { deciduous, evergreen } from '../images/forests/forests';
import { useMapLoadUnit } from '../../../mapLoad';
import { Forest, Evergreen, EVERGREEN } from '@hexforge/common/interfaces/hexInnards/terrain';

export default (tree: Tree, hexIndex: number, index: number, neighbors: number[]) => {
    return <TreeComponent key={`hex-${hexIndex}-forest-${index}`} neighbors={neighbors} {...tree} />
}

interface Props extends Tree {
    neighbors: number[]
}

function TreeComponent({ neighbors, hexIndex, imageIndex, subtype, size, top, left, color, isFlipped }: Props): React.JSX.Element {
    const { ref, left: x, top: y, visible, ready } = useHexPlacement<HTMLDivElement>(
        hexIndex, neighbors, { left, top, maxDistance: size * 2 }
    )

    const image = getImages(subtype)[imageIndex]
    const tinted = useTintedImage(`${image}`, color);
    useMapLoadUnit("decorations", `tree-${hexIndex}-${imageIndex}-${left}-${top}`, !!tinted && ready);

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
                    alt="tree"
                    draggable={false}
                    style={{
                        width: `auto`,
                        height: `${size}px`,
                        objectFit: "contain",
                    }}
                />
            )}
            <div ref={ref} className={"overlap-area tree" + ` z-index-check-${hexIndex}`}></div>
        </div>
    )
}

function getImages(treeSubtype: Forest | Evergreen) {
    if (treeSubtype === EVERGREEN) {
        return evergreen
    }

    return deciduous
}