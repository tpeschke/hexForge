import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { type CenterOffset, hexOrigin, buildLakes, makeLakeField, makeMarshField, makeMarshMask } from "./lakeUtils/lakeGeometry";
import {
    buildLandmarkLakes,
    makeLandmarkLakeField,
} from "./lakeUtils/landmarkLake";
import { paintLake } from "./lakeUtils/lakeRender";
import { paintInkedWater, paintMarshRiver, warpWaterField, type WaterField } from "./lakeUtils/inkedWater";
import { loadLakeTextureImages } from "./lakeUtils/waterBlur";
import { makeInsideMap, type LakeTextureImages } from "./lakeUtils/lakeSurface";
import { cachedRaster, rasterizeField, rememberRaster, yieldToFrame } from "./lakeUtils/waterRaster";
import {
    groupWaterBodies,
    lakeSourcesFrom,
    type LakeSource,
    type WaterBody,
} from "./lakeUtils/waterBodies";
import { attachRiverDeltas, makeRiverChainField, type RiverEndContext } from "./lakeUtils/riverChains";
import { rebuildIslandChannels } from "./lakeUtils/islandChannels";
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

/** One water body paints at a time so the loading overlay can keep updating. */
let waterPaintTail = Promise.resolve();
function enqueueWaterPaint(task: () => Promise<void>) {
    const run = waterPaintTail.then(task, task);
    waterPaintTail = run.then(() => {}, () => {});
    return run;
}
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

    const [prepared, setPrepared] = useState<PreparedLake[] | null>(null);

    useEffect(() => {
        let live = true;
        if (!offset) {
            setPrepared(null);
            return;
        }
        setPrepared(null);
        const sources = lakeSourcesFrom(lakes, landmarkLakes, marshIds);
        (async () => {
            // Let the map commit and the overlay leave "Generating map data"
            // before the lake fields start.
            await yieldToFrame();
            if (!live) return;
            const built: PreparedLake[] = [];
            for (const src of sources) {
                if (!live) return;
                if (src.kind === "pond" && src.pond) {
                    built.push({
                        ...src,
                        field: makeLandmarkLakeField(src.pond, { seed: renderSeed }),
                        marshMask: () => 0,
                    });
                } else {
                    const marshLake = src.lake.polys.length > 0 && src.lake.marshPolys.length === src.lake.polys.length;
                    const shape = { seed: renderSeed, yieldToFrame };
                    built.push({
                        ...src,
                        // Marsh water stayed on the inset wetland shore. Lake outlines
                        // spill farther into neighbouring land and read as extra water.
                        field: marshLake
                            ? await makeMarshField(src.lake, shape)
                            : await makeLakeField(src.lake, shape),
                        marshMask: makeMarshMask(src.lake),
                    });
                }
                await yieldToFrame();
            }
            if (live) setPrepared(built);
        })();
        return () => { live = false; };
    }, [offset, lakes, landmarkLakes, marshIds, renderSeed]);

    const [lakeImages, setLakeImages] = useState<LakeTextureImages | null>(null);

    useEffect(() => {
        let live = true;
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
        if (!offset || !prepared) return [] as WaterBody[];
        const byKey = new Map((prepared ?? []).map(p => [`${p.kind}${p.id}`, p]));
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
        if (!sealStep || prepared === null) return;
        sealStep("water");
    }, [sealStep, prepared, bodies.length]);

    return (
        <>
            {bodies.map(body => (
                <WaterBodyCanvas
                    key={body.id}
                    body={body}
                    prepared={prepared ?? []}
                    renderSeed={renderSeed}
                    marshColors={marshColors}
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
    lakeImages,
    insideMap,
}: {
    body: WaterBody;
    prepared: PreparedLake[];
    renderSeed: number;
    marshColors: [string, string];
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
        if (!body.marshOnly && (!lakeImages || !insideMap)) return;
        let live = true;
        const ctx = canvas.getContext("2d")!;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        setPainted(false);

        enqueueWaterPaint(async () => {
        if (!live) return;
        if (body.marshOnly && body.lakes.length === 1) {
            const src = prepared.find(p => p.kind === body.lakes[0].kind && p.id === body.lakes[0].id);
            if (src) {
                // Mask 1 keeps the marsh body on wetland colours. Mode "marsh"
                // skips lake beach, foam, and ink, which otherwise paint the
                // padded canvas edge when the shore mask falls off.
                paintLake(
                    ctx,
                    src.lake,
                    src.field,
                    () => 1,
                    renderSeed * 7919 + src.id + 1,
                    MARSH_RES,
                    marshColors,
                    "marsh"
                );
            }
            if (!live) return;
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
        const cacheKey = `${body.id}|${seed}|${body.w}|${body.h}|${res}|${lakePaintKey(lakes)}|${body.rivers.lines.length}`;
        let warpedLake = cachedRaster(`${cacheKey}|warp`);
        if (!warpedLake) {
            warpedLake = await rasterizeField(warpWaterField(lakeField, seed), body.w, body.h, 1, yieldToFrame);
            rememberRaster(`${cacheKey}|warp`, warpedLake);
        }
        if (!live) return;
        // Narrow rings around islands are channels. Rebuild those shores as
        // rivers before mouths and lake paint see the field.
        const channels = rebuildIslandChannels(warpedLake, body.w, body.h, seed);
        const lakeShore = channels.field;
        const marshGrid = await rasterizeField(marshMask, body.w, body.h, 1, yieldToFrame);
        if (!live) return;
        // A lake with no river lines and no island channels has no river layer.
        // Rasterize the lake once and paint from that grid.
        const noRiverWork = body.rivers.lines.length === 0
            && body.rivers.chains.length === 0
            && channels.chains.length === 0;
        let riverField: WaterField;
        let channelWeight: WaterField;
        let lakePaint: WaterField;
        let combinedGrid: WaterField;
        let riverChains: typeof body.rivers.chains;
        let mouths: ReturnType<typeof prepareLakeMouths>["mouths"];
        if (noRiverWork) {
            riverField = () => -1e6;
            channelWeight = () => 0;
            riverChains = [];
            mouths = [];
            lakePaint = await rasterizeField(channels.lakeField, body.w, body.h, 1 / res, yieldToFrame);
            combinedGrid = lakePaint;
        } else {
            // Marshes are wet ground, not a lake shore. Rivers keep going through them.
            // Keep the hidden marsh value on the same scale as a shore distance so
            // mouth snapping cannot jump across the map.
            const openWater: WaterField = (x, y) => (marshGrid(x, y) > 0.22 ? -8 : lakeShore(x, y));
            const ends = localEnds(body.ends, body.x, body.y);
            const mouthEnds: RiverEndContext = {
                ...ends,
                reachesLake: (x, y) => marshGrid(x, y) <= 0.22 && ends.reachesLake(x, y),
            };
            // Cut against the drawn lake shore, then flare each mouth.
            const preparedMouths = prepareLakeMouths(body.rivers.chains, openWater, mouthEnds);
            attachRiverDeltas(preparedMouths.chains, seed);
            const mouthRiver: WaterField = makeMouthRiverField(
                preparedMouths.chains,
                preparedMouths.mouths,
                makeRiverChainField(preparedMouths.chains)
            );
            const riverRaw: WaterField = (x, y) => Math.max(mouthRiver(x, y), channels.riverField(x, y));
            riverField = await rasterizeField(riverRaw, body.w, body.h, 1 / res, yieldToFrame);
            channelWeight = await rasterizeField(channels.weight, body.w, body.h, 1 / res, yieldToFrame);
            lakePaint = await rasterizeField(channels.lakeField, body.w, body.h, 1 / res, yieldToFrame);
            if (!live) return;
            riverChains = preparedMouths.chains.concat(channels.chains);
            mouths = preparedMouths.mouths;
            // Rivers are already smoothed and meandered; warping them again would
            // pull the banks off the drawn chain.
            const combined: WaterField = (x, y) => Math.max(lakeShore(x, y), riverField(x, y));
            combinedGrid = await rasterizeField(combined, body.w, body.h, 1 / res, yieldToFrame);
        }
        if (!live) return;

        await paintInkedWater(ctx, {
            w: body.w,
            h: body.h,
            field: combinedGrid,
            lakeField: lakePaint,
            riverField,
            riverChains,
            mouths,
            channelWeight,
            marshMask: marshGrid,
            seed,
            RES: res,
            originX: body.x,
            originY: body.y,
            insideMap: insideMap ?? undefined,
            lakeImages: lakeImages ?? { blurs: [], textures: [] },
        }, yieldToFrame);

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
                riverChains,
                channels.lakeField,
                mouths,
                marshGrid,
                seed
            );
        }

        if (!live) return;
        invalidateCanvasMask(canvas);
        setPainted(true);
        });
        return () => { live = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [body, prepared, renderSeed, colorKey, lakeImages, insideMap]);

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

function lakePaintKey(lakes: PreparedLake[]) {
    return lakes.map(lake => {
        const coast = Object.entries(lake.lake.outline?.coast ?? {})
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([key, state]) => `${key}:${state}`)
            .join(",");
        const islands = lake.lake.islands
            .map(island => `${island.center[0].toFixed(1)},${island.center[1].toFixed(1)},${island.roughness}`)
            .join(";");
        return [
            lake.kind,
            lake.id,
            lake.lake.hexIds.join("."),
            lake.lake.islands.length,
            lake.lake.islandMasses.length,
            lake.lake.archipelagos.length,
            lake.lake.marshPolys.length,
            islands,
            coast,
        ].join("/");
    }).join("|");
}

function hashId(id: string) {
    let h = 2166136261;
    for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
    return h >>> 0;
}
