import { Landmark } from '@hexforge/common/interfaces/render/decor';
import getRandom, { Rng } from '../../utils/getRandom';
import { LandmarkBackgrounds } from '@hexforge/common/interfaces/hexInnards/landmarks';
import { cities, ruins } from './utils/landmarkImages';
import colorDictionary from '../../colors/colorDictionary';
import { colorOptions } from '@hexforge/common/interfaces/color';

export default (rng: Rng, landmark: LandmarkBackgrounds, hexIndex: number): Landmark[] => {
    return [getLandmarkObject(rng, landmark, hexIndex)]
}

export function getLandmarkObject(rng: Rng, landmark: LandmarkBackgrounds, hexIndex: number): Landmark {
    const { piecesIndex, unmodifiedImageInfo } = getImageInfo(rng, landmark)

    const imageInfo = unmodifiedImageInfo.map(({ image, material }) => {
        return {
            image,
            color: getColor(rng, material)
        }
    })

    const isFlipped = !!getRandom(rng, 0, 1);

    return {
        type: 'landmark',
        background: landmark,
        hexIndex,
        piecesIndex,
        imageInfo,
        isFlipped
    }
}

function getImageInfo(rng: Rng, landmark: LandmarkBackgrounds) {
    if (landmark === 'city') {
        const piecesIndex = getRandom(rng, 0, cities.length - 1)
        return {
            piecesIndex,
            unmodifiedImageInfo: cities[piecesIndex]
        };
    } else if (landmark === 'ruins') {
        const piecesIndex = getRandom(rng, 0, ruins.length - 1)
        return {
            piecesIndex,
            unmodifiedImageInfo: ruins[piecesIndex]
        };
    }

    return {
        piecesIndex: 0,
        unmodifiedImageInfo: []
    }
}

function getColor(rng: Rng, material: colorOptions) {
    const colors = colorDictionary[material]
    return colors[getRandom(rng, 0, colors.length - 1)]
}