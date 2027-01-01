import blurImages, { textureImages } from "../blurs/images/blurImages";
import { tintImage } from "../decorations/utils/tintImage";
import type { LakeTextureImages } from "./lakeSurface";

/** Same variation colors the river and lake stamps are tinted with. */
export const WATER_BLUR_COLORS = ["#2F4759", "#365C63", "#53666F", "#67848F"] as const;

export interface WaterBlurImage {
    image: HTMLImageElement;
    color: string;
    index: number;
}

let pending: Promise<WaterBlurImage[]> | null = null;
let lakePending: Promise<LakeTextureImages> | null = null;

function loadImage(src: string) {
    return new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error(`Could not load water blur ${src.slice(0, 48)}`));
        image.src = src;
    });
}

/** Tint each land blur stamp once, then reuse the images for every water body. */
export function loadWaterBlurImages(): Promise<WaterBlurImage[]> {
    if (!pending) {
        pending = Promise.all(
            blurImages.flatMap((src, index) =>
                WATER_BLUR_COLORS.map(async color => ({
                    image: await loadImage(await tintImage(src, color)),
                    color,
                    index,
                }))
            )
        ).catch(err => {
            pending = null;
            throw err;
        });
    }
    return pending;
}

/** Untinted land blurs and textures, reused for lake mottling and brush strokes. */
export function loadLakeTextureImages(): Promise<LakeTextureImages> {
    if (!lakePending) {
        lakePending = Promise.all([
            Promise.all(blurImages.map(src => loadImage(src))),
            Promise.all(textureImages.map(src => loadImage(src))),
        ]).then(([blurs, textures]) => ({ blurs, textures })).catch(err => {
            lakePending = null;
            throw err;
        });
    }
    return lakePending;
}
