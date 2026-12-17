import { ColorObject } from "@hexforge/common/interfaces/color";
import Blur from "@hexforge/common/interfaces/render/blur";
import { Terrain, MARSH, FOREST, HILLS, MOUNTAINS, WATER } from "@hexforge/common/interfaces/hexInnards/terrain";
import colorDictionary from "../colors/colorDictionary";
import getRandom, { Rng } from "../utils/getRandom";

export default (background: Terrain, colorPalette: ColorObject, rng: Rng) => {
    let blurs: Blur[] = []
    if (background === MARSH || background === FOREST || background === HILLS || background === MOUNTAINS) {
        blurs = Array.from({ length: getRandom(rng, [1, 2, 2, 2, 2, 3]) }).map((_: any) => populateBlur(rng, colorPalette, background));
    } else {
        blurs = Array.from({ length: getRandom(rng, [0, 0, 0, 0, 0, 0, 0, 1, 1]) }).map((_: any) => populateBlur(rng, colorPalette))
    }

    // Skip textures on water — they show through transparent Large Island punches
    // as stipple / circular overlays on carved land.
    if (background === WATER) {
        return blurs;
    }

    const texture = Array.from({ length: getRandom(rng, [0, 0, 0, 0, 0, 0, 0, 1, 1]) }).map((_: any) => populateTexture(rng))
    return [...blurs, ...texture];
}

const colors: string[] = ['black', ...colorDictionary.dirt]

function getColors(rng: Rng, background?: Terrain, colorPalette?: ColorObject) {
    if (background === MARSH && colorPalette?.marshColor) {
        return colorPalette.marshColor
    } else if (background === FOREST) {
        return colorDictionary.plants[0]
    } else if (background === HILLS && colorPalette?.hillColor) {
        return colorPalette.hillColor
    } else if (background === MOUNTAINS && colorPalette?.mountainColor) {
        return colorPalette.mountainColor
    }

    return colors[getRandom(rng, 0, colors.length - 1)];
}

function populateTexture(rng: Rng): Blur {
    const size = getRandom(rng, 350, 500)

    return {
        imageObject: 'textureImages',
        blurImageIndex: getRandom(rng, 0, 2),
        size,
        top: getRandom(rng, -24, 24 - size) + 'px',
        left: getRandom(rng, -24, 24 - size) + 'px',
        opacity: 0.1,
        color: '#3b3b3b',
        blur: 0,
        isFlipped: getRandom(rng, 0, 1) === 1,
        rotate: 0,
    }
}

function populateBlur(rng: Rng, colorPalette: ColorObject, background?: Terrain): Blur {
    const size = background ? getRandom(rng, 90, 110) : getRandom(rng, 350, 500)

    return {
        imageObject: 'blurImages',
        blurImageIndex: getRandom(rng, 0, 4),
        size,
        top: background ? '15px' : getRandom(rng, -24, 24 - size) + 'px',
        left: background ? '15px' : getRandom(rng, -24, 24 - size) + 'px',
        opacity: background ? Math.random() * (1 - 0.75) + 0.75 : Math.random() * (0.3 - 0.1) + 0.1,
        color: getColors(rng, background, colorPalette),
        blur: background ? 1 : Math.random() * (1 - 0.2) + 0.2,
        isFlipped: getRandom(rng, 0, 1) === 1,
        rotate: getRandom(rng, 0, 360),
    }
}