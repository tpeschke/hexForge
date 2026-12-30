import HexInfo, { PathTypes, RenderedHex } from "@hexforge/common/interfaces/hex";
import { MOUNTAINS, effectiveLandCover } from "@hexforge/common/interfaces/hexInnards/terrain";
import { createRng } from "../utils/getRandom";
import getBlur from "./getBlur";
import getDecorations from "./getDecorations";
import { getPaths, planMountainRidges } from "./getPaths";
import { mountainsFromPathLayers } from "./paths/mountainPathDecor";
import { ColorObject } from "@hexforge/common/interfaces/color";
import { makeHexNeighbors } from "../utils/makeHexNeighbors";
import { Layer } from "@hexforge/common/interfaces/render/pathTypes";
import { DecorItem } from "@hexforge/common/interfaces/render/decor";
import Blur from "@hexforge/common/interfaces/render/blur";

export default async function asyncHexGeneration(
    seed: number,
    hexes: HexInfo[],
    dimensions: {
        rows: number,
        hexesPerRow: number
    },
    colorPalette: ColorObject
): Promise<RenderedHex[]> {
    const neighborIndices = makeHexNeighbors(dimensions.rows, dimensions.hexesPerRow);

    const rng = createRng(seed)

    const mountainPlan = planMountainRidges(hexes, dimensions.hexesPerRow, seed);

    return Promise.all(hexes.map(async (hex, hexIndex) => {
        const promiseArray: [
            Partial<Record<PathTypes, Layer[]>> | undefined,
            DecorItem[],
            Blur[]
        ] = await Promise.all([
            getPaths(hex, dimensions.hexesPerRow, seed, hexes, mountainPlan[hexIndex]),
            getDecorations(rng, hex.groundCover, hexIndex, colorPalette),
            getBlur(effectiveLandCover(hex.groundCover).background, colorPalette, rng)
        ])

        const [paths, baseDecor, blurs] = promiseArray

        const mountainDecor =
            hex.groundCover.background === MOUNTAINS
                ? mountainsFromPathLayers(
                    paths?.mountains,
                    hexIndex,
                    createRng(seed * 10007 + hexIndex),
                    colorPalette.mountainColor,
                    colorPalette.baseGroundColor
                )
                : [];

        return {
            ...hex,
            neighbors: neighborIndices(hexIndex),
            blurs,
            paths,
            // Mountain sprites are path-derived and rendered by DisplayPath (not getDecorations).
            decorations: [...baseDecor, ...mountainDecor],
        }
    }))
}