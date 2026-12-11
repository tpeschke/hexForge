import Blur from "@hexforge/common/interfaces/render/blur";
import { useTintedImage } from "../decorations/utils/tintImage";
import blurImages from "./images/blurImages";

export default ({ hexIndex, index, blurInfo }: { hexIndex: number, index: number, blurInfo: Blur }): React.JSX.Element => {
    const { blurImageIndex, color, size, top, left, opacity, isFlipped, rotate } = blurInfo

    const tinted = useTintedImage(blurImages[blurImageIndex], color);

    return (
        <div
            key={`hex-${hexIndex}-blur-${index}-size-${size}`}
            className={`hex-${hexIndex}-blur-${index}`}
            style={{
                top: `${top}`,
                left: `${left}`,
                position: "absolute",
                filter: `blur(${blur}rem)`,
            }}
        >
            {tinted && (
                <img
                    src={tinted}
                    alt="ground texture"
                    draggable={false}
                    style={{
                        display: "block",
                        opacity,
                        transform: isFlipped ? `rotate(${rotate}deg) scaleX(-1)` : `rotate(${rotate}deg)`,
                        height: `${size}px`,
                        width: `${size}px`,
                        objectFit: "contain",
                    }}
                />
            )}
        </div>
    )
}