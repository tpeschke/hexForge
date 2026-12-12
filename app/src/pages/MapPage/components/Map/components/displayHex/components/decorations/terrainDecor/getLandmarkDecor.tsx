import '../Decor.css'
import { LandmarkColor } from '@hexforge/common/interfaces/hexInnards/landmarks';
import { useTintedImage } from "../utils/tintImage";
import { Landmark as LandmarkInfo } from '@hexforge/common/interfaces/render/decor';
import { cities, ruins } from '../images/landmarks';

export default (landmark: LandmarkInfo, hexIndex: number): React.JSX.Element[] => {
    return [<Landmark key={`hex-${hexIndex}-landmark`} landmark={landmark} />]
}

interface Props {
    landmark: LandmarkInfo
}

export function Landmark({ landmark }: Props): React.JSX.Element {
    const { hexIndex, background, isFlipped, piecesIndex, imageInfo } = landmark

    let imageArray: string[] = []
    if (background === 'city') {
        imageArray = cities[piecesIndex];
    } else if (background === 'ruins') {
        imageArray = ruins[piecesIndex];
    }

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
                imageInfo.map((colorInfo, index) => <LandmarkImg key={index} hexIndex={hexIndex} colorInfo={colorInfo} isBase={index === 0} image={imageArray[index]} />)
            }
        </div>
    )
}

interface ImgProps {
    hexIndex: number,
    image: string,
    colorInfo: LandmarkColor,
    isBase: boolean
}

function LandmarkImg({ hexIndex, image, colorInfo, isBase }: ImgProps) {
    const { color } = colorInfo

    const tinted = useTintedImage(image, color);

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