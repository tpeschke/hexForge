import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type HexInfo from "../../../../interfaces/HexInfo";
import { buildLakes, hexOrigin, makeLakeField, type CenterOffset, type Lake } from "./components/lakeUtils/lakeGeometry";
import { paintLake } from "./components/lakeUtils/lakeRender";
import { invalidateCanvasMask } from "./components/GeoUtils/checkingCollision";

interface Props {
    hexes: HexInfo[];       // ALL hexes, not only the visible ones
    hexesPerRow: number;
    renderSeed?: number;
}

const RES = 2;                // canvas pixels per map pixel
const NUDGE_X = 0;
const NUDGE_Y = 0;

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

export default ({ hexes, hexesPerRow, renderSeed = 0 }: Props) => {
    const waterHexes = useMemo(
        () => hexes.filter(h => h.groundCover.background === "water"),
        [hexes]
    );
    const offset = useCenterOffset(waterHexes[0]?.index, hexesPerRow);

    const lakes = useMemo(
        () => (offset ? buildLakes(waterHexes, hexesPerRow, offset) : []),
        [waterHexes, hexesPerRow, offset]
    );

    return (
        <>
            {lakes.map(lake => (
                <LakeCanvas key={lake.id} lake={lake} renderSeed={renderSeed} />
            ))}
        </>
    );
};

function LakeCanvas({ lake, renderSeed }: { lake: Lake; renderSeed: number }) {
    const ref = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const canvas = ref.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d")!;
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        const field = makeLakeField(lake, { seed: renderSeed });
        const seed = renderSeed * 7919 + lake.id + 1;
        paintLake(ctx, lake, field, seed, RES);
        invalidateCanvasMask(canvas);
    }, [lake, renderSeed]);

    return (
        <canvas
            className="hex-water"
            ref={ref}
            width={lake.w * RES}
            height={lake.h * RES}
            style={{
                position: "absolute",
                left: lake.x,
                top: lake.y,
                width: lake.w,
                height: lake.h,
                pointerEvents: "none",
                zIndex: 2
            }}
        />
    );
}