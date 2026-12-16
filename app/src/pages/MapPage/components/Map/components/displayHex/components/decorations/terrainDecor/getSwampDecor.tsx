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
    const image = swampGrasses[imageIndex]
    const tinted = useTintedImage(`${image}`, color);
    useMapLoadUnit("decorations", `swamp-${hexIndex}-${imageIndex}-${left}-${top}`, !!tinted);

    return (
        <div
            style={{
                top: `${top}px`,
                left: `${left}px`,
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
            <div className={"overlap-area swamp-grass" + ` z-index-check-${hexIndex}`}></div>
        </div>
    )
}