import '../Decor.css'
import { useHexPlacement } from '../../GeoUtils/checkingCollision';
import { Marsh } from "@hexforge/common/interfaces/render/decor";
import { useTintedImage } from '../utils/tintImage';
import { marshGrasses } from '../images/marsh/marshPieces';
import { useMapLoadUnit } from '../../../mapLoad';

export default (marsh: Marsh, hexIndex: number, index: number, neighbors: number[]) => {
    return <MarshComponent key={`hex-${hexIndex}-marsh-${index}`} neighbors={neighbors} {...marsh} />
}

interface Props extends Marsh {
    neighbors: number[]
}

function MarshComponent({ neighbors, hexIndex, imageIndex, size, top, left, isFlipped, color }: Props): React.JSX.Element {
    const image = marshGrasses[imageIndex]
    const tinted = useTintedImage(`${image}`, color);
    useMapLoadUnit("decorations", `marsh-${hexIndex}-${imageIndex}-${left}-${top}`, !!tinted);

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
            <div className={"overlap-area marsh-grass" + ` z-index-check-${hexIndex}`}></div>
        </div>
    )
}