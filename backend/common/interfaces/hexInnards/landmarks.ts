import { colorOptions } from "../color";

export type LandmarkBackgrounds = Ruins | Tower | City | Lake | Lakes;

export type Ruins = "ruins";
export type Tower = "tower";
export type City = "city";
/** Single pond carved into a land hex. */
export type Lake = "lake";
/** Multiple ponds (3 or 5) carved into a land hex. */
export type Lakes = "lakes";

export const RUINS: Ruins = "ruins";
export const TOWER: Tower = "tower";
export const CITY: City = "city";
export const LAKE: Lake = "lake";
export const LAKES: Lakes = "lakes";

export function isLakeLandmark(
  landmark?: LandmarkBackgrounds | null
): landmark is Lake | Lakes {
  return landmark === LAKE || landmark === LAKES;
}

export interface LandmarkImage {
    image: string,
    material: colorOptions
}

export interface LandmarkColor {
    image: string,
    color: string
}
