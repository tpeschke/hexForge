import city1Base from './landmarks/city/city1/city1Base.png'
import city1Ground from './landmarks/city/city1/city1Ground.png'
import city1River from './landmarks/city/city1/city1River.png'
import city1Roads from './landmarks/city/city1/city1Roads.png'
import city1Walls from './landmarks/city/city1/city1Walls.png'
import city1Buildings from './landmarks/city/city1/city1Buildings.png'
import type { colorOptions } from '../colors/colorDictionary'

export interface LandmarkImage {
    image: string,
    material: colorOptions
}


const city1: LandmarkImage[] = [{ image: city1Base, material: 'base' }, { image: city1Ground, material: 'grass' }, { image: city1River, material: 'water' }, { image: city1Roads, material: 'dirt' }, { image: city1Walls, material: 'stone' }, { image: city1Buildings, material: 'marquee' }]

export const cities = [city1]