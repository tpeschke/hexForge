import { Request, Response } from "../../interfaces/apiInterfaces";
import { checkForContentTypeBeforeSending } from "../../utils/sendingFunctions";
import { SentMap, RenderedMap } from "@hexforge/common/interfaces/map";

interface RequestWithBody extends Request {
    body: SentMap
}

export async function renderMap(request: RequestWithBody, response: Response) {
    const renderedMap: RenderedMap = {
        name: "Placeholder",
        seed: 1,
        hexes: []
    }

    checkForContentTypeBeforeSending(response, renderedMap)
}
