import { LandmarkBackgrounds, LandmarkColor } from "../hexInnards/landmarks"

export interface DecorItem {
    type: 'landmark' | 'bush'
}

export interface Landmark extends DecorItem {
    type: 'landmark',
    background: LandmarkBackgrounds,
    hexIndex: number,
    piecesIndex: number,
    imageInfo: LandmarkColor[],
    isFlipped: boolean
}

export interface Bush {
    type: 'bush',
    imageIndex: number,
    hexIndex: number,
    size: number,
    top: number,
    left: number,
    color: string,
    isFlipped: boolean
}