import { useEffect, useState } from 'react';
import { Mountain } from '@hexforge/common/interfaces/render/decor';
import '../Decor.css'
import mountains from '../images/mountains';
import { useHexPlacement } from '../../GeoUtils/checkingCollision';
import { useTintedImage } from '../utils/tintImage';
import { useMapLoadUnit } from '../../../mapLoad';

export default (hill: Mountain, hexIndex: number, index: number, neighbors: number[]) => {
    return <MountainComponent key={`hex-${hexIndex}-mountain-${index}`} neighbors={neighbors} {...hill} />
}

interface Props extends Mountain {
    neighbors: number[];
}

const imageLoads = new Map<string, Promise<HTMLImageElement>>();
const cutPeaks = new Map<string, Promise<string>>();

function loadImage(src: string) {
    let pending = imageLoads.get(src);
    if (!pending) {
        pending = new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = reject;
            img.src = src;
        });
        imageLoads.set(src, pending);
    }
    return pending;
}

/** Hide the peak wherever the foot is drawn, so the foot sits on the background. */
function cutPeakWithFoot(peakSrc: string, footSrc: string) {
    const key = `${peakSrc}|${footSrc}`;
    let pending = cutPeaks.get(key);
    if (!pending) {
        pending = Promise.all([loadImage(peakSrc), loadImage(footSrc)]).then(([peak, foot]) => {
            const canvas = document.createElement('canvas');
            canvas.width = peak.naturalWidth;
            canvas.height = peak.naturalHeight;
            const ctx = canvas.getContext('2d')!;
            ctx.drawImage(peak, 0, 0);

            // The foot is only partly opaque, so turn its coverage into a solid cutout.
            const mask = document.createElement('canvas');
            mask.width = canvas.width;
            mask.height = canvas.height;
            const maskCtx = mask.getContext('2d')!;
            maskCtx.drawImage(foot, 0, 0, mask.width, mask.height);
            const pixels = maskCtx.getImageData(0, 0, mask.width, mask.height);
            for (let i = 0; i < pixels.data.length; i += 4) {
                pixels.data[i + 3] = pixels.data[i + 3] > 8 ? 255 : 0;
            }
            maskCtx.putImageData(pixels, 0, 0);

            ctx.globalCompositeOperation = 'destination-out';
            ctx.drawImage(mask, 0, 0);
            return canvas.toDataURL();
        });
        cutPeaks.set(key, pending);
    }
    return pending;
}

function useCutPeak(peakSrc: string | null, footSrc: string) {
    const [url, setUrl] = useState<string | null>(null);
    useEffect(() => {
        if (!peakSrc) {
            setUrl(null);
            return;
        }
        let live = true;
        cutPeakWithFoot(peakSrc, footSrc)
            .then((next) => { if (live) setUrl(next); })
            .catch((err) => {
                console.error(err);
                if (live) setUrl(peakSrc);
            });
        return () => { live = false; };
    }, [peakSrc, footSrc]);
    return url;
}

export function MountainComponent({ hexIndex, neighbors, imageIndex, size, top, left, color, groundColor, isFlipped, isRemovable }: Props): React.JSX.Element {
    const { ref, left: x, top: y, visible, ready } = useHexPlacement<HTMLDivElement>(
        hexIndex, neighbors, { left, top }
    )
    const [foot, peak] = mountains[imageIndex]
    const tintedFoot = useTintedImage(`${foot}`, groundColor);
    const tintedPeak = useTintedImage(`${peak}`, color);
    const cutPeak = useCutPeak(tintedPeak, `${foot}`);
    useMapLoadUnit("paths", `mountain-${hexIndex}-${imageIndex}-${left}-${top}`, !!cutPeak && !!tintedFoot && ready);

    return (
        <div
            style={{
                visibility: (!visible && isRemovable) ? "hidden" : "visible",
                top: `${y ?? top}px`,
                left: `${x ?? left}px`,
                position: "absolute",
                transform: isFlipped ? "scaleX(-1)" : "none",
            }}>
            {(cutPeak && tintedFoot) && (
                <div className='stacked-decor'>
                    <img
                        src={cutPeak}
                        alt="mountains"
                        draggable={false}
                        style={{
                            display: "block",
                            width: `${size}px`,
                            objectFit: "contain",
                        }}
                    />
                    <img
                        src={tintedFoot}
                        alt="mountains"
                        draggable={false}
                        style={{
                            display: "block",
                            width: `${size}px`,
                            objectFit: "contain",
                        }}
                    />
                </div>
            )}
            <div ref={ref} className={"overlap-area mountain" + ` z-index-check-${hexIndex}`}></div>
        </div>
    )
}
