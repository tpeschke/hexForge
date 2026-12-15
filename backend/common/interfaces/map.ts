import HexInfo, { RenderedHex } from "./hex";

interface ApiMap {
    name: string,
    dimensions: {
        rows: number,
        hexesPerRow: number
    }
}

export interface RawMap extends ApiMap {
    hexes: HexInfo[],
    seed: number | undefined
}

export interface RenderedMap extends ApiMap {
    hexes: RenderedHex[],
    seed: number,
    swampColors: [string, string],
    /** Used to tint mountain decorations along ridge paths. */
    mountainColor: string,
}

export type NeighorIndices = (index: number) => number[]