import { Request, Response } from "../../interfaces/apiInterfaces";
import { checkForContentTypeBeforeSending } from "../../utils/sendingFunctions";
import { RawMap, RenderedMap } from "@hexforge/common/interfaces/map";
import { ColorObject } from "@hexforge/common/interfaces/color";
import getRandom, { createRng } from "./utils/getRandom";
import colorDictionary from "./colors/colorDictionary";
import getBlur from "./workhorses/getBlur";
import { getPaths, planMountainRidges } from "./workhorses/getPaths";
import { makeHexNeighbors } from "./utils/makeHexNeighbors";
import getDecorations from "./workhorses/getDecorations";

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

            return {
                ...hex,
                neighbors: neighborIndices(hexIndex),
                blurs: getBlur(hex.groundCover.background, colorPalette, rng),
                paths,
                // Mountain sprites are rendered from path layers in DisplayPath.
                decorations: getDecorations(rng, hex.groundCover, hexIndex, colorPalette),
            }
        })
    }

    checkForContentTypeBeforeSending(response, renderedMap)
}
