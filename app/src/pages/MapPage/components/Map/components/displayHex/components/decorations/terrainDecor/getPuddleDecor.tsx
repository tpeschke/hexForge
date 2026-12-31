import '../Decor.css'
import { useTintedImage } from '../utils/tintImage';
import { marshPuddles } from '../images/marsh/marshPieces';
import { useMapLoadUnit } from '../../../mapLoad';
import { Puddle } from '@hexforge/common/interfaces/render/decor';
import colorDictionary from '../../../../../../../../../../../backend/server/controllers/render/colors/colorDictionary';

export default (puddle: Puddle, hexIndex: number, index: number, neighbors: number[]) => {
    return <PuddleComponent key={`hex-${hexIndex}-puddle-${index}`} neighbors={neighbors} {...puddle} />
}

interface Props extends Puddle {
    neighbors: number[]
}

function PuddleComponent({ hexIndex, imageIndex, size, top, left, isFlipped, opacity }: Props): React.JSX.Element {
    const image = marshPuddles[imageIndex]
    const tinted = useTintedImage(`${image}`, colorDictionary.water[0]);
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
                    alt="puddle"
                    draggable={false}
                    style={{
                        display: "block",
                        height: `${size}px`,
                        objectFit: "contain",
                        opacity
                    }}
                />
            )}
            <div className={"overlap-area"}></div>
        </div>
    )
}