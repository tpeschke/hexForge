import { Request, Response } from "../../interfaces/apiInterfaces";
import { checkForContentTypeBeforeSending } from "../../utils/sendingFunctions";
import { RawMap, RenderedMap } from "@hexforge/common/interfaces/map";
import { ColorObject } from "@hexforge/common/interfaces/color";
import getRandom, { createRng } from "./utils/getRandom";
import colorDictionary from "./colors/colorDictionary";
import asyncHexGeneration from "./workhorses/asyncHexGeneration";

interface RequestWithBody extends Request {
    body: RawMap
}

export async function renderMap(request: RequestWithBody, response: Response) {
    const { seed, dimensions, hexes } = request.body

    const seedToUse = seed ?? Math.floor(Math.random() * 100000)

    const rng = createRng(seedToUse)

    const marshColors: [string, string] = [colorDictionary.water[0], colorDictionary.marshWater[getRandom(rng, 0, colorDictionary.marshWater.length - 1)]]

    const colorPalette: ColorObject = {
        baseGroundColor: colorDictionary.grass[0],
        hillColor: colorDictionary.dirt[getRandom(rng, 0, colorDictionary.dirt.length - 1)],
        mountainColor: colorDictionary.stone[getRandom(rng, 0, colorDictionary.stone.length - 1)],
        marshColor: marshColors[1]
    }

    const renderedMap: RenderedMap = {
        name: "Placeholder",
        dimensions,
        seed: seedToUse,
        marshColors,
        mountainColor: colorPalette.mountainColor,
        hexes: await asyncHexGeneration(seedToUse, hexes, dimensions, colorPalette)
    }

    checkForContentTypeBeforeSending(response, renderedMap)
}
