import { LandmarkBackgrounds, LandmarkColor } from "../hexInnards/landmarks"
import { Evergreen, Forest } from "../hexInnards/terrain"

export interface DecorItem {
    type: 'landmark' | 'bush' | 'bigBush' | 'marsh' | 'puddle' | 'boulder' | 'tree' | 'hill' | 'mountain' | 'longGrass',
    hexIndex: number,
    isFlipped: boolean
}

export interface Landmark extends DecorItem {
    type: 'landmark',
    background: LandmarkBackgrounds,
    piecesIndex: number,
    imageInfo: LandmarkColor[]
}

export interface Bush extends DecorItem {
    type: 'bush',
    imageIndex: number,
    size: number,
    top: number,
    left: number,
    color: string,
    opacity: number
}

export interface BushBig extends DecorItem {
    type: 'bigBush',
    imageIndex: number,
    size: number,
    top: number,
    left: number,
    color: string
}

export interface Marsh extends DecorItem {
    type: 'marsh',
    imageIndex: number,
    size: number,
    top: number,
    left: number,
    color: string
}

export interface Puddle extends DecorItem {
    type: 'puddle',
    imageIndex: number,
    size: number,
    top: number,
    left: number,
    opacity: number
}

export interface Tree extends DecorItem {
    type: 'tree',
    subtype: Forest | Evergreen,
    imageIndex: number,
    size: number,
    top: number,
    left: number,
    color: string
}

export interface Hill extends DecorItem {
    type: 'hill',
    imageIndex: number,
    size: number,
    top: number,
    left: number,
    color: string
}

export interface Mountain extends DecorItem {
    type: 'mountain',
    imageIndex: number,
    size: number,
    top: number,
    left: number,
    color: string,
    groundColor: string,
    isRemovable: boolean
}

export interface LongGrass extends DecorItem {
    type: 'longGrass',
    imageIndex: number,
    size: number,
    top: number,
    left: number,
    color: string
}

export interface Boulder extends DecorItem {
    type: 'boulder',
    imageIndex: number,
    size: number,
    top: number,
    left: number,
    color: string
}