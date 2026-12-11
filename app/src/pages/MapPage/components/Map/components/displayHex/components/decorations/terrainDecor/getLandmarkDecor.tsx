import '../Decor.css'
import { useTintedImage } from "../utils/tintImage";
import { cities, ruins, type LandmarkImage } from '../images/landmarks';
import colorDictionary from '../../../../../../../../../../../backend/server/controllers/render/colors/colorDictionary';
import { LandmarkBackgrounds } from '@hexforge/common/interfaces/hexInnards/landmarks';

interface Landmark {
    hexIndex: number,
    landmarkPieces: LandmarkImage[],
    isFlipped: boolean
}

export default (rng: Function, landmark: LandmarkBackgrounds, hexIndex: number): React.JSX.Element[] => {
    return [<Landmark key={`hex-${hexIndex}-landmark`} rng={rng} {...getLandmarkObject(rng, landmark, hexIndex)} />]
}

export function getLandmarkObject(rng: Function, landmark: LandmarkBackgrounds, hexIndex: number): Landmark {
    let landmarkPieces = [] as LandmarkImage[]

    if (landmark === 'city') {
        landmarkPieces = cities[rng(0, cities.length - 1)];
    } else if (landmark === 'ruins') {
        landmarkPieces = ruins[rng(0, ruins.length - 1)];
    }

    const isFlipped = rng(0, 1) === 1;

    return {
        hexIndex,
        landmarkPieces,
        isFlipped
    }
}

interface LandmarkPlus extends Landmark {
    rng: Function
}

export function Landmark({ rng, hexIndex, landmarkPieces, isFlipped }: LandmarkPlus): React.JSX.Element {
    return (
        <div
            key={`hex-${hexIndex}-landmark`}
            style={{
                top: `31px`,
                left: `31px`,
                position: "absolute",
                transform: isFlipped ? "scaleX(-1)" : "none",
            }}>
            {
                landmarkPieces.map((landmarkPiece, index) => <ImgElement key={index} rng={rng} landmarkPiece={landmarkPiece} hexIndex={landmarkPiece.material === 'base' ? hexIndex : undefined} />)
            }
        </div>
    )
}

function ImgElement({ rng, landmarkPiece, hexIndex }: { rng: Function, landmarkPiece: LandmarkImage, hexIndex?: number }) {
    const colors = colorDictionary[landmarkPiece.material]
    const color = colors[rng(0, colors.length - 1)];
    const tinted = useTintedImage(landmarkPiece.image, color);

    const isBase = hexIndex !== undefined

    const baseStyles: any = isBase ? {} : {
        position: 'absolute',
        top: '0'
    }

    return (
        <>
            {tinted && (
                <img
                    src={tinted}
                    className={isBase ? `hex-${hexIndex}-landmark` : ''}
                    alt="landmark"
                    draggable={false}
                    style={{
                        display: "block",
                        height: '67px',
                        width: 'auto',
                        objectFit: "contain",
                        ...baseStyles
                    }}
                />
            )}
        </>
    )
}