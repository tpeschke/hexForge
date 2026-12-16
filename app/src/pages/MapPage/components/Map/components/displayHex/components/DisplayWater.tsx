import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { type CenterOffset, hexOrigin, buildLakes, type Lake, makeLakeField, makeSwampMask } from "./lakeUtils/lakeGeometry";
import { paintLake } from "./lakeUtils/lakeRender";
import { invalidateCanvasMask } from "./GeoUtils/checkingCollision";
import HexInfo from "@hexforge/common/interfaces/hex";

interface Props {
    hexes: HexInfo[];       // ALL hexes, not only the visible ones
    hexesPerRow: number;
    renderSeed?: number;
    swampColors: [string, string];
}

const RES = 2;                // canvas pixels per map pixel
const NUDGE_X = 0;
const NUDGE_Y = 0;

const isLakeHex = (h: HexInfo) => {
    const bg = h.groundCover.background as string;
    return bg === "water" || bg === "swamp";
};

function useCenterOffset(sampleIndex: number | undefined, hexesPerRow: number) {
    const [offset, setOffset] = useState<CenterOffset | null>(null);

    useLayoutEffect(() => {
        if (sampleIndex === undefined) return;
        const el = document.querySelector<HTMLElement>(`[data-hex-index="${sampleIndex}"]`);
        const parent = el?.offsetParent as HTMLElement | null;
        if (!el || !parent) return;

        const pr = parent.getBoundingClientRect();
        const r = el.getBoundingClientRect();
        const scale = pr.width / parent.offsetWidth || 1;

        const cx = (r.left - pr.left + r.width / 2) / scale;
        const cy = (r.top - pr.top + r.height / 2) / scale;
        const [ox, oy] = hexOrigin(sampleIndex, hexesPerRow);
        setOffset({ dx: cx - ox + NUDGE_X, dy: cy - oy + NUDGE_Y });
    }, [sampleIndex, hexesPerRow]);

    return offset;
}

export default ({ hexes, hexesPerRow, renderSeed = 0, swampColors }: Props) => {
    const waterHexes = useMemo(() => hexes.filter(isLakeHex), [hexes]);
    const offset = useCenterOffset(waterHexes[0]?.index, hexesPerRow);

    const lakes = useMemo(
        () => (offset ? buildLakes(waterHexes, hexesPerRow, offset, hexes) : []),
        [waterHexes, hexesPerRow, offset, hexes]
    );

    return (
        <>
            {lakes.map(lake => (
                <LakeCanvas
                    key={lake.id}
                    lake={lake}
                    renderSeed={renderSeed}
                    swampColors={swampColors}
                />
            ))}
        </>
    );
};

function LakeCanvas({
    lake,
    renderSeed,
    swampColors,
}: {
    lake: Lake;
    renderSeed: number;
    swampColors: [string, string];
}) {
    const ref = useRef<HTMLCanvasElement>(null);
    const colorKey = swampColors.join("|");

    useEffect(() => {
        const canvas = ref.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d")!;
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        const field = makeLakeField(lake, { seed: renderSeed });
        const mask = makeSwampMask(lake);
        const seed = renderSeed * 7919 + lake.id + 1;
        paintLake(ctx, lake, field, mask, seed, RES, swampColors);
        // Decor uses hex-water pixel masks; refresh after every lake paint.
        invalidateCanvasMask(canvas);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [lake, renderSeed, colorKey]);

    return (
        <canvas
            ref={ref}
            className="hex-water"
            width={lake.w * RES}
            height={lake.h * RES}
            style={{
                position: "absolute",
                left: lake.x,
                top: lake.y,
                width: lake.w,
                height: lake.h,
                pointerEvents: "none",
            }}
        />
    );
}