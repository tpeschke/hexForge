import './Decor.css'
import getRandom from "../../../../../../utilities/getRandom";
import { useTintedImage } from "./utils/tintImage";
import { cities } from './images/landmarks';

interface Landmark {
    hexIndex: number,
    color: string,
    landmark: string,
    isFlipped: boolean
}

export default (hexIndex: number): React.JSX.Element[] => {
    return [<Landmark key={`hex-${hexIndex}-landmark`} {...getLandmarkObject(hexIndex)} />]
}

const colors: string[] = [
    // 'rgb(254, 12, 12)', 'rgb(55, 50, 191)', 'rgb(38, 190, 217)', 'rgb(255, 185, 7)', 
    'rgb(221, 42, 188)']

export function getLandmarkObject(hexIndex: number): Landmark {
    const color = colors[getRandom(0, colors.length - 1)];
    const landmark = cities[getRandom(0, cities.length - 1)];

    const isFlipped = getRandom(0, 1) === 1;

    return {
        hexIndex,
        color,
        landmark,
        isFlipped
    }
}

export function Landmark({ hexIndex, color, landmark, isFlipped }: Landmark): React.JSX.Element {
    const tinted = useTintedImage(`${landmark}`, color);

    return (
        <div
            key={`hex-${hexIndex}-landmark`}
            style={{
                top: `39px`,
                left: `34px`,
                position: "absolute",
                transform: isFlipped ? "scaleX(-1)" : "none",
                zIndex: 1
            }}>
            {tinted && (
                <img
                    src={tinted}
                    className={`hex-${hexIndex}-landmark`}
                    alt="landmark"
                    draggable={false}
                    style={{
                        display: "block",
                        height: '39px',
                        width: 'auto',
                        objectFit: "contain",
                    }}
                />
            )}
        </div>
    )
}