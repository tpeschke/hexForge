import blurImages, { textureImages } from "../blurs/images/blurImages";
import type { LakeTextureImages } from "./lakeSurface";

let lakePending: Promise<LakeTextureImages> | null = null;

function loadImage(src: string) {
    return new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error(`Could not load water blur ${src.slice(0, 48)}`));
        image.src = src;
    });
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
