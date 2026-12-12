import { ColorObject } from "@hexforge/common/interfaces/color";
import Blur from "@hexforge/common/interfaces/render/blur";
import { Terrain, SWAMP, FOREST, HILLS, MOUNTAINS } from "@hexforge/common/interfaces/hexInnards/terrain";
import colorDictionary from "../colors/colorDictionary";
import getRandom, { Rng } from "../utils/getRandom";

export default (background: Terrain, colorPalette: ColorObject, rng: Rng) => {
    if (background === SWAMP || background === FOREST || background === HILLS || background === MOUNTAINS) {
        return Array.from({ length: getRandom(rng, [1, 2, 2, 2, 2, 3]) }).map((_: any) => populateBlur(rng, colorPalette, background));
    }
    return Array.from({ length: getRandom(rng, [0, 1, 1, 1, 2]) }).map((_: any) => populateBlur(rng, colorPalette));
}

const colors: string[] = ['black', ...colorDictionary.dirt]

function getColors(rng: Rng, background?: Terrain, colorPalette?: ColorObject) {
    if (background === SWAMP) {
        return colorDictionary.dirt[0]
    } else if (background === FOREST) {
        return colorDictionary.plants[0]
    } else if (background === HILLS && colorPalette?.hillColor) {
        return colorPalette.hillColor
    } else if (background === MOUNTAINS && colorPalette?.mountainColor) {
        return colorPalette.mountainColor
    }

    return colors[getRandom(rng, 0, colors.length - 1)];
}

function populateBlur(rng: Rng, colorPalette: ColorObject, background?: Terrain): Blur {
    const size = background ? getRandom(rng, 40, 50) : getRandom(rng, 100, 500)

    return {
        blurImageIndex: background ? 0 : getRandom(rng, 0, 4),
        size,
        top: background ? '0' : getRandom(rng, -24, 24 - size) + 'px',
        left: background ? '0' : getRandom(rng, -24, 24 - size) + 'px',
        opacity: background ? Math.random() * (1 - 0.5) + 0.5 : Math.random() * (0.3 - 0.05) + 0.05,
        color: getColors(rng, background, colorPalette),
        blur: background ? Math.random() * (2 - 1) + 1 : Math.random() * (5 - 0.2) + 0.2,
        isFlipped: getRandom(rng, 0, 1) === 1,
        rotate: getRandom(rng, 0, 360),
    }
}