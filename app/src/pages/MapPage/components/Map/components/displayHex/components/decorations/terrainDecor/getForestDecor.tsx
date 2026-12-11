import '../Decor.css'
import { useOverlapsClasses } from "../../GeoUtils/checkingCollision";
import trees from "../images/trees";
import { useTintedImage } from "../utils/tintImage";
import colorDictionary from '../../../../../../../../../../../backend/server/controllers/render/colors/colorDictionary';
import { useMemo } from 'react';
import getRandom, { Rng } from '../../../../../../../../../../../backend/server/controllers/render/utils/getRandom';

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

export default (rng: Rng, hexIndex: number, neighbors: number[]) => {
    return (trees: React.JSX.Element[], _: any, index: number) => {
        const mainTree = getTreeObject(rng, hexIndex, index);

        return [...trees, <Tree key={`hex-${hexIndex}-tree-${index}`} neighbors={neighbors} {...mainTree} />]
    }
}

function getTreeObject(rng: Rng, hexIndex: number, index: number | string, mainTop?: number, mainLeft?: number): Tree {
    const size = getRandom(rng, 20, 30);
    const top = mainTop ? getRandom(rng, mainTop - 4, mainTop - 8) : getRandom(rng, 37 - (size), 115 - (size));
    const left = mainLeft ? getRandom(rng, mainLeft + 10, mainLeft - 10) : getRandom(rng, 37 - (size / 2), 115 - (size / 2));

    const color = colorDictionary.plants[getRandom(rng, 0, colorDictionary.plants.length - 1)];
    const tree = trees[getRandom(rng, 0, trees.length - 1)];

    const isFlipped = getRandom(rng, 0, 1) === 1;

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

interface Props extends Tree {
    neighbors: number[]
}

function Tree({ hexIndex, index, neighbors, size, top, left, color, tree, isFlipped }: Props): React.JSX.Element {
    const classes = useMemo(() => {
        const hexes = [hexIndex, ...neighbors];
        return [...hexes.flatMap(h => [`hex-${h}-landmark`, `hex-path-${h}`]), "hex-water"];
    }, [hexIndex, neighbors]);

    const [ref, overlaps, , offset] = useOverlapsClasses<HTMLDivElement>(classes, {
        step: size, maxDistance: size * 2
    });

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