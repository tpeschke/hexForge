import { DecorItem } from "@hexforge/common/interfaces/render/decor";
import { CenteredPlacementOptions } from "../decorPlacement";
import { getHillObject } from "./getHillsDecor";
import getRandom, { Rng } from "../../../utils/getRandom";
import { getTreeObject } from "../forests/getForestDecor";
import { Forest, Evergreen, Mixed, MIXED, FOREST, EVERGREEN } from "@hexforge/common/interfaces/hexInnards/terrain";

export default (
    rng: Rng,
    hexIndex: number,
    hillColor: string,
    treeType: Forest | Evergreen | Mixed,
    placement?: CenteredPlacementOptions
) => {
    return (hills: DecorItem[], _: any): DecorItem[] => {
        const random = getRandom(rng, 0, 2)
        let decorItems: DecorItem[] = []

        if (hills.length === 0 || random === 0) {
            decorItems.push(getHillObject(rng, hexIndex, hillColor, placement))
        } else if (hills.length === 1 || random >= 1) {
            if (treeType === MIXED) {
                const treeRandom = getRandom(rng, 0, 1)
                if (treeRandom === 0) {
                    decorItems.push(getTreeObject(rng, hexIndex, FOREST, placement))
                } else {
                    decorItems.push(getTreeObject(rng, hexIndex, EVERGREEN, placement))
                }
            } else {
                decorItems.push(getTreeObject(rng, hexIndex, treeType, placement))
            }
        }

        return [...hills, ...decorItems]
    }
}
