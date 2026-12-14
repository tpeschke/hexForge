import { LandmarkBackgrounds, LandmarkColor } from "../hexInnards/landmarks"

export interface DecorItem {
    type: 'landmark' | 'bush' | 'swamp' | 'tree' | 'hill' | 'mountain' | 'longGrass'
}

export interface Landmark extends DecorItem {
    type: 'landmark',
    background: LandmarkBackgrounds,
    hexIndex: number,
    piecesIndex: number,
    imageInfo: LandmarkColor[],
    isFlipped: boolean
}

export interface Bush extends DecorItem {
    type: 'bush',
    imageIndex: number,
    hexIndex: number,
    size: number,
    top: number,
    left: number,
    color: string,
    isFlipped: boolean
}

export interface Swamp extends DecorItem {
    type: 'swamp',
    imageIndex: number,
    hexIndex: number,
    size: number,
    top: number,
    left: number,
    color: string,
    isFlipped: boolean
}

export interface Tree extends DecorItem {
    type: 'tree',
    imageIndex: number,
    hexIndex: number,
    size: number,
    top: number,
    left: number,
    color: string,
    isFlipped: boolean
}

export interface Hill extends DecorItem {
    type: 'hill',
    imageIndex: number,
    hexIndex: number,
    size: number,
    top: number,
    left: number,
    color: string,
    isFlipped: boolean
}

export interface Mountain extends DecorItem {
    type: 'mountain',
    imageIndex: number,
    hexIndex: number,
    size: number,
    top: number,
    left: number,
    color: string,
    isFlipped: boolean
}

export interface LongGrass extends DecorItem {
    type: 'longGrass',
    imageIndex: number,
    hexIndex: number,
    size: number,
    top: number,
    left: number,
    color: string,
    isFlipped: boolean
}