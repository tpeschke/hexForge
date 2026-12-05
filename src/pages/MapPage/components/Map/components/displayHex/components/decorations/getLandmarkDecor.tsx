import './Decor.css'
import getRandom from "../../../../../../utilities/getRandom";
import { useTintedImage } from "./utils/tintImage";
import { cities, type LandmarkImage } from './images/landmarks';
import colorDictionary from './colors/colorDictionary';

interface Landmark {
    hexIndex: number,
    landmarkPieces: LandmarkImage[],
    isFlipped: boolean
}

export default (hexIndex: number): React.JSX.Element[] => {
    return [<Landmark key={`hex-${hexIndex}-landmark`} {...getLandmarkObject(hexIndex)} />]
}

export function getLandmarkObject(hexIndex: number): Landmark {
    const landmarkPieces = cities[getRandom(0, cities.length - 1)];
    const isFlipped = getRandom(0, 1) === 1;

    return {
        hexIndex,
        landmarkPieces,
        isFlipped
    }
}

export function Landmark({ hexIndex, landmarkPieces, isFlipped }: Landmark): React.JSX.Element {

    return (
        <div
            key={`hex-${hexIndex}-landmark`}
            style={{
                top: `31px`,
                left: `31px`,
                position: "absolute",
                transform: isFlipped ? "scaleX(-1)" : "none",
                zIndex: 1
            }}>
            {
                landmarkPieces.map((landmarkPiece, index) => <ImgElement key={index} landmarkPiece={landmarkPiece} hexIndex={landmarkPiece.material === 'base' ? hexIndex : undefined} />)
            }
        </div>
    )
}

function ImgElement({ landmarkPiece, hexIndex }: { landmarkPiece: LandmarkImage, hexIndex?: number }) {
    const colors = colorDictionary[landmarkPiece.material]
    const color = colors[getRandom(0, colors.length - 1)];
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