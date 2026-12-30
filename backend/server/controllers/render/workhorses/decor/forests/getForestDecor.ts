import { Boulder, BushBig, DecorItem, LongGrass, Tree } from "@hexforge/common/interfaces/render/decor";
import colorDictionary from "../../../colors/colorDictionary";
import getRandom, { Rng } from "../../../utils/getRandom";
import { CenteredPlacementOptions, placeDecor } from "../decorPlacement";
import { EVERGREEN, Evergreen, FOREST, Forest, Mixed } from "@hexforge/common/interfaces/hexInnards/terrain";

export default (
    rng: Rng,
    hexIndex: number,
    supportDecor: number[],
    treeType: Forest | Evergreen | Mixed,
    placement?: CenteredPlacementOptions
) => {
    return (bushes: DecorItem[], _: any): DecorItem[] => {
        if (treeType === 'mixed') {
            const random = getRandom(rng, 0, 1)

            if (random === 0) {
                return [
                    ...bushes,
                    getTreeObject(rng, hexIndex, FOREST, placement)
                ]
            }
            return [
                ...bushes,
                getTreeObject(rng, hexIndex, EVERGREEN, placement)
            ]
        } else {
            const mainTree = getTreeObject(rng, hexIndex, treeType, placement)
            // const otherStuff = Array.from({ length: getRandom(rng, supportDecor) }).map((_, index) => {
            //     const chance = getRandom(rng, 1, 7)
            //     if (chance === 1) {
            //         return getBigBushesObject(rng, hexIndex, mainTree.top, mainTree.left)
            //     } else if (chance === 2) {
            //         return getLongGrassObject(rng, hexIndex, mainTree.top, mainTree.left)
            //     }
            //     return getBouldersObject(rng, hexIndex, mainTree.top, mainTree.left)
            // })

            return [...bushes,
                mainTree,
                // ...otherStuff
            ]
        }

    }
}

export function getTreeObject(rng: Rng, hexIndex: number, treeType: Forest | Evergreen, placement?: CenteredPlacementOptions): Tree {
    const [sizeMin, sizeMax] = placement?.sizeRange ?? [20, 35];
    const size = getRandom(rng, sizeMin, sizeMax);
    const { top, left } = placeDecor(rng, size, placement, {
        topMin: 37 - size,
        topMax: 115 - size,
        leftMin: 37 - size / 2,
        leftMax: 115 - size / 2,
    });

    const color = colorDictionary.plants[getRandom(rng, 0, colorDictionary.plants.length - 1)];

    const maxForestIndex = treeType === EVERGREEN ? 2 : 3
    const imageIndex = getRandom(rng, 0, maxForestIndex);

    const isFlipped = getRandom(rng, 0, 1) === 1;

    return {
        type: 'tree',
        subtype: treeType,
        imageIndex,
        hexIndex,
        size,
        top,
        left,
        color,
        isFlipped
    }
}

// @ts-ignore
function getLongGrassObject(rng: Rng, hexIndex: number, parentTreeTop: number, parentTreeLeft: number): LongGrass {
    const size = getRandom(rng, 15, 20);
    const top = getRandom(rng, parentTreeTop - 7, parentTreeTop + 7);
    const left = getRandom(rng, parentTreeLeft - 7, parentTreeLeft + 7);

    const color = colorDictionary.plants[getRandom(rng, 0, colorDictionary.plants.length - 1)];
    const imageIndex = getRandom(rng, 0, 9);

    const isFlipped = getRandom(rng, 0, 1) === 1;

    return {
        type: 'longGrass',
        imageIndex,
        hexIndex,
        size,
        top,
        left,
        color,
        isFlipped
    }
}
// @ts-ignore
function getBigBushesObject(rng: Rng, hexIndex: number, parentTreeTop: number, parentTreeLeft: number): BushBig {
    const size = getRandom(rng, 10, 15);
    const top = getRandom(rng, parentTreeTop - 7, parentTreeLeft + 7);
    const left = getRandom(rng, parentTreeTop - 7, parentTreeLeft + 7);

    const color = colorDictionary.plants[getRandom(rng, 0, colorDictionary.plants.length - 1)];
    const imageIndex = getRandom(rng, 0, 10);

    const isFlipped = getRandom(rng, 0, 1) === 1;

    return {
        type: 'bigBush',
        imageIndex,
        hexIndex,
        size,
        top,
        left,
        color,
        isFlipped
    }
}
// @ts-ignore
function getBouldersObject(rng: Rng, hexIndex: number, parentTreeTop: number, parentTreeLeft: number): Boulder {
    const size = getRandom(rng, 5, 10);
    const top = getRandom(rng, parentTreeTop - 7, parentTreeLeft + 7);
    const left = getRandom(rng, parentTreeTop - 7, parentTreeLeft + 7);

    const color = colorDictionary.stone[getRandom(rng, 0, colorDictionary.stone.length - 1)];
    const imageIndex = getRandom(rng, 0, 9);

    const isFlipped = getRandom(rng, 0, 1) === 1;

    return {
        type: 'boulder',
        imageIndex,
        hexIndex,
        size,
        top,
        left,
        color,
        isFlipped
    }
}
