import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { type CenterOffset, hexOrigin, buildLakes, makeLakeField, makeMarshMask } from "./lakeUtils/lakeGeometry";
import {
    buildLandmarkLakes,
    makeLandmarkLakeField,
} from "./lakeUtils/landmarkLake";
import { paintLake } from "./lakeUtils/lakeRender";
import { paintInkedWater, paintMarshRiver, warpWaterField, type WaterField } from "./lakeUtils/inkedWater";
import { loadLakeTextureImages, loadWaterBlurImages, type WaterBlurImage } from "./lakeUtils/waterBlur";
import { makeInsideMap, type LakeTextureImages } from "./lakeUtils/lakeSurface";
import {
    groupWaterBodies,
    lakeSourcesFrom,
    type LakeSource,
    type WaterBody,
} from "./lakeUtils/waterBodies";
import { attachRiverDeltas, makeRiverChainField, type RiverEndContext } from "./lakeUtils/riverChains";
import { makeMouthRiverField, prepareLakeMouths } from "./lakeUtils/riverMouths";
import { invalidateCanvasMask } from "./GeoUtils/checkingCollision";
import type { RenderedHex } from "@hexforge/common/interfaces/hex";
import { useMapLoadOptional, useMapLoadUnit } from "../mapLoad";

interface Props {
    hexes: RenderedHex[];
    hexesPerRow: number;
    renderSeed?: number;
    marshColors: [string, string];
}

const RES = 3;
const MARSH_RES = 2;
const NUDGE_X = 0;
const NUDGE_Y = 0;

