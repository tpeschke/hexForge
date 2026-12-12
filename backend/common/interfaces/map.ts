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
    neighborIndices: NeighorIndices
}

export type NeighorIndices = (index: number) => number[]