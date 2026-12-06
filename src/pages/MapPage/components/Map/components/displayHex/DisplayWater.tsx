import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type HexInfo from "../../../../interfaces/HexInfo";
import { buildLakes, hexOrigin, makeLakeField, type CenterOffset, type Lake } from "./components/utils/lakeGeometry";

interface Props {
    hexes: HexInfo[];
    hexesPerRow: number;
    renderSeed?: number;
}

const WATER_COLOR = [64, 90, 110];
const RES = 2;                // canvas pixels per map pixel, for sharper edges
const DEBUG_OUTLINE = false;  // true to check the lake against the hex grid
const NUDGE_X = 0;            // manual correction if the measured center is off
const NUDGE_Y = 0;

// Measures where a hex's center really is, relative to where DisplayHex
// positions it, by reading one rendered hex from the DOM.
function useCenterOffset(sampleIndex: number | undefined, hexesPerRow: number) {
    const [offset, setOffset] = useState<CenterOffset | null>(null);

    useLayoutEffect(() => {
        if (sampleIndex === undefined) return;
        const el = document.querySelector<HTMLElement>(`[data-hex-index="${sampleIndex}"]`);
        const parent = el?.offsetParent as HTMLElement | null;
        if (!el || !parent) return;

        const pr = parent.getBoundingClientRect();
        const r = el.getBoundingClientRect();
        const scale = pr.width / parent.offsetWidth || 1; // in case the map is zoomed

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
        const W = lake.w * RES, H = lake.h * RES; 
        const field = makeLakeField(lake, { seed: renderSeed });
        const img = ctx.createImageData(W, H);

        for (let j = 0; j < H; j++) {
            for (let i = 0; i < W; i++) {
                const f = field((i + 0.5) / RES, (j + 0.5) / RES);
                const a = Math.max(0, Math.min(1, f * RES + 0.5)); // ~1px soft edge
                if (a === 0) continue;
                const k = (j * W + i) * 4;
                img.data[k] = WATER_COLOR[0];
                img.data[k + 1] = WATER_COLOR[1];
                img.data[k + 2] = WATER_COLOR[2];
                img.data[k + 3] = a * 255;
            }
        }
        ctx.putImageData(img, 0, 0);

        if (DEBUG_OUTLINE) {
            ctx.strokeStyle = "red";
            lake.polys.forEach(p => {
                ctx.beginPath();
                p.forEach(([x, y], i) =>
                    i ? ctx.lineTo(x * RES, y * RES) : ctx.moveTo(x * RES, y * RES)
                );
                ctx.closePath();
                ctx.stroke();
            });
        }
    }, [lake, renderSeed]);

    return (
        <canvas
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