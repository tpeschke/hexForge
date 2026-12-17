import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { type CenterOffset, hexOrigin, buildLakes, type Lake, makeLakeField, makeMarshMask } from "./lakeUtils/lakeGeometry";
import {
    buildLandmarkLakes,
    landmarkLakeAsLake,
    makeLandmarkLakeField,
    type LandmarkLake,
} from "./lakeUtils/landmarkLake";
import { paintLake } from "./lakeUtils/lakeRender";
import { invalidateCanvasMask } from "./GeoUtils/checkingCollision";
import HexInfo from "@hexforge/common/interfaces/hex";
import { useMapLoadOptional, useMapLoadUnit } from "../mapLoad";

interface Props {
    hexes: HexInfo[];       // ALL hexes, not only the visible ones
    hexesPerRow: number;
    renderSeed?: number;
    marshColors: [string, string];
}

const RES = 2;                // canvas pixels per map pixel
const NUDGE_X = 0;
const NUDGE_Y = 0;

const isLakeHex = (h: HexInfo) => {
    const bg = h.groundCover.background as string;
    return bg === "water" || bg === "marsh";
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

export default ({ hexes, hexesPerRow, renderSeed = 0, marshColors }: Props) => {
    const load = useMapLoadOptional();
    const sealStep = load?.sealStep;
    const waterHexes = useMemo(() => hexes.filter(isLakeHex), [hexes]);
    const sampleIndex = waterHexes[0]?.index ?? hexes[0]?.index;
    const offset = useCenterOffset(sampleIndex, hexesPerRow);

    const lakes = useMemo(
        () => (offset ? buildLakes(waterHexes, hexesPerRow, offset, hexes) : []),
        [waterHexes, hexesPerRow, offset, hexes]
    );

    const landmarkLakes = useMemo(
        () => (offset ? buildLandmarkLakes(hexes, hexesPerRow, offset) : []),
        [hexes, hexesPerRow, offset]
    );

    // Water depends on hex layout offset; seal only after lakes are known so we
    // don't mark the step done before canvases register.
    useEffect(() => {
        if (!sealStep || !offset) return;
        sealStep("water");
    }, [sealStep, offset, lakes.length, landmarkLakes.length]);

    return (
        <>
            {lakes.map(lake => (
                <LakeCanvas
                    key={`water-${lake.id}`}
                    lake={lake}
                    renderSeed={renderSeed}
                    marshColors={marshColors}
                />
            ))}
            {landmarkLakes.map(pond => (
                <LandmarkLakeCanvas
                    key={`pond-${pond.id}`}
                    pond={pond}
                    renderSeed={renderSeed}
                    marshColors={marshColors}
                />
            ))}
        </>
    );
};

function LakeCanvas({
    lake,
    renderSeed,
    marshColors,
}: {
    lake: Lake;
    renderSeed: number;
    marshColors: [string, string];
}) {
    const ref = useRef<HTMLCanvasElement>(null);
    const colorKey = marshColors.join("|");
    const [painted, setPainted] = useState(false);
    const unitKey = `lake-${lake.id}`;

    useMapLoadUnit("water", unitKey, painted);

    useEffect(() => {
        const canvas = ref.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d")!;
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        const field = makeLakeField(lake, { seed: renderSeed });
        const mask = makeMarshMask(lake);
        const seed = renderSeed * 7919 + lake.id + 1;
        paintLake(ctx, lake, field, mask, seed, RES, marshColors);
        // Decor uses hex-water pixel masks; refresh after every lake paint.
        invalidateCanvasMask(canvas);
        setPainted(true);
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

function LandmarkLakeCanvas({
    pond,
    renderSeed,
    marshColors,
}: {
    pond: LandmarkLake;
    renderSeed: number;
    marshColors: [string, string];
}) {
    const ref = useRef<HTMLCanvasElement>(null);
    const colorKey = marshColors.join("|");
    const lake = useMemo(() => landmarkLakeAsLake(pond), [pond]);
    const [painted, setPainted] = useState(false);
    const unitKey = `pond-${pond.id}`;

    useMapLoadUnit("water", unitKey, painted);

    useEffect(() => {
        const canvas = ref.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d")!;
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        const field = makeLandmarkLakeField(pond, { seed: renderSeed });
        const seed = renderSeed * 7919 + pond.id + 1;
        paintLake(ctx, lake, field, () => 0, seed, RES, marshColors);
        invalidateCanvasMask(canvas);
        setPainted(true);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pond, lake, renderSeed, colorKey]);

    return (
        <canvas
            ref={ref}
            className="hex-water"
            width={pond.w * RES}
            height={pond.h * RES}
            style={{
                position: "absolute",
                left: pond.x,
                top: pond.y,
                width: pond.w,
                height: pond.h,
                pointerEvents: "none",
            }}
        />
    );
}