const isLakeHex = (h: RenderedHex) => {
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

type PreparedLake = LakeSource & {
    field: WaterField;
    marshMask: WaterField;
};

export default ({ hexes, hexesPerRow, renderSeed = 0, marshColors }: Props) => {
    const load = useMapLoadOptional();
    const sealStep = load?.sealStep;
    const waterHexes = useMemo(() => hexes.filter(isLakeHex), [hexes]);
    const sampleIndex = waterHexes[0]?.index ?? hexes.find(h => h.paths?.rivers?.length)?.index ?? hexes[0]?.index;
    const offset = useCenterOffset(sampleIndex, hexesPerRow);

    const lakes = useMemo(
        () => (offset ? buildLakes(waterHexes, hexesPerRow, offset, hexes) : []),
        [waterHexes, hexesPerRow, offset, hexes]
    );

    const landmarkLakes = useMemo(
        () => (offset ? buildLandmarkLakes(hexes, hexesPerRow, offset) : []),
        [hexes, hexesPerRow, offset]
    );

    const marshIds = useMemo(
        () => new Set(waterHexes.filter(h => h.groundCover.background === "marsh").map(h => h.index)),
        [waterHexes]
    );

    const prepared = useMemo(() => {
        if (!offset) return [] as PreparedLake[];
        return lakeSourcesFrom(lakes, landmarkLakes, marshIds).map(src => {
            if (src.kind === "pond" && src.pond) {
                return {
                    ...src,
                    field: makeLandmarkLakeField(src.pond, { seed: renderSeed }),
                    marshMask: () => 0,
                };
            }
            return {
                ...src,
                field: makeLakeField(src.lake, { seed: renderSeed }),
                marshMask: makeMarshMask(src.lake),
            };
        });
    }, [offset, lakes, landmarkLakes, marshIds, renderSeed]);

    const [blurImages, setBlurImages] = useState<WaterBlurImage[] | null>(null);
    const [lakeImages, setLakeImages] = useState<LakeTextureImages | null>(null);

    useEffect(() => {
        let live = true;
        loadWaterBlurImages()
            .then(images => { if (live) setBlurImages(images); })
            .catch(err => {
                console.error(err);
                // Paint the base water even if a stamp fails to load.
                if (live) setBlurImages([]);
            });
        loadLakeTextureImages()
            .then(images => { if (live) setLakeImages(images); })
            .catch(err => {
                console.error(err);
                if (live) setLakeImages({ blurs: [], textures: [] });
            });
        return () => { live = false; };
    }, []);

    const insideMap = useMemo(
        () => (offset ? makeInsideMap(hexes, hexesPerRow, offset) : null),
        [hexes, hexesPerRow, offset]
    );

    const bodies = useMemo(() => {
        if (!offset) return [] as WaterBody[];
        const byKey = new Map(prepared.map(p => [`${p.kind}${p.id}`, p]));
        return groupWaterBodies(
            prepared,
            hexes,
            hexesPerRow,
            offset,
            (lake, x, y) => byKey.get(`${lake.kind}${lake.id}`)?.field(x, y) ?? -Infinity,
            renderSeed
        );
    }, [offset, prepared, hexes, hexesPerRow, renderSeed]);

    useEffect(() => {
        if (!sealStep || !offset) return;
        sealStep("water");
    }, [sealStep, offset, bodies.length]);

    return (
        <>
            {bodies.map(body => (
                <WaterBodyCanvas
                    key={body.id}
                    body={body}
                    prepared={prepared}
                    renderSeed={renderSeed}
                    marshColors={marshColors}
                    blurImages={blurImages}
                    lakeImages={lakeImages}
                    insideMap={insideMap}
                />
            ))}
        </>
    );
};

function WaterBodyCanvas({
    body,
    prepared,
    renderSeed,
    marshColors,
    blurImages,
    lakeImages,
    insideMap,
}: {
    body: WaterBody;
    prepared: PreparedLake[];
    renderSeed: number;
    marshColors: [string, string];
    blurImages: WaterBlurImage[] | null;
    lakeImages: LakeTextureImages | null;
    insideMap: ((mapX: number, mapY: number) => boolean) | null;
}) {
    const ref = useRef<HTMLCanvasElement>(null);
    const colorKey = marshColors.join("|");
    const [painted, setPainted] = useState(false);
    const unitKey = `water-${body.id}`;
    const res = body.marshOnly ? MARSH_RES : RES;

    useMapLoadUnit("water", unitKey, painted);

    useEffect(() => {
        const canvas = ref.current;
        if (!canvas) return;
        if (!body.marshOnly && (!blurImages || !lakeImages || !insideMap)) return;
        const ctx = canvas.getContext("2d")!;
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        if (body.marshOnly && body.lakes.length === 1) {
            const src = prepared.find(p => p.kind === body.lakes[0].kind && p.id === body.lakes[0].id);
            if (src) {
                paintLake(ctx, src.lake, src.field, src.marshMask, renderSeed * 7919 + src.id + 1, MARSH_RES, marshColors);
            }
            invalidateCanvasMask(canvas);
            setPainted(true);
            return;
        }

        const lakes = body.lakes
            .map(l => prepared.find(p => p.kind === l.kind && p.id === l.id))
            .filter((p): p is PreparedLake => !!p);

        const lakeField: WaterField = (x, y) => {
            let best = -Infinity;
            for (const lake of lakes) {
                const lx = x - (lake.x - body.x);
                const ly = y - (lake.y - body.y);
                if (lx < 0 || ly < 0 || lx > lake.w || ly > lake.h) continue;
                best = Math.max(best, lake.field(lx, ly));
            }
            return best;
        };
        const marshMask: WaterField = (x, y) => {
            let best = 0;
            for (const lake of lakes) {
                const lx = x - (lake.x - body.x);
                const ly = y - (lake.y - body.y);
                if (lx < 0 || ly < 0 || lx > lake.w || ly > lake.h) continue;
                best = Math.max(best, lake.marshMask(lx, ly));
            }
            return best;
        };
        const seed = renderSeed * 7919 + hashId(body.id);
        const warpedLake = warpWaterField(lakeField, seed);
        // Marshes are wet ground, not a lake shore. Rivers keep going through them.
        // Keep the hidden marsh value on the same scale as a shore distance so
        // mouth snapping cannot jump across the map.
        const openWater: WaterField = (x, y) => (marshMask(x, y) > 0.22 ? -8 : warpedLake(x, y));
        const ends = localEnds(body.ends, body.x, body.y);
        const mouthEnds: RiverEndContext = {
            ...ends,
            reachesLake: (x, y) => marshMask(x, y) <= 0.22 && ends.reachesLake(x, y),
        };
        // Cut against the drawn lake shore, then flare each mouth.
        const preparedMouths = prepareLakeMouths(body.rivers.chains, openWater, mouthEnds);
        attachRiverDeltas(preparedMouths.chains, seed);
        const riverField: WaterField = makeMouthRiverField(
            preparedMouths.chains,
            preparedMouths.mouths,
            makeRiverChainField(preparedMouths.chains)
        );
        // Rivers are already smoothed and meandered; warping them again would
        // pull the banks off the drawn chain.
        const combined: WaterField = (x, y) => Math.max(warpedLake(x, y), riverField(x, y));

        paintInkedWater(ctx, {
            w: body.w,
            h: body.h,
            field: combined,
            lakeField: warpedLake,
            riverField,
            riverChains: preparedMouths.chains,
            mouths: preparedMouths.mouths,
            marshMask,
            seed,
            RES: res,
            blurImages: blurImages ?? [],
            originX: body.x,
            originY: body.y,
            insideMap: insideMap ?? undefined,
            lakeImages: lakeImages ?? { blurs: [], textures: [] },
        });

        const hasMarsh = lakes.some(l => l.kind === "lake" && l.lake.marshPolys.length > 0);
        if (hasMarsh) {
            for (const lake of lakes) {
                if (lake.kind !== "lake" || lake.lake.marshPolys.length === 0) continue;
                const marshCanvas = document.createElement("canvas");
                marshCanvas.width = lake.w * MARSH_RES;
                marshCanvas.height = lake.h * MARSH_RES;
                const mctx = marshCanvas.getContext("2d")!;
                paintLake(
                    mctx,
                    lake.lake,
                    lake.field,
                    lake.marshMask,
                    renderSeed * 7919 + lake.id + 1,
                    MARSH_RES,
                    marshColors,
                    "marsh"
                );
                ctx.drawImage(
                    marshCanvas,
                    (lake.x - body.x) * res,
                    (lake.y - body.y) * res,
                    lake.w * res,
                    lake.h * res
                );
            }
            paintMarshRiver(
                ctx,
                body.w,
                body.h,
                res,
                preparedMouths.chains,
                warpedLake,
                preparedMouths.mouths,
                marshMask,
                seed
            );
        }

        invalidateCanvasMask(canvas);
        setPainted(true);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [body, prepared, renderSeed, colorKey, blurImages, lakeImages, insideMap]);

    const cssW = body.marshOnly && body.lakes.length === 1 ? body.lakes[0].w : body.w;
    const cssH = body.marshOnly && body.lakes.length === 1 ? body.lakes[0].h : body.h;
    const cssX = body.marshOnly && body.lakes.length === 1 ? body.lakes[0].x : body.x;
    const cssY = body.marshOnly && body.lakes.length === 1 ? body.lakes[0].y : body.y;

    return (
        <canvas
            ref={ref}
            className="hex-water"
            width={cssW * res}
            height={cssH * res}
            style={{
                position: "absolute",
                left: cssX,
                top: cssY,
                width: cssW,
                height: cssH,
                pointerEvents: "none",
            }}
        />
    );
}

function localEnds(ends: RiverEndContext, ox: number, oy: number): RiverEndContext {
    return {
        reachesLake: (x, y) => ends.reachesLake(x + ox, y + oy),
        reachesMapEdge: (x, y) => ends.reachesMapEdge(x + ox, y + oy),
        reachesMountains: (x, y) => ends.reachesMountains(x + ox, y + oy),
        tapersAt: (x, y) => ends.tapersAt(x + ox, y + oy),
        onWaterTile: (x, y) => ends.onWaterTile(x + ox, y + oy),
    };
}

function hashId(id: string) {
    let h = 2166136261;
    for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
    return h >>> 0;
}
