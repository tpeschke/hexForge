import city1Base from './landmarks/city/city1/city1Base.png'
import city1Walls from './landmarks/city/city1/city1Walls.png'
import city1Monuments from './landmarks/city/city1/city1Monuments.png'
import city1InnerDefenses from './landmarks/city/city1/city1InnerDefenses.png'
import city1Roofs from './landmarks/city/city1/city1Roofs.png'
import city1Buildings from './landmarks/city/city1/city1Buildings.png'
import city1Grass from './landmarks/city/city1/city1Grass.png'
import city1Roads from './landmarks/city/city1/city1Roads.png'
import city1Details from './landmarks/city/city1/city1Details.png'

import ruins1Base from './landmarks/ruin/ruin1/ruins1Base.png'
import ruins1Walls from './landmarks/ruin/ruin1/ruins1Walls.png'
import ruins1Weeds from './landmarks/ruin/ruin1/ruins1Weeds.png'

import type { colorOptions } from '../../../../../../../../../../../backend/server/controllers/render/colors/colorDictionary'

export interface LandmarkImage {
    image: string,
    material: colorOptions
}

const city1: LandmarkImage[] = [
    { image: city1Base, material: 'base' },
    { image: city1Walls, material: 'stone' },
    { image: city1Monuments, material: 'stone' },
    { image: city1InnerDefenses, material: 'stone' },
    { image: city1Roofs, material: 'marquee' },
    { image: city1Buildings, material: 'waddle' },
    { image: city1Grass, material: 'grass' },
    { image: city1Roads, material: 'dirt' },
    { image: city1Details, material: 'plants' },
]

export const cities = [city1]

const ruins1: LandmarkImage[] = [
    { image: ruins1Base, material: 'base' },
    { image: ruins1Walls, material: 'stone' },
    { image: ruins1Weeds, material: 'plants' },
]

export const ruins = [ruins1]