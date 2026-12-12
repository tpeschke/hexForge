import { colorOptions } from "../color";

export type LandmarkBackgrounds = Ruins | Tower | City;

export type Ruins = "ruins";
export type Tower = "tower";
export type City = "city";

export const RUINS: Ruins = "ruins";
export const TOWER: Tower = "tower";
export const CITY: City = "city";

export interface LandmarkImage {
    image: string,
    material: colorOptions
}

export interface LandmarkColor {
    image: string,
    color: string
}