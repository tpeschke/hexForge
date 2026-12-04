import './Decor.css'
import getRandom, { getRandomWeighted } from "../../../../../../utilities/getRandom";
import { useOverlapsClasses } from "../utils/checkingCollision";
import { Bush, getBushObject } from "./getPlainsDecor";
import trees from "./images/trees";
import { useTintedImage } from "./utils/tintImage";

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

export default (hexIndex: number) => {
    return (trees: React.JSX.Element[], _: any, index: number) => {
        const mainTree = getTreeObject(hexIndex, index);

        const sideTrees = Array.from({ length: getRandomWeighted([0, 1, 1]) }).map((_: any, sideIndex: number) => {
            return getGroundCover(hexIndex, index, sideIndex, mainTree.top, mainTree.left);
        });

        return [...trees, <Tree key={`hex-${hexIndex}-tree-${index}`} {...mainTree} />, ...sideTrees]
    }
}


const colors: string[] = ['rgb(72 78 57)', 'rgb(52, 56, 41)', 'rgb(89, 97, 70)', 'rgb(78, 72, 57)', 'rgb(127, 131, 84)']

function getTreeObject(hexIndex: number, index: number | string, mainTop?: number, mainLeft?: number): Tree {
    const size = getRandom(10, 15);
    const top = mainTop ? getRandom(mainTop - 2, mainTop - 3) : getRandom(37 - (size * 3), 115 - (size * 3));
    const left = mainLeft ? getRandom(mainLeft + 3, mainLeft - 3) : getRandom(37 - (size / 2), 115 - (size / 2));

    const color = colors[getRandom(0, colors.length - 1)];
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
    const [ref, overlaps] = useOverlapsClasses<HTMLDivElement>([`hex-${hexIndex}-landmark`, `hex-path-${hexIndex}`]);
    // `hex-path-${hexIndex}`

    const tinted = useTintedImage(`${tree}`, color);

    if (overlaps) {
        return <></>
    }

    return (
        <div
            key={`hex-${hexIndex}-tree-${index}`}
            style={{
                top: `${top}px`,
                left: `${left}px`,
                position: "absolute",
                transform: isFlipped ? "scaleX(-1)" : "none",
                zIndex: 1,
            }}>
            {tinted && (
                <img
                    src={tinted}
                    alt="tree"
                    draggable={false}
                    style={{
                        display: "block",
                        width: `${size}px`,
                        height: `${size * 3}px`,
                        objectFit: "contain",
                    }}
                />
            )}
            <div ref={ref} className="overlap-area"></div>
        </div>
    )
}

function getGroundCover(hexIndex: number, index: number | string, sideIndex: number, mainTop: number, mainLeft: number): React.JSX.Element {
    if (getRandom(0, 1) === 0) {
        return <Tree key={`hex-${hexIndex}-tree-${index}-${sideIndex}`} {...getTreeObject(hexIndex, `${index}-${sideIndex}`, mainTop, mainLeft)} />
    }
    return <Bush key={`hex-${hexIndex}-bush-${index}-${sideIndex}`} {...getBushObject(hexIndex, `${index}-${sideIndex}`, mainTop, mainLeft)} />
}