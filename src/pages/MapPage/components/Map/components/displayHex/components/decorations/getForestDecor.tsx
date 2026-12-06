import './Decor.css'
import getRandom, { getRandomWeighted } from "../../../../../../utilities/getRandom";
import { useOverlapsClasses } from "../GeoUtils/checkingCollision";
import { Bush, getBushObject } from "./getPlainsDecor";
import trees from "./images/trees";
import { useTintedImage } from "./utils/tintImage";
import colorDictionary from './colors/colorDictionary';

interface Tree {
    hexIndex: number,
    index: number | string,
    size: number,
    top: number,
    left: number,
    color: string,
    tree: string,
    isFlipped: boolean
}

export default (hexIndex: number, sideTreesWeight: number[]) => {
    return (trees: React.JSX.Element[], _: any, index: number) => {
        const mainTree = getTreeObject(hexIndex, index);

        const sideTrees = Array.from({ length: getRandomWeighted(sideTreesWeight) }).map((_: any, sideIndex: number) => {
            return getGroundCover(hexIndex, index, sideIndex, mainTree.top, mainTree.left);
        });

        return [...trees, <Tree key={`hex-${hexIndex}-tree-${index}`} {...mainTree} />, ...sideTrees]
    }
}

function getTreeObject(hexIndex: number, index: number | string, mainTop?: number, mainLeft?: number): Tree {
    const size = getRandom(20, 30);
    const top = mainTop ? getRandom(mainTop - 4, mainTop - 8) : getRandom(37 - (size), 115 - (size));
    const left = mainLeft ? getRandom(mainLeft + 10, mainLeft - 10) : getRandom(37 - (size / 2), 115 - (size / 2));

    const color = colorDictionary.plants[getRandom(0, colorDictionary.plants.length - 1)];
    const tree = trees[getRandom(0, trees.length - 1)];

    const isFlipped = getRandom(0, 1) === 1;

    return {
        hexIndex,
        index,
        size,
        top,
        left,
        color,
        tree,
        isFlipped
    }
}

function Tree({ hexIndex, index, size, top, left, color, tree, isFlipped }: Tree): React.JSX.Element {
    const [ref, overlaps, , offset] = useOverlapsClasses<HTMLDivElement>(
        [`hex-${hexIndex}-landmark`, `hex-path-${hexIndex}`, 'hex-water'],
        { step: 3, maxDistance: size * 2 }
    );

    const tinted = useTintedImage(`${tree}`, color);

    const yOffsetIsAcceptable = top + (offset?.y ?? 0) > 12 || top + (offset?.y ?? 0) < 74
    const xOffsetIsAcceptable = top + (offset?.x ?? 0) > 27 || top + (offset?.x ?? 0) < 98

    if (overlaps || offset === null || !yOffsetIsAcceptable || !xOffsetIsAcceptable) return <></>

    return (
        <div
            key={`hex-${hexIndex}-tree-${index}`}
            style={{
                top: `${top + (offset?.y ?? 0)}px`,
                left: `${left + (offset?.x ?? 0)}px`,
                position: "absolute",
                transform: isFlipped ? "scaleX(-1)" : "none",
            }}>
            {tinted && (
                <img
                    src={tinted}
                    alt="tree"
                    draggable={false}
                    style={{
                        display: "block",
                        width: `auto`,
                        height: `${size}px`,
                        objectFit: "contain",
                    }}
                />
            )}
            <div ref={ref} className={"overlap-area" + ` hex-${hexIndex}-tree`}></div>
        </div>
    )
}

function getGroundCover(hexIndex: number, index: number | string, sideIndex: number, mainTop: number, mainLeft: number): React.JSX.Element {
    if (getRandom(0, 2) >= 1) {
        return <Tree key={`hex-${hexIndex}-tree-${index}-${sideIndex}`} {...getTreeObject(hexIndex, `${index}-${sideIndex}`, mainTop, mainLeft)} />
    }
    return <Bush key={`hex-${hexIndex}-bush-${index}-${sideIndex}`} {...getBushObject(hexIndex, `${index}-${sideIndex}`, mainTop, mainLeft)} />
}