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
            const marshLake = src.lake.polys.length > 0 && src.lake.marshPolys.length === src.lake.polys.length;
            return {
                ...src,
                // Marsh water stayed on the inset wetland shore. Lake outlines
                // spill farther into neighbouring land and read as extra water.
                field: marshLake
                    ? makeMarshField(src.lake, { seed: renderSeed })
                    : makeLakeField(src.lake, { seed: renderSeed }),
                marshMask: makeMarshMask(src.lake),
            };
        });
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
        const ctx = canvas.getContext("2d")!;
        ctx.clearRect(0, 0, canvas.width, canvas.height);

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
        // Narrow rings around islands are channels. Rebuild those shores as
        // rivers before mouths and lake paint see the field.
        const channels = rebuildIslandChannels(warpedLake, body.w, body.h, seed);
        const lakeShore = channels.field;
        // Marshes are wet ground, not a lake shore. Rivers keep going through them.
        // Keep the hidden marsh value on the same scale as a shore distance so
        // mouth snapping cannot jump across the map.
        const openWater: WaterField = (x, y) => (marshMask(x, y) > 0.22 ? -8 : lakeShore(x, y));
        const ends = localEnds(body.ends, body.x, body.y);
        const mouthEnds: RiverEndContext = {
            ...ends,
            reachesLake: (x, y) => marshMask(x, y) <= 0.22 && ends.reachesLake(x, y),
        };
        // Cut against the drawn lake shore, then flare each mouth.
        const preparedMouths = prepareLakeMouths(body.rivers.chains, openWater, mouthEnds);
        attachRiverDeltas(preparedMouths.chains, seed);
        const mouthRiver: WaterField = makeMouthRiverField(
            preparedMouths.chains,
            preparedMouths.mouths,
            makeRiverChainField(preparedMouths.chains)
        );
        const riverField: WaterField = (x, y) => Math.max(mouthRiver(x, y), channels.riverField(x, y));
        const riverChains = preparedMouths.chains.concat(channels.chains);
        // Rivers are already smoothed and meandered; warping them again would
        // pull the banks off the drawn chain.
        const combined: WaterField = (x, y) => Math.max(lakeShore(x, y), riverField(x, y));

        paintInkedWater(ctx, {
            w: body.w,
            h: body.h,
            field: combined,
            lakeField: channels.lakeField,
            riverField,
            riverChains,
            mouths: preparedMouths.mouths,
            channelWeight: channels.weight,
            marshMask,
            seed,
            RES: res,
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
                riverChains,
                channels.lakeField,
                preparedMouths.mouths,
                marshMask,
                seed
            );
        }

        invalidateCanvasMask(canvas);
        setPainted(true);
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

function hashId(id: string) {
    let h = 2166136261;
    for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
    return h >>> 0;
}
