import HexInfo from "./hex";

interface ApiMap {
    name: string,
}

export interface SentMap extends ApiMap {
    hexes: HexInfo[],
    seed: number | undefined
}

export interface RenderedMap extends ApiMap {
    hexes: HexInfo[],
    seed: number
}