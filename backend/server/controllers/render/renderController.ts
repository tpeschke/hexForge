import { Request, Response } from "../../interfaces/apiInterfaces";
import { checkForContentTypeBeforeSending } from "../../utils/sendingFunctions";
import { RawMap, RenderedMap } from "@hexforge/common/interfaces/map";
import { ColorObject } from "@hexforge/common/interfaces/color";
import getRandom, { createRng } from "./utils/getRandom";
import colorDictionary from "./colors/colorDictionary";
import getBlur from "./workhorses/getBlur";
import { getPaths, planMountainRidges } from "./workhorses/getPaths";
import { mountainsFromPathLayers } from "./workhorses/paths/mountainPathDecor";
import { makeHexNeighbors } from "./utils/makeHexNeighbors";
import getDecorations from "./workhorses/getDecorations";
import { MOUNTAINS, WATER } from "@hexforge/common/interfaces/hexInnards/terrain";

interface RequestWithBody extends Request {
    body: RawMap
}

export async function renderMap(request: RequestWithBody, response: Response) {
    const { seed, dimensions, hexes } = request.body

    const neighborIndices = makeHexNeighbors(dimensions.rows, dimensions.hexesPerRow);

    const seedToUse = seed ?? Math.floor(Math.random() * 100000)

    const rng = createRng(seedToUse)

    const swampColors: [string, string] = [colorDictionary.water[0], colorDictionary.swampWater[getRandom(rng, 0, colorDictionary.swampWater.length - 1)]]

    const colorPalette: ColorObject = {
        hillColor: colorDictionary.dirt[getRandom(rng, 0, colorDictionary.dirt.length - 1)],
        mountainColor: colorDictionary.stone[getRandom(rng, 0, colorDictionary.stone.length - 1)],
        swampColor: swampColors[1]
    }

    const mountainPlan = planMountainRidges(hexes, dimensions.hexesPerRow, seedToUse);

    const renderedMap: RenderedMap = {
        name: "Placeholder",
        dimensions,
        seed: seedToUse,
        swampColors,
        mountainColor: colorPalette.mountainColor,
        hexes: hexes.map((hex, hexIndex) => {
            const paths = getPaths(hex, dimensions.hexesPerRow, seedToUse, hexes, mountainPlan[hexIndex]);
            const baseDecor = getDecorations(rng, hex.groundCover, hexIndex, colorPalette);
            const mountainDecor =
                hex.groundCover.background === MOUNTAINS
                    ? mountainsFromPathLayers(
                        paths?.mountains,
                        hexIndex,
                        createRng(seedToUse * 10007 + hexIndex),
                        colorPalette.mountainColor
                    )
                    : [];

            return {
                ...hex,
                neighbors: neighborIndices(hexIndex),
                // No blur on water/island hexes — soft shore alpha lets under-water
                // blur show through as a muddy halo around lakes and islands.
                blurs:
                    hex.groundCover.background === WATER
                        ? []
                        : getBlur(hex.groundCover.background, colorPalette, rng),
                paths,
                // Mountain sprites are path-derived and rendered by DisplayPath (not getDecorations).
                decorations: [...baseDecor, ...mountainDecor],
            }
        })
    }

    checkForContentTypeBeforeSending(response, renderedMap)
}
