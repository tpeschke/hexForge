import { UNIT } from "@hexforge/common/interfaces/render/pathTypes";
import { fbm } from "./lakeGeometry";
import { chainBankPoints, makeRiverFadeField, riverDeltaAlpha, riverDeltaCovers, riverDeltaTipBounds, RIVER_W, type RiverChain, type RiverDelta, type RiverMouth } from "./riverChains";
import { inMouthOpening, mouthCurrentFade } from "./riverMouths";
import { getLakeSurface, sampleLakeSurface, type LakeTextureImages } from "./lakeSurface";
import { rasterOf } from "./waterRaster";

/** Map drawing unit: one river-lattice step. */
export const WATER_U = UNIT;

export const INKED_WATER = {
    ink: "#15160F",
    riverFill: "#425F73",
    lakeFill: "#425F73",
    lakeDark: "#324958",
    lakeLight: "#436176",
    outlineWidth: 0.24 * WATER_U,
    currentWidth: 0.05 * WATER_U,
    currentOffset: 0.22 * WATER_U,
    lakeCurrentOffset: 0.45 * WATER_U,
    wobble: 0.04 * WATER_U,
    blend: 3 * WATER_U,
} as const;

type RGB = [number, number, number];
type Pt = { x: number; y: number };

const INK_RGB = hexToRgb(INKED_WATER.ink);
const RIVER_RGB = hexToRgb(INKED_WATER.riverFill);
const LAKE_RGB = hexToRgb(INKED_WATER.lakeFill);
const BANK_DOT_MIN = 0.05 * RIVER_W;
const BANK_DOT_MAX = 0.2 * RIVER_W;

function hexToRgb(hex: string): RGB {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const mix = (a: RGB, b: RGB, t: number): RGB => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
];
const smooth = (a: number, b: number, v: number) => {
    const t = clamp01((v - a) / (b - a || 1));
    return t * t * (3 - 2 * t);
};

function mulberry32(seed: number) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export type WaterField = (x: number, y: number) => number;

export interface InkedWaterPaint {
    w: number;
    h: number;
    /** Combined water field after the shared bank warp. > 0 is water. */
    field: WaterField;
    lakeField: WaterField;
    riverField: WaterField;
    riverChains?: RiverChain[];
    mouths?: RiverMouth[];
    /** 1 where a narrow island ring was rebuilt as a river channel. */
    channelWeight?: WaterField;
    marshMask: WaterField;
    seed: number;
    RES: number;
    /** Map-space origin of this water body, so lake noise stays put while panning. */
    originX?: number;
    originY?: number;
    /** Land inside the hex map. The map edge is not a lake shore. */
    insideMap?: (mapX: number, mapY: number) => boolean;
    /** Land blur and texture stamps used for lake mottling and brush marks. */
    lakeImages?: LakeTextureImages;
}

function finite(v: number) {
    return Number.isFinite(v) ? v : -1e6;
}

/** Domain-warp a field once so outline, fill, clip and offsets share one bank. */
export function warpWaterField(field: WaterField, seed: number): WaterField {
    const amp = INKED_WATER.wobble;
    const scale = 1 / (3.2 * WATER_U);
    return (x, y) => {
        const wx = x + fbm(x * scale, y * scale, seed + 17) * amp;
        const wy = y + fbm(x * scale, y * scale, seed + 91) * amp;
        return finite(field(wx, wy));
    };
}

function sampleGrid(grid: Float32Array, gw: number, gh: number, x: number, y: number) {
    const fx = Math.max(0, Math.min(gw - 1.001, x));
    const fy = Math.max(0, Math.min(gh - 1.001, y));
    const i = Math.floor(fx), j = Math.floor(fy);
    const u = fx - i, v = fy - j;
    const a = grid[j * gw + i], b = grid[j * gw + i + 1];
    const c = grid[(j + 1) * gw + i], d = grid[(j + 1) * gw + i + 1];
    return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
}

async function buildFieldGridAsync(
    field: WaterField,
    w: number,
    h: number,
    RES: number,
    yieldFn: () => Promise<void>,
) {
    const gw = Math.ceil(w * RES) + 1;
    const gh = Math.ceil(h * RES) + 1;
    const ready = rasterOf(field);
    if (ready && ready.gw === gw && ready.gh === gh && Math.abs(ready.step * RES - 1) < 1e-6) {
        return { grid: ready.grid, gw, gh };
    }
    const grid = new Float32Array(gw * gh);
    for (let j = 0; j < gh; j++) {
        for (let i = 0; i < gw; i++) {
            grid[j * gw + i] = finite(field(i / RES, j / RES));
        }
        if (j > 0 && j % 24 === 0) await yieldFn();
    }
    return { grid, gw, gh };
}

/** Distance in map px to the nearest bank. Positive inside water. */
function distanceToBank(mask: Uint8Array, gw: number, gh: number, RES: number) {
    const inf = 1e6;
    const dist = new Float32Array(gw * gh);
    for (let k = 0; k < dist.length; k++) dist[k] = mask[k] ? inf : 0;

    const at = (i: number, j: number) => dist[j * gw + i];
    const set = (i: number, j: number, v: number) => {
        const k = j * gw + i;
        if (v < dist[k]) dist[k] = v;
    };

    for (let j = 0; j < gh; j++) {
        for (let i = 0; i < gw; i++) {
            if (!mask[j * gw + i]) continue;
            if (i > 0) set(i, j, at(i - 1, j) + 1);
            if (j > 0) set(i, j, at(i, j - 1) + 1);
            if (i > 0 && j > 0) set(i, j, at(i - 1, j - 1) + 1.414);
            if (i + 1 < gw && j > 0) set(i, j, at(i + 1, j - 1) + 1.414);
        }
    }
    for (let j = gh - 1; j >= 0; j--) {
        for (let i = gw - 1; i >= 0; i--) {
            if (!mask[j * gw + i]) continue;
            if (i + 1 < gw) set(i, j, at(i + 1, j) + 1);
            if (j + 1 < gh) set(i, j, at(i, j + 1) + 1);
            if (i + 1 < gw && j + 1 < gh) set(i, j, at(i + 1, j + 1) + 1.414);
            if (i > 0 && j + 1 < gh) set(i, j, at(i - 1, j + 1) + 1.414);
        }
    }

    const mapDist = new Float32Array(gw * gh);
    for (let k = 0; k < dist.length; k++) {
        mapDist[k] = mask[k] ? dist[k] / RES : 0;
    }
    return mapDist;
}

function marchingContours(grid: Float32Array, gw: number, gh: number, RES: number): Pt[][] {
    const segs: [Pt, Pt][] = [];
    const lerp = (x0: number, y0: number, v0: number, x1: number, y1: number, v1: number): Pt => {
        const t = v0 === v1 ? 0.5 : v0 / (v0 - v1);
        return { x: (x0 + (x1 - x0) * t) / RES, y: (y0 + (y1 - y0) * t) / RES };
    };

    for (let j = 0; j < gh - 1; j++) {
        for (let i = 0; i < gw - 1; i++) {
            const v0 = grid[j * gw + i];
            const v1 = grid[j * gw + i + 1];
            const v2 = grid[(j + 1) * gw + i + 1];
            const v3 = grid[(j + 1) * gw + i];
            const idx = (v0 > 0 ? 1 : 0) | (v1 > 0 ? 2 : 0) | (v2 > 0 ? 4 : 0) | (v3 > 0 ? 8 : 0);
            if (idx === 0 || idx === 15) continue;

            const top = () => lerp(i, j, v0, i + 1, j, v1);
            const right = () => lerp(i + 1, j, v1, i + 1, j + 1, v2);
            const bot = () => lerp(i, j + 1, v3, i + 1, j + 1, v2);
            const left = () => lerp(i, j, v0, i, j + 1, v3);

            const pair = (a: Pt, b: Pt) => segs.push([a, b]);
            switch (idx) {
                case 1: case 14: pair(left(), top()); break;
                case 2: case 13: pair(top(), right()); break;
                case 3: case 12: pair(left(), right()); break;
                case 4: case 11: pair(right(), bot()); break;
                case 6: case 9: pair(top(), bot()); break;
                case 7: case 8: pair(left(), bot()); break;
                case 5: pair(left(), top()); pair(right(), bot()); break;
                case 10: pair(top(), right()); pair(left(), bot()); break;
            }
        }
    }

    return stitch(segs);
}

function stitch(segs: [Pt, Pt][]): Pt[][] {
    const SNAP = 0.08;
    const verts: Pt[] = [];
    const buckets = new Map<string, number[]>();
    const bucketKey = (p: Pt) => `${Math.floor(p.x / SNAP)}:${Math.floor(p.y / SNAP)}`;
    const findVert = (p: Pt) => {
        const bx = Math.floor(p.x / SNAP), by = Math.floor(p.y / SNAP);
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                const list = buckets.get(`${bx + dx}:${by + dy}`);
                if (!list) continue;
                for (const i of list) {
                    if (Math.hypot(verts[i].x - p.x, verts[i].y - p.y) <= SNAP) return i;
                }
            }
        }
        const id = verts.length;
        verts.push({ x: p.x, y: p.y });
        const k = bucketKey(p);
        const list = buckets.get(k);
        if (list) list.push(id);
        else buckets.set(k, [id]);
        return id;
    };

    const edges: [number, number][] = [];
    const adj = new Map<number, number[]>();
    const addAdj = (v: number, e: number) => {
        const list = adj.get(v);
        if (list) list.push(e);
        else adj.set(v, [e]);
    };

    for (const [a, b] of segs) {
        if (Math.hypot(a.x - b.x, a.y - b.y) < 1e-4) continue;
        const ia = findVert(a), ib = findVert(b);
        if (ia === ib) continue;
        const ei = edges.length;
        edges.push([ia, ib]);
        addAdj(ia, ei);
        addAdj(ib, ei);
    }

    const used = new Uint8Array(edges.length);
    const loops: Pt[][] = [];

    for (let start = 0; start < edges.length; start++) {
        if (used[start]) continue;
        used[start] = 1;
        const [a, b] = edges[start];
        const ids = [a, b];
        let prevEdge = start;
        let cur = b;
        let closed = false;
        for (let n = 0; n < edges.length; n++) {
            const opts = adj.get(cur) ?? [];
            let nextEdge = -1;
            let nextVert = -1;
            for (const ei of opts) {
                if (used[ei] || ei === prevEdge) continue;
                const [ea, eb] = edges[ei];
                nextEdge = ei;
                nextVert = ea === cur ? eb : ea;
                break;
            }
            if (nextEdge < 0) break;
            used[nextEdge] = 1;
            ids.push(nextVert);
            prevEdge = nextEdge;
            cur = nextVert;
            if (cur === a) {
                closed = true;
                break;
            }
        }
        if (!closed || ids.length < 6) continue;
        const pts = ids.map(i => verts[i]);
        let jump = false;
        for (let i = 1; i < pts.length; i++) {
            if (Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y) > 2.2) {
                jump = true;
                break;
            }
        }
        if (!jump) loops.push(pts);
    }
    return loops;
}

function resample(pts: Pt[], step: number): Pt[] {
    if (pts.length < 2) return pts;
    const out: Pt[] = [pts[0]];
    let carry = 0;
    for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i];
        const dx = b.x - a.x, dy = b.y - a.y;
        const len = Math.hypot(dx, dy);
        if (len < 1e-6) continue;
        let d = step - carry;
        while (d <= len) {
            const t = d / len;
            out.push({ x: a.x + dx * t, y: a.y + dy * t });
            d += step;
        }
        carry = len - (d - step);
    }
    const last = pts[pts.length - 1];
    const tail = out[out.length - 1];
    if (Math.hypot(last.x - tail.x, last.y - tail.y) > step * 0.35) out.push(last);
    return out;
}

function pathLength(pts: Pt[]) {
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    return len;
}

function wobbleLine(pts: Pt[], seed: number, amp: number): Pt[] {
    return pts.map((p, i) => {
        const n1 = fbm(p.x / (1.6 * WATER_U), p.y / (1.6 * WATER_U), seed);
        const n2 = fbm(p.x / (1.6 * WATER_U), p.y / (1.6 * WATER_U), seed + 23);
        const fade = pts.length < 3 ? 1 : Math.sin((i / (pts.length - 1)) * Math.PI);
        return { x: p.x + n1 * amp * fade, y: p.y + n2 * amp * fade };
    });
}

function onMarshShore(marshMask: WaterField, x: number, y: number) {
    return marshMask(x, y) > 0.28;
}

function strokeChannelBank(ctx: CanvasRenderingContext2D, pts: Pt[], channelWeight: WaterField) {
    if (pts.length < 2) return;
    ctx.strokeStyle = INKED_WATER.ink;
    ctx.lineWidth = INKED_WATER.outlineWidth;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    let drawing = false;
    for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i];
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        if (channelWeight(mx, my) < 0.12) {
            if (drawing) ctx.stroke();
            drawing = false;
            continue;
        }
        if (!drawing) {
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            drawing = true;
        }
        ctx.lineTo(b.x, b.y);
    }
    if (drawing) ctx.stroke();
}

function strokeLakeBank(
    ctx: CanvasRenderingContext2D,
    pts: Pt[],
    seed: number,
    mouths: RiverMouth[],
    marshMask: WaterField,
    channelWeight: WaterField
) {
    if (pts.length < 2) return;
    for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i];
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        if (inMouthOpening(mouths, mx, my, INKED_WATER.outlineWidth)) continue;
        if (channelWeight(mx, my) > 0.62 || channelWeight(a.x, a.y) > 0.62 || channelWeight(b.x, b.y) > 0.62) continue;
        if (onMarshShore(marshMask, mx, my) || onMarshShore(marshMask, a.x, a.y) || onMarshShore(marshMask, b.x, b.y)) continue;
        const vary = 1 + 0.15 * fbm(mx / (2.4 * WATER_U), my / (2.4 * WATER_U), seed);
        ctx.lineWidth = INKED_WATER.outlineWidth * vary;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
    }
}

function drawTaperedDash(ctx: CanvasRenderingContext2D, pts: Pt[], width: number) {
    if (pts.length < 2) return;
    const left: Pt[] = [];
    const right: Pt[] = [];
    const last = pts.length - 1;
    for (let i = 0; i < pts.length; i++) {
        const p0 = pts[Math.max(0, i - 1)];
        const p1 = pts[Math.min(last, i + 1)];
        const tx = p1.x - p0.x, ty = p1.y - p0.y;
        const m = Math.hypot(tx, ty) || 1;
        const nx = -ty / m, ny = tx / m;
        const t = i / last;
        const taper = Math.sin(Math.PI * t);
        const hw = (width / 2) * Math.max(0.08, taper);
        left.push({ x: pts[i].x + nx * hw, y: pts[i].y + ny * hw });
        right.push({ x: pts[i].x - nx * hw, y: pts[i].y - ny * hw });
    }
    ctx.beginPath();
    ctx.moveTo(left[0].x, left[0].y);
    for (const p of left) ctx.lineTo(p.x, p.y);
    for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i].x, right[i].y);
    ctx.closePath();
    ctx.fill();
}

function clipToWater(ctx: CanvasRenderingContext2D, loops: Pt[][]) {
    ctx.beginPath();
    for (const loop of loops) {
        if (loop.length < 3) continue;
        ctx.moveTo(loop[0].x, loop[0].y);
        for (let i = 1; i < loop.length; i++) ctx.lineTo(loop[i].x, loop[i].y);
        ctx.closePath();
    }
    ctx.clip("evenodd");
}

function inwardNormal(field: WaterField, x: number, y: number): Pt | null {
    const e = 0.6;
    const gx = field(x + e, y) - field(x - e, y);
    const gy = field(x, y + e) - field(x, y - e);
    const m = Math.hypot(gx, gy);
    return m > 1e-4 ? { x: gx / m, y: gy / m } : null;
}

function isLakeBank(lakeField: WaterField, riverField: WaterField, x: number, y: number) {
    const lake = finite(lakeField(x, y));
    const river = finite(riverField(x, y));
    return lake > -1.2 && lake >= river - 0.4;
}

/**
 * Paint rivers and lakes as one inked water body.
 * Geometry comes from the supplied fields; this only changes the drawing.
 */
export async function paintInkedWater(
    ctx: CanvasRenderingContext2D,
    paint: InkedWaterPaint,
    yieldFn: () => Promise<void> = async () => {},
) {
    const { w, h, field, lakeField, riverField, marshMask, seed, RES } = paint;
    const riverChains = paint.riverChains ?? [];
    const mouths = paint.mouths ?? [];
    const channelWeight = paint.channelWeight ?? (() => 0);
    const rng = mulberry32(seed * 997 + 13);
    const { grid, gw, gh } = await buildFieldGridAsync(field, w, h, RES, yieldFn);
    const fieldAt = (x: number, y: number) => sampleGrid(grid, gw, gh, x * RES, y * RES);

    const mask = new Uint8Array(gw * gh);
    for (let k = 0; k < grid.length; k++) mask[k] = grid[k] > 0 ? 1 : 0;
    const bankDist = distanceToBank(mask, gw, gh, RES);
    const bankAt = (x: number, y: number) => sampleGrid(bankDist, gw, gh, x * RES, y * RES);

    await yieldFn();
    const loops = marchingContours(grid, gw, gh, RES).map(loop => resample(loop, 0.18));
    const lakeGrid = await buildFieldGridAsync(lakeField, w, h, RES, yieldFn);
    const lakeLoops = marchingContours(lakeGrid.grid, lakeGrid.gw, lakeGrid.gh, RES).map(loop => resample(loop, 0.18));
    await yieldFn();
    const lakeSurface = await getLakeSurface({
        w,
        h,
        RES,
        seed,
        originX: paint.originX ?? 0,
        originY: paint.originY ?? 0,
        lakeField,
        riverField,
        insideMap: paint.insideMap ?? (() => true),
        images: paint.lakeImages ?? { blurs: [], textures: [] },
    }, yieldFn);

    ctx.save();
    ctx.scale(RES, RES);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";

    // 1a. Lake banks from the union-style lake outline, then every river ink circle.
    // River water is filled afterwards, so a lake stroke cannot cross a mouth.
    ctx.strokeStyle = INKED_WATER.ink;
    ctx.fillStyle = INKED_WATER.ink;
    for (const loop of lakeLoops) {
        strokeLakeBank(ctx, loop, seed + 5, mouths, marshMask, channelWeight);
    }
    // Channel banks follow the rebuilt shore, including where it opens into a lake.
    for (const loop of loops) {
        strokeChannelBank(ctx, loop, channelWeight);
    }

    // Rivers are drawn on their own layer so a dead-end fade can mask the
    // whole stroke, including outline, current lines, and stipple.
    const riverLayer = paintRiverLayer(w, h, RES, riverChains, lakeField, mouths, seed, marshMask, channelWeight);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(riverLayer, 0, 0);
    ctx.restore();

    // 1b/2. Fill lakes and the river-lake blend on top, leaving the outline outside.
    const W = Math.ceil(w * RES), H = Math.ceil(h * RES);
    const img = ctx.createImageData(W, H);
    const fill = waterPixelBounds(mask, gw, gh, W, H);
    for (let j = fill.minJ; j <= fill.maxJ; j++) {
        if (j > fill.minJ && j % 32 === 0) await yieldFn();
        for (let i = fill.minI; i <= fill.maxI; i++) {
            const x = (i + 0.5) / RES, y = (j + 0.5) / RES;
            const f = fieldAt(x, y);
            if (f <= 0) continue;
            const marsh = marshMask(x, y);
            if (marsh > 0.92) continue;

            let r = 0, g = 0, b = 0, A = 0;
            const over = (c: RGB, a: number) => {
                if (a <= 0) return;
                const outA = a + A * (1 - a);
                r = (c[0] * a + r * A * (1 - a)) / outA;
                g = (c[1] * a + g * A * (1 - a)) / outA;
                b = (c[2] * a + b * A * (1 - a)) / outA;
                A = outA;
            };

            if (f > 0) {
                const lf = finite(lakeField(x, y));
                const rf = finite(riverField(x, y));
                const channel = channelWeight(x, y);
                if (lf <= 0 && channel < 0.02) continue;
                const lakeCol = sampleLakeSurface(lakeSurface, i, j) ?? LAKE_RGB;
                const mouthCol = blendMouthIntoLake(lakeCol, mouths, x, y);
                let col: RGB;
                if (channel >= 0.98 || (lf <= 0 && rf > 0)) {
                    col = RIVER_RGB;
                } else if (lf > 0 && rf > 0) {
                    col = mix(RIVER_RGB, mouthCol, smooth(0, INKED_WATER.blend, lf));
                } else if (lf > 0) {
                    col = mouthCol;
                } else if (rf > 0 && lf > -INKED_WATER.blend) {
                    col = mix(mouthCol, RIVER_RGB, smooth(0, INKED_WATER.blend, -lf));
                } else {
                    col = rf > 0 ? RIVER_RGB : mouthCol;
                }
                if (channel > 0.02 && channel < 0.98) col = mix(col, RIVER_RGB, channel);
                over(col, clamp01(f * RES + 0.5) * (1 - marsh));
            }

            const k = (j * W + i) * 4;
            img.data[k] = r;
            img.data[k + 1] = g;
            img.data[k + 2] = b;
            img.data[k + 3] = A * 255;
        }
    }

    ctx.restore();
    ctx.drawImage(bitmapFrom(img), 0, 0);
    await yieldFn();

    ctx.save();
    ctx.scale(RES, RES);

    // Lake waves sit on the color patches and stay inside the lake shape.
    if (lakeLoops.length) {
        ctx.save();
        clipToWater(ctx, lakeLoops);
        drawLakeWaves(ctx, lakeField, fieldAt, bankAt, marshMask, w, h, seed, channelWeight);
        ctx.restore();
    }

    const riverInk = paintRiverInk(w, h, RES, riverChains, loops, fieldAt, lakeField, bankAt, rng, seed);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(riverInk, 0, 0);
    ctx.restore();

    // 3. Current lines, clipped to water.
    ctx.save();
    if (loops.length) clipToWater(ctx, loops);
    ctx.fillStyle = `rgba(${INK_RGB[0]},${INK_RGB[1]},${INK_RGB[2]},0.75)`;
    drawCurrentLines(ctx, lakeLoops, fieldAt, lakeField, riverField, bankAt, rng, seed, mouths, marshMask, channelWeight);
    ctx.restore();

    // 5. Island ripple arcs.
    ctx.save();
    if (loops.length) clipToWater(ctx, loops);
    ctx.fillStyle = `rgba(${INK_RGB[0]},${INK_RGB[1]},${INK_RGB[2]},0.8)`;
    drawIslandRipples(ctx, loops, fieldAt, bankAt, rng, seed, channelWeight);
    ctx.restore();

    // 6. Bank stipple on land.
    ctx.fillStyle = INKED_WATER.ink;
    drawLakeBankDots(ctx, lakeLoops, fieldAt, rng, mouths, marshMask, channelWeight);

    // 7. Reeds on lake banks.
    ctx.strokeStyle = INKED_WATER.ink;
    ctx.fillStyle = INKED_WATER.ink;
    drawReeds(ctx, lakeLoops, fieldAt, lakeField, riverField, rng, seed, mouths, marshMask, channelWeight);

    ctx.restore();
}

/** Ease the unchanged river color into the lake surface at each mouth. */
function blendMouthIntoLake(lakeCol: RGB, mouths: RiverMouth[], x: number, y: number): RGB {
    let river = 0;
    for (const mouth of mouths) {
        const reach = Math.max(mouth.flared, mouth.width, RIVER_W) * 1.6 + INKED_WATER.blend;
        const d = Math.hypot(x - mouth.x, y - mouth.y);
        river = Math.max(river, 1 - smooth(0, reach, d));
    }
    return river > 0 ? mix(lakeCol, RIVER_RGB, river) : lakeCol;
}

function bitmapFrom(img: ImageData) {
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    c.getContext("2d")!.putImageData(img, 0, 0);
    return c;
}

function emptyRiverCanvas() {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    return canvas;
}

/** Pixel box covering water, plus the fringe the fill antialias can reach. */
function waterPixelBounds(mask: Uint8Array, gw: number, gh: number, W: number, H: number) {
    let minI = gw, minJ = gh, maxI = -1, maxJ = -1;
    for (let j = 0; j < gh; j++) {
        for (let i = 0; i < gw; i++) {
            if (!mask[j * gw + i]) continue;
            if (i < minI) minI = i;
            if (j < minJ) minJ = j;
            if (i > maxI) maxI = i;
            if (j > maxJ) maxJ = j;
        }
    }
    if (maxI < 0) return { minI: 0, minJ: 0, maxI: -1, maxJ: -1 };
    return {
        minI: Math.max(0, minI - 2),
        minJ: Math.max(0, minJ - 2),
        maxI: Math.min(W - 1, maxI + 2),
        maxJ: Math.min(H - 1, maxJ + 2),
    };
}

function paintRiverLayer(
    w: number,
    h: number,
    RES: number,
    chains: RiverChain[],
    lakeField: WaterField,
    mouths: RiverMouth[],
    seed: number,
    marshMask: WaterField,
    channelWeight?: WaterField
) {
    if (!chains.length) return emptyRiverCanvas();
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(w * RES);
    canvas.height = Math.ceil(h * RES);
    const ctx = canvas.getContext("2d")!;
    ctx.scale(RES, RES);
    ctx.lineJoin = "round";
    ctx.lineCap = "butt";
    ctx.fillStyle = INKED_WATER.ink;
    drawRiverPolygons(ctx, chains, true, channelWeight, lakeField);
    ctx.fillStyle = INKED_WATER.riverFill;
    drawRiverPolygons(ctx, chains, false);
    drawRiverDeltas(ctx, chains, seed);
    applyRiverFade(ctx, canvas, chains, RES);
    applyDeltaFade(ctx, canvas, chains, RES, seed);
    clearRiverInsideLake(canvas, lakeField, mouths, RES, marshMask, channelWeight);
    clearDeltaFromLakeShore(canvas, chains, lakeField, mouths, RES, marshMask);
    openMouthInk(canvas, chains, mouths, lakeField, RES, marshMask);
    if (mouths.length && chains.some(chain => chain.deltas?.length)) {
        const ctx = canvas.getContext("2d")!;
        ctx.save();
        ctx.scale(RES, RES);
        drawRiverDeltas(ctx, chains, seed);
        ctx.restore();
        applyDeltaFade(ctx, canvas, chains, RES, seed);
        clearRiverInsideLake(canvas, lakeField, mouths, RES, marshMask, channelWeight);
        clearDeltaFromLakeShore(canvas, chains, lakeField, mouths, RES, marshMask);
    }
    return canvas;
}

/** Draw the river again on top of a marsh overlay so the channel stays visible. */
export function paintMarshRiver(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    RES: number,
    chains: RiverChain[],
    lakeField: WaterField,
    mouths: RiverMouth[],
    marshMask: WaterField,
    seed: number
) {
    if (!chains.length) return;
    const openWater: WaterField = (x, y) => (marshMask(x, y) > 0.22 ? -1e6 : lakeField(x, y));
    const layer = paintRiverLayer(w, h, RES, chains, openWater, mouths, seed, marshMask);
    const mask = document.createElement("canvas");
    mask.width = layer.width;
    mask.height = layer.height;
    const mctx = mask.getContext("2d")!;
    const img = mctx.createImageData(mask.width, mask.height);
    for (let j = 0; j < mask.height; j++) {
        for (let i = 0; i < mask.width; i++) {
            const wet = marshMask((i + 0.5) / RES, (j + 0.5) / RES) > 0.22 ? 255 : 0;
            const k = (j * mask.width + i) * 4;
            img.data[k] = 255;
            img.data[k + 1] = 255;
            img.data[k + 2] = 255;
            img.data[k + 3] = wet;
        }
    }
    mctx.putImageData(img, 0, 0);
    const lctx = layer.getContext("2d")!;
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.globalCompositeOperation = "destination-in";
    lctx.drawImage(mask, 0, 0);
    lctx.globalCompositeOperation = "source-over";
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(layer, 0, 0);
    ctx.restore();
}

/** Remove the ink rim across a mouth so the river and lake stay one body. */
function openMouthInk(
    canvas: HTMLCanvasElement,
    chains: RiverChain[],
    mouths: RiverMouth[],
    lakeField: WaterField,
    RES: number,
    marshMask: WaterField
) {
    if (!mouths.length) return;
    const ctx = canvas.getContext("2d")!;
    ctx.save();
    ctx.setTransform(RES, 0, 0, RES, 0, 0);
    ctx.globalCompositeOperation = "destination-out";
    ctx.lineCap = "round";
    ctx.strokeStyle = "#000";
    for (const mouth of mouths) {
        const shore = mouth.shore;
        if (!shore || shore.length < 4) continue;
        ctx.lineWidth = INKED_WATER.outlineWidth * 1.15;
        ctx.beginPath();
        ctx.moveTo(shore[1].x, shore[1].y);
        for (let i = 2; i < shore.length - 1; i++) ctx.lineTo(shore[i].x, shore[i].y);
        ctx.stroke();
    }
    ctx.restore();
    // Put the river water back in the opening so the join stays filled.
    ctx.save();
    ctx.scale(RES, RES);
    ctx.fillStyle = INKED_WATER.riverFill;
    drawRiverPolygons(ctx, chains, false);
    ctx.restore();
    clearRiverInsideLake(canvas, lakeField, mouths, RES, marshMask);
}

/** Keep a dead-end fan from covering a lake bank it does not enter. */
function clearDeltaFromLakeShore(
    canvas: HTMLCanvasElement,
    chains: RiverChain[],
    lakeField: WaterField,
    mouths: RiverMouth[],
    RES: number,
    marshMask: WaterField
) {
    if (!chains.some(chain => chain.deltas?.length)) return;
    const ctx = canvas.getContext("2d")!;
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const boxes = chains.flatMap(chain => (chain.deltas ?? []).map(riverDeltaTipBounds));
    for (const box of boxes) {
        const i0 = Math.max(0, Math.floor(box.minX * RES) - 1);
        const j0 = Math.max(0, Math.floor(box.minY * RES) - 1);
        const i1 = Math.min(canvas.width - 1, Math.ceil(box.maxX * RES) + 1);
        const j1 = Math.min(canvas.height - 1, Math.ceil(box.maxY * RES) + 1);
        for (let j = j0; j <= j1; j++) {
            for (let i = i0; i <= i1; i++) {
                const x = (i + 0.5) / RES, y = (j + 0.5) / RES;
                if (marshMask(x, y) > 0.35) continue;
                if (finite(lakeField(x, y)) < -1.6) continue;
                if (inMouthOpening(mouths, x, y, 1.4)) continue;
                // Only the fan itself. The river channel can pass near a far tip
                // on a short reach and must still meet the shore.
                const onFan = chains.some(chain => riverDeltaCovers(chain, x, y));
                if (!onFan) continue;
                const k = (j * canvas.width + i) * 4;
                img.data[k + 3] = 0;
            }
        }
    }
    ctx.putImageData(img, 0, 0);
}

/** River banks and fill stop at open water. Marsh stays a channel the river can cross. */
function clearRiverInsideLake(
    canvas: HTMLCanvasElement,
    lakeField: WaterField,
    mouths: RiverMouth[],
    RES: number,
    marshMask: WaterField,
    channelWeight?: WaterField
) {
    if (!mouths.length) return;
    const ctx = canvas.getContext("2d")!;
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    for (let j = 0; j < canvas.height; j++) {
        for (let i = 0; i < canvas.width; i++) {
            const x = (i + 0.5) / RES, y = (j + 0.5) / RES;
            if (finite(lakeField(x, y)) <= 0) continue;
            if (marshMask(x, y) > 0.35) continue;
            // Channel water is river, even where it sits inside the old lake mask.
            if (channelWeight && channelWeight(x, y) > 0.35) continue;
            const k = (j * canvas.width + i) * 4;
            img.data[k + 3] = 0;
        }
    }
    ctx.putImageData(img, 0, 0);
}

function paintRiverInk(
    w: number,
    h: number,
    RES: number,
    chains: RiverChain[],
    loops: Pt[][],
    fieldAt: WaterField,
    lakeField: WaterField,
    bankAt: WaterField,
    rng: () => number,
    seed: number
) {
    if (!chains.length) return emptyRiverCanvas();
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(w * RES);
    canvas.height = Math.ceil(h * RES);
    const ctx = canvas.getContext("2d")!;
    ctx.scale(RES, RES);
    ctx.lineJoin = "round";
    ctx.lineCap = "butt";
    ctx.save();
    if (loops.length) clipToWater(ctx, loops);
    ctx.fillStyle = `rgba(${INK_RGB[0]},${INK_RGB[1]},${INK_RGB[2]},0.75)`;
    drawRiverChainCurrents(ctx, chains, fieldAt, bankAt, rng, seed);
    drawDeltaFingerCurrents(ctx, chains, seed);
    ctx.restore();
    ctx.fillStyle = INKED_WATER.ink;
    drawRiverBankDots(ctx, chains, fieldAt, lakeField, rng);
    applyRiverFade(ctx, canvas, chains, RES);
    applyDeltaFade(ctx, canvas, chains, RES, seed);
    return canvas;
}

function deltaBodyRange(chain: RiverChain) {
    let i0 = 0;
    let i1 = chain.pts.length - 1;
    for (const delta of chain.deltas ?? []) {
        if (delta.atStart) i0 = Math.max(i0, delta.sectionIndex);
        else i1 = Math.min(i1, delta.sectionIndex);
    }
    return { i0, i1 };
}

function drawRiverDeltas(ctx: CanvasRenderingContext2D, chains: RiverChain[], seed: number) {
    for (let c = 0; c < chains.length; c++) {
        const chain = chains[c];
        for (const delta of chain.deltas ?? []) {
            ctx.fillStyle = INKED_WATER.riverFill;
            fillDeltaChannel(ctx, chain, delta);
            for (const finger of delta.fingers) fillFinger(ctx, finger);
            strokeDeltaBanks(ctx, chain, delta, seed + c * 31);
        }
    }
}

function fillDeltaChannel(ctx: CanvasRenderingContext2D, chain: RiverChain, delta: RiverDelta) {
    const banks = chainBankPoints(chain, false);
    const start = delta.sectionIndex;
    // Stop short of the tip. Overlapping finger roots cover this cut, so the
    // water never ends on a straight bank-to-bank edge.
    const cut = deltaCutIndex(chain, delta);
    if (delta.atStart) {
        if (start - cut < 1) return;
        ctx.beginPath();
        ctx.moveTo(banks.left[start].x, banks.left[start].y);
        for (let i = start - 1; i >= cut; i--) ctx.lineTo(banks.left[i].x, banks.left[i].y);
        ctx.lineTo(banks.right[cut].x, banks.right[cut].y);
        for (let i = cut + 1; i <= start; i++) ctx.lineTo(banks.right[i].x, banks.right[i].y);
        ctx.closePath();
        ctx.fill();
        return;
    }
    if (cut - start < 1) return;
    ctx.beginPath();
    ctx.moveTo(banks.left[start].x, banks.left[start].y);
    for (let i = start + 1; i <= cut; i++) ctx.lineTo(banks.left[i].x, banks.left[i].y);
    ctx.lineTo(banks.right[cut].x, banks.right[cut].y);
    for (let i = cut - 1; i >= start; i--) ctx.lineTo(banks.right[i].x, banks.right[i].y);
    ctx.closePath();
    ctx.fill();
}

function deltaCutIndex(chain: RiverChain, delta: RiverDelta) {
    const stop = delta.W * 0.28;
    if (delta.atStart) {
        let dist = 0;
        for (let i = 1; i <= delta.sectionIndex; i++) {
            dist += Math.hypot(chain.pts[i].x - chain.pts[i - 1].x, chain.pts[i].y - chain.pts[i - 1].y);
            if (dist >= stop) return i;
        }
        return Math.min(delta.sectionIndex, 1);
    }
    let dist = 0;
    for (let i = chain.pts.length - 1; i > delta.sectionIndex; i--) {
        dist += Math.hypot(chain.pts[i].x - chain.pts[i - 1].x, chain.pts[i].y - chain.pts[i - 1].y);
        if (dist >= stop) return i - 1;
    }
    return Math.max(delta.sectionIndex, chain.pts.length - 2);
}

function fillFinger(ctx: CanvasRenderingContext2D, finger: { pts: { x: number; y: number; half: number }[] }) {
    if (finger.pts.length < 2) return;
    const left: Pt[] = [];
    const right: Pt[] = [];
    for (let i = 0; i < finger.pts.length; i++) {
        const a = finger.pts[Math.max(0, i - 1)];
        const b = finger.pts[Math.min(finger.pts.length - 1, i + 1)];
        const dx = b.x - a.x, dy = b.y - a.y;
        const m = Math.hypot(dx, dy) || 1;
        const nx = -dy / m, ny = dx / m;
        const p = finger.pts[i];
        left.push({ x: p.x + nx * p.half, y: p.y + ny * p.half });
        right.push({ x: p.x - nx * p.half, y: p.y - ny * p.half });
    }
    ctx.beginPath();
    ctx.moveTo(left[0].x, left[0].y);
    for (let i = 1; i < left.length; i++) ctx.lineTo(left[i].x, left[i].y);
    for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i].x, right[i].y);
    ctx.closePath();
    ctx.fill();
}

function alongDelta(chain: RiverChain, delta: RiverDelta, index: number) {
    let dist = 0;
    if (delta.atStart) {
        for (let i = delta.sectionIndex; i > index; i--) {
            dist += Math.hypot(chain.pts[i].x - chain.pts[i - 1].x, chain.pts[i].y - chain.pts[i - 1].y);
        }
        return dist;
    }
    for (let i = delta.sectionIndex + 1; i <= index; i++) {
        dist += Math.hypot(chain.pts[i].x - chain.pts[i - 1].x, chain.pts[i].y - chain.pts[i - 1].y);
    }
    return dist;
}

function strokeDeltaBanks(ctx: CanvasRenderingContext2D, chain: RiverChain, delta: RiverDelta, seed: number) {
    const banks = chainBankPoints(chain, true);
    const strokeSide = (bank: Pt[]) => {
        const step = delta.atStart ? -1 : 1;
        let i = delta.sectionIndex;
        let drawing = false;
        let run = 0;
        let dash = true;
        ctx.strokeStyle = INKED_WATER.ink;
        ctx.lineCap = "butt";
        ctx.lineJoin = "round";
        while (delta.atStart ? i >= 0 : i < chain.pts.length) {
            const along = alongDelta(chain, delta, i);
            if (along > delta.L * 0.5) break;
            const width = Math.max(0.05, (chain.pts[delta.sectionIndex].outline || 0.35) * (1 - Math.max(0, along) / (delta.L * 0.5)));
            if (dash) {
                if (!drawing) {
                    ctx.beginPath();
                    ctx.moveTo(bank[i].x, bank[i].y);
                    drawing = true;
                } else ctx.lineTo(bank[i].x, bank[i].y);
            } else if (drawing) {
                ctx.lineWidth = width;
                ctx.stroke();
                drawing = false;
            }
            run += RIVER_W / 8;
            const limit = dash ? (0.34 + ((seed + i) % 4) * 0.04) * delta.W : 0.2 * delta.W;
            if (run >= limit) {
                if (drawing) {
                    ctx.lineWidth = width;
                    ctx.stroke();
                    drawing = false;
                }
                dash = !dash;
                run = 0;
            }
            i += step;
        }
        if (drawing) {
            ctx.lineWidth = Math.max(0.035, delta.W * 0.015);
            ctx.stroke();
        }
    };
    strokeSide(banks.left);
    strokeSide(banks.right);
}

function applyDeltaFade(
    ctx: CanvasRenderingContext2D,
    canvas: HTMLCanvasElement,
    chains: RiverChain[],
    RES: number,
    seed: number
) {
    if (!chains.some(chain => chain.deltas?.length)) return;
    const mask = document.createElement("canvas");
    mask.width = canvas.width;
    mask.height = canvas.height;
    const mctx = mask.getContext("2d")!;
    const img = mctx.createImageData(mask.width, mask.height);
    for (let k = 0; k < img.data.length; k += 4) {
        img.data[k] = 255;
        img.data[k + 1] = 255;
        img.data[k + 2] = 255;
        img.data[k + 3] = 255;
    }
    const boxes = chains.flatMap(chain => (chain.deltas ?? []).map(riverDeltaTipBounds));
    for (const box of boxes) {
        const i0 = Math.max(0, Math.floor(box.minX * RES) - 1);
        const j0 = Math.max(0, Math.floor(box.minY * RES) - 1);
        const i1 = Math.min(mask.width - 1, Math.ceil(box.maxX * RES) + 1);
        const j1 = Math.min(mask.height - 1, Math.ceil(box.maxY * RES) + 1);
        for (let j = j0; j <= j1; j++) {
            for (let i = i0; i <= i1; i++) {
                const x = (i + 0.5) / RES, y = (j + 0.5) / RES;
                let alpha = 1;
                for (const chain of chains) alpha = Math.min(alpha, riverDeltaAlpha(chain, x, y, seed));
                const k = (j * mask.width + i) * 4;
                img.data[k + 3] = Math.min(img.data[k + 3], Math.round(clamp01(alpha) * 255));
            }
        }
    }
    mctx.putImageData(img, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(mask, 0, 0);
    ctx.globalCompositeOperation = "source-over";
}

function applyRiverFade(
    ctx: CanvasRenderingContext2D,
    canvas: HTMLCanvasElement,
    chains: RiverChain[],
    RES: number
) {
    if (!chains.length) return;
    const fadeAt = makeRiverFadeField(chains);
    const mask = document.createElement("canvas");
    mask.width = canvas.width;
    mask.height = canvas.height;
    const mctx = mask.getContext("2d")!;
    const img = mctx.createImageData(mask.width, mask.height);
    for (let j = 0; j < mask.height; j++) {
        for (let i = 0; i < mask.width; i++) {
            const fade = fadeAt((i + 0.5) / RES, (j + 0.5) / RES);
            const k = (j * mask.width + i) * 4;
            img.data[k] = 255;
            img.data[k + 1] = 255;
            img.data[k + 2] = 255;
            img.data[k + 3] = Math.round(clamp01(fade) * 255);
        }
    }
    mctx.putImageData(img, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(mask, 0, 0);
    ctx.globalCompositeOperation = "source-over";
}

function drawRiverPolygons(
    ctx: CanvasRenderingContext2D,
    chains: RiverChain[],
    ink: boolean,
    channelWeight?: WaterField,
    lakeField?: WaterField
) {
    for (const chain of chains) {
        if (chain.pts.length < 2) continue;
        const { left, right } = chainBankPoints(chain, ink);
        const { i0, i1 } = deltaBodyRange(chain);
        if (i1 - i0 < 1) continue;
        const startMouth = chain.mouths?.find(mouth => mouth.atStart);
        const endMouth = chain.mouths?.find(mouth => !mouth.atStart);
        const sliced = i0 > 0 || i1 < chain.pts.length - 1;
        // Channel banks are stroked from the rebuilt shore, not the chain offset.
        if (ink && chain.channel) continue;
        if (ink && sliced) {
            ctx.strokeStyle = INKED_WATER.ink;
            const bodyOutline = Math.max(
                chain.pts[i0].outline,
                chain.pts[i1].outline,
                chain.pts[Math.floor((i0 + i1) / 2)].outline,
                0.12
            );
            ctx.lineWidth = bodyOutline;
            ctx.lineCap = "butt";
            const strokeBank = (bank: Pt[]) => {
                let drawing = false;
                for (let i = i0; i <= i1; i++) {
                    // Only the open ends may enter the lake. A bank sample that
                    // falls in the water on a bend must keep its outline.
                    const nearEnd = i <= i0 + 16 || i >= i1 - 16;
                    const fadeOut = !!(chain.channel && !chain.closed && nearEnd && lakeField && lakeField(bank[i].x, bank[i].y) > 0.05);
                    if (fadeOut) {
                        if (drawing) ctx.stroke();
                        drawing = false;
                        continue;
                    }
                    if (!drawing) {
                        ctx.beginPath();
                        ctx.moveTo(bank[i].x, bank[i].y);
                        drawing = true;
                    } else ctx.lineTo(bank[i].x, bank[i].y);
                }
                if (drawing) ctx.stroke();
            };
            strokeBank(left);
            strokeBank(right);
            if (!chain.channel && (i0 === 0 || i1 === chain.pts.length - 1)) {
                // The open end that is not a delta still needs its bank join.
                const join = i0 === 0 ? 0 : chain.pts.length - 1;
                if ((join === 0 && !chain.deltaStart) || (join === chain.pts.length - 1 && !chain.deltaEnd)) {
                    ctx.beginPath();
                    ctx.moveTo(left[join].x, left[join].y);
                    ctx.lineTo(right[join].x, right[join].y);
                    ctx.stroke();
                }
            }
            continue;
        }
        ctx.beginPath();
        ctx.moveTo(left[i0].x, left[i0].y);
        for (let i = i0 + 1; i <= i1; i++) ctx.lineTo(left[i].x, left[i].y);
        if (endMouth?.shore?.length && i1 === chain.pts.length - 1) {
            const shore = endMouth.shore;
            for (let i = 1; i < shore.length - 1; i++) ctx.lineTo(shore[i].x, shore[i].y);
        }
        for (let i = i1; i >= i0; i--) ctx.lineTo(right[i].x, right[i].y);
        if (startMouth?.shore?.length && i0 === 0) {
            const shore = startMouth.shore;
            for (let i = shore.length - 2; i > 0; i--) ctx.lineTo(shore[i].x, shore[i].y);
        }
        ctx.closePath();
        ctx.fill();
    }
}

function drawRiverChainCurrents(
    ctx: CanvasRenderingContext2D,
    chains: RiverChain[],
    fieldAt: WaterField,
    bankAt: WaterField,
    rng: () => number,
    seed: number
) {
    for (let c = 0; c < chains.length; c++) {
        const pts = chains[c].pts;
        if (pts.length < 3) continue;
        for (const side of [-1, 1]) {
            const shifted: (Pt | null)[] = pts.map((p, i) => {
                const a = pts[Math.max(0, i - 1)];
                const b = pts[Math.min(pts.length - 1, i + 1)];
                const dx = b.x - a.x, dy = b.y - a.y;
                const m = Math.hypot(dx, dy) || 1;
                const bank = side < 0 ? p.left : p.right;
                const offset = bank - INKED_WATER.currentOffset;
                if (offset < 0.08 * WATER_U || p.fade < 0.08) return null;
                if (inDeltaLastHalf(chains[c], i)) return null;
                if (chains[c].channel && !chains[c].closed && (i < 28 || i > pts.length - 29)) return null;
                const q = { x: p.x - (dy / m) * side * offset, y: p.y + (dx / m) * side * offset };
                if (mouthCurrentFade(chains[c], i) < 0.04) return null;
                if (fieldAt(q.x, q.y) <= 0) return null;
                if (bankAt(q.x, q.y) < 0.8 * INKED_WATER.currentOffset) return null;
                return q;
            });
            let i = 0;
            while (i < shifted.length) {
                while (i < shifted.length && !shifted[i]) i++;
                const start = i;
                while (i < shifted.length && shifted[i]) i++;
                const frag = shifted.slice(start, i).filter((p): p is Pt => !!p);
                if (frag.length < 3) continue;
                dashFragment(
                    ctx,
                    wobbleLine(frag, seed + c * 19 + side * 7 + start, INKED_WATER.wobble),
                    rng,
                    1,
                    (x, y) => Math.min(nearestMouthFade(chains[c], x, y), riverDeltaAlpha(chains[c], x, y, seed))
                );
            }
        }
    }
}

function drawCurrentLines(
    ctx: CanvasRenderingContext2D,
    loops: Pt[][],
    fieldAt: WaterField,
    lakeField: WaterField,
    riverField: WaterField,
    bankAt: WaterField,
    rng: () => number,
    seed: number,
    mouths: RiverMouth[],
    marshMask: WaterField,
    channelWeight: WaterField
) {
    for (const loop of loops) {
        const pts = resample(loop, 0.18 * WATER_U);
        let frag: Pt[] = [];
        const flush = () => {
            if (frag.length >= 4) {
                walkOffsetDashes(ctx, frag, INKED_WATER.currentOffset, fieldAt, bankAt, rng, seed, 1);
                walkOffsetDashes(ctx, frag, INKED_WATER.lakeCurrentOffset, fieldAt, bankAt, rng, seed + 41, 0.5);
            }
            frag = [];
        };
        for (const p of pts) {
            if (channelWeight(p.x, p.y) > 0.02 || !isLakeBank(lakeField, riverField, p.x, p.y) || inMouthOpening(mouths, p.x, p.y, 0.4) || onMarshShore(marshMask, p.x, p.y)) {
                flush();
                continue;
            }
            if (frag.length && Math.hypot(p.x - frag[frag.length - 1].x, p.y - frag[frag.length - 1].y) > 1.2) flush();
            frag.push(p);
        }
        flush();
    }
}

function walkOffsetDashes(
    ctx: CanvasRenderingContext2D,
    pts: Pt[],
    offset: number,
    fieldAt: WaterField,
    bankAt: WaterField,
    rng: () => number,
    seed: number,
    density: number
) {
    const shifted: (Pt | null)[] = pts.map(p => {
        const n = inwardNormal(fieldAt, p.x, p.y);
        if (!n) return null;
        const q = { x: p.x + n.x * offset, y: p.y + n.y * offset };
        if (fieldAt(q.x, q.y) <= 0) return null;
        if (bankAt(q.x, q.y) < 0.8 * offset) return null;
        return q;
    });

    let i = 0;
    while (i < shifted.length) {
        while (i < shifted.length && !shifted[i]) i++;
        const start = i;
        while (i < shifted.length && shifted[i]) i++;
        const frag = shifted.slice(start, i).filter((p): p is Pt => !!p);
        if (frag.length < 3) continue;
        dashFragment(ctx, wobbleLine(frag, seed + start, INKED_WATER.wobble), rng, density);
    }
}

function dashFragment(
    ctx: CanvasRenderingContext2D,
    pts: Pt[],
    rng: () => number,
    density: number,
    fadeAt?: (x: number, y: number) => number
) {
    const total = pathLength(pts);
    if (total < 0.8 * WATER_U) return;
    let dist = rng() * 0.6 * WATER_U;
    const prevAlpha = ctx.globalAlpha;
    while (dist < total - 0.4 * WATER_U) {
        if (density < 1 && rng() > density) {
            dist += (0.8 + rng() * 2.2) * WATER_U;
            continue;
        }
        const dashLen = (0.8 + rng() * 2.2) * WATER_U;
        const gap = (0.3 + rng() * 1.2) * WATER_U;
        if (dist + 0.8 * WATER_U > total) break;
        const dash = sliceAlong(pts, dist, Math.min(total, dist + dashLen));
        if (pathLength(dash) >= 0.8 * WATER_U) {
            const mid = dash[Math.floor(dash.length / 2)];
            ctx.globalAlpha = prevAlpha * (fadeAt ? fadeAt(mid.x, mid.y) : 1);
            if (ctx.globalAlpha > 0.04) drawTaperedDash(ctx, dash, INKED_WATER.currentWidth);
        }
        dist += dashLen + gap;
    }
    ctx.globalAlpha = prevAlpha;
}

function nearestMouthFade(chain: RiverChain, x: number, y: number) {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < chain.pts.length; i++) {
        const d = Math.hypot(chain.pts[i].x - x, chain.pts[i].y - y);
        if (d < bestD) {
            bestD = d;
            best = i;
        }
    }
    return mouthCurrentFade(chain, best);
}

function sliceAlong(pts: Pt[], from: number, to: number): Pt[] {
    const out: Pt[] = [];
    let walked = 0;
    for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i];
        const seg = Math.hypot(b.x - a.x, b.y - a.y);
        const next = walked + seg;
        if (next >= from && walked <= to && seg > 1e-6) {
            const t0 = clamp01((from - walked) / seg);
            const t1 = clamp01((to - walked) / seg);
            if (out.length === 0) out.push({ x: a.x + (b.x - a.x) * t0, y: a.y + (b.y - a.y) * t0 });
            out.push({ x: a.x + (b.x - a.x) * t1, y: a.y + (b.y - a.y) * t1 });
        }
        walked = next;
        if (walked > to) break;
    }
    return out;
}

function inDeltaLastHalf(chain: RiverChain, index: number) {
    for (const delta of chain.deltas ?? []) {
        if (alongDelta(chain, delta, index) > delta.L * 0.5 && (
            delta.atStart ? index <= delta.sectionIndex : index >= delta.sectionIndex
        )) return true;
    }
    return false;
}

function drawDeltaFingerCurrents(ctx: CanvasRenderingContext2D, chains: RiverChain[], seed: number) {
    ctx.fillStyle = `rgba(${INK_RGB[0]},${INK_RGB[1]},${INK_RGB[2]},0.72)`;
    ctx.lineCap = "butt";
    for (let c = 0; c < chains.length; c++) {
        for (let d = 0; d < (chains[c].deltas?.length ?? 0); d++) {
            const delta = chains[c].deltas![d];
            for (let f = 0; f < delta.fingers.length; f++) {
                const finger = delta.fingers[f];
                if (finger.pts.length < 4) continue;
                const pts = finger.pts.map(p => ({ x: p.x, y: p.y }));
                const total = pathLength(pts);
                let dist = ((seed + c * 13 + f * 7) % 5) * 0.15;
                // Currents follow the finger, then break into short fading dashes.
                while (dist < total * 0.72) {
                    const dashLen = Math.min(total * 0.16, 0.55 * delta.W);
                    const dash = sliceAlong(pts, dist, Math.min(total * 0.78, dist + dashLen));
                    if (dash.length >= 2) {
                        const mid = dash[Math.floor(dash.length / 2)];
                        const fade = riverDeltaAlpha(chains[c], mid.x, mid.y, seed);
                        if (fade > 0.06) {
                            ctx.globalAlpha = fade * 0.8;
                            drawTaperedDash(ctx, dash, INKED_WATER.currentWidth * 0.75);
                        }
                    }
                    dist += dashLen + 0.28 * delta.W + ((f + d) % 3) * 0.08 * delta.W;
                }
                ctx.globalAlpha = 1;
            }
        }
    }
}

function bankOutsideDeltaTail(chain: RiverChain, bank: Pt[]) {
    return bank.filter((_, i) => !inDeltaLastHalf(chain, i));
}

function drawRiverBankDots(
    ctx: CanvasRenderingContext2D,
    chains: RiverChain[],
    fieldAt: WaterField,
    lakeField: WaterField,
    rng: () => number
) {
    for (const chain of chains) {
        if (chain.pts.length < 2) continue;
        const banks = chainBankPoints(chain, true);
        const endSkip = chain.channel && !chain.closed ? Math.max(2, Math.round((1.1 * RIVER_W) / (RIVER_W / 8))) : 0;
        const trimEnds = (bank: Pt[]) => endSkip > 0 ? bank.slice(endSkip, Math.max(endSkip, bank.length - endSkip)) : bank;
        const left = trimEnds(bankOutsideDeltaTail(chain, banks.left));
        const right = trimEnds(bankOutsideDeltaTail(chain, banks.right));
        drawBankClusters(ctx, left, false, fieldAt, lakeField, rng, (x, y, nx, ny) => {
            return nearestBankOffset(left, x, y, nx, ny);
        });
        drawBankClusters(ctx, right, false, fieldAt, lakeField, rng, (x, y, nx, ny) => {
            return nearestBankOffset(right, x, y, nx, ny);
        });
    }
}

function drawLakeBankDots(
    ctx: CanvasRenderingContext2D,
    loops: Pt[][],
    fieldAt: WaterField,
    rng: () => number,
    mouths: RiverMouth[],
    marshMask: WaterField,
    channelWeight: WaterField
) {
    const rim = INKED_WATER.outlineWidth * 0.55;
    for (const loop of loops) {
        if (loop.length < 6) continue;
        let frag: Pt[] = [];
        const flush = () => {
            if (frag.length >= 4) {
                drawBankClusters(ctx, frag, false, fieldAt, () => -1, rng, (x, y) => distToPolyline(frag, x, y, false));
            }
            frag = [];
        };
        for (const p of loop) {
            if (inMouthOpening(mouths, p.x, p.y, 0.3) || onMarshShore(marshMask, p.x, p.y) || channelWeight(p.x, p.y) > 0.22) {
                flush();
                continue;
            }
            const n = landNormal(fieldAt, p.x, p.y);
            frag.push(n ? { x: p.x + n.x * rim, y: p.y + n.y * rim } : { x: p.x, y: p.y });
        }
        flush();
    }
}

function drawBankClusters(
    ctx: CanvasRenderingContext2D,
    bank: Pt[],
    closed: boolean,
    fieldAt: WaterField,
    lakeField: WaterField,
    rng: () => number,
    offsetOf: (x: number, y: number, nx: number, ny: number) => number
) {
    const samples = bankSamples(bank, closed, 0.12 * RIVER_W);
    if (samples.length < 4) return;
    const total = samples[samples.length - 1].s;
    if (total < 2 * RIVER_W) return;

    let cursor = rng() * 3 * RIVER_W;
    while (cursor < total - 0.4 * RIVER_W) {
        const count = 3 + Math.floor(rng() * 5);
        const spacing = (0.16 + rng() * 0.08) * RIVER_W;
        for (let n = 0; n < count; n++) {
            const s = cursor + n * spacing;
            if (s > total) break;
            const sample = sampleBank(samples, s);
            if (!sample) continue;
            const outward = landNormal(fieldAt, sample.x, sample.y);
            if (!outward) continue;
            const radius = (0.042 + rng() * 0.012) * RIVER_W;
            const minOut = BANK_DOT_MIN + radius;
            const maxOut = BANK_DOT_MAX - radius;
            const out = minOut + rng() * Math.max(0.01, maxOut - minOut);
            const x = sample.x + outward.x * out;
            const y = sample.y + outward.y * out;
            if (!bankMarkOk(x, y, radius, fieldAt, lakeField, offsetOf, outward.x, outward.y)) continue;
            if (rng() < 0.28) {
                const len = (0.06 + rng() * 0.05) * RIVER_W;
                const dir = rng() < 0.5 ? 1 : -1;
                const x2 = x + sample.tx * len * dir;
                const y2 = y + sample.ty * len * dir;
                if (!bankMarkOk(x2, y2, radius * 0.45, fieldAt, lakeField, offsetOf, outward.x, outward.y)) {
                    dot(ctx, x, y, radius);
                    continue;
                }
                ctx.beginPath();
                ctx.moveTo(x, y);
                ctx.lineTo(x2, y2);
                ctx.lineWidth = Math.max(0.03 * RIVER_W, radius * 0.9);
                ctx.strokeStyle = INKED_WATER.ink;
                ctx.lineCap = "round";
                ctx.stroke();
            } else {
                dot(ctx, x, y, radius);
            }
        }
        const span = (count - 1) * spacing;
        // At least 4W between clusters, and enough empty bank to keep coverage near 10%.
        cursor += span + 4 * RIVER_W + rng() * 8 * RIVER_W;
    }
}

function dot(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = INKED_WATER.ink;
    ctx.fill();
}

function bankMarkOk(
    x: number,
    y: number,
    radius: number,
    fieldAt: WaterField,
    lakeField: WaterField,
    offsetOf: (x: number, y: number, nx: number, ny: number) => number,
    nx: number,
    ny: number
) {
    if (fieldAt(x, y) > 0 || fieldAt(x - nx * radius, y - ny * radius) > 0) return false;
    if (finite(lakeField(x, y)) > 0) return false;
    const off = offsetOf(x, y, nx, ny);
    if (off < BANK_DOT_MIN + radius - 0.02 || off > BANK_DOT_MAX - radius + 0.02) return false;
    const inner = offsetOf(x - nx * radius, y - ny * radius, nx, ny);
    const outer = offsetOf(x + nx * radius, y + ny * radius, nx, ny);
    return inner >= BANK_DOT_MIN - 0.04 && outer <= BANK_DOT_MAX + 0.02;
}

function landNormal(fieldAt: WaterField, x: number, y: number) {
    const n = inwardNormal(fieldAt, x, y);
    if (!n) return null;
    return { x: -n.x, y: -n.y };
}

function nearestBankOffset(bank: Pt[], x: number, y: number, nx: number, ny: number) {
    void nx;
    void ny;
    return distToPolyline(bank, x, y, false);
}

type BankSample = Pt & { tx: number; ty: number; s: number };

function bankSamples(pts: Pt[], closed: boolean, step: number): BankSample[] {
    if (pts.length < 2) return [];
    const path = closed ? pts.concat([{ x: pts[0].x, y: pts[0].y }]) : pts;
    const out: BankSample[] = [];
    let traveled = 0;
    let next = 0;
    for (let i = 1; i < path.length; i++) {
        const a = path[i - 1], b = path[i];
        const dx = b.x - a.x, dy = b.y - a.y;
        const len = Math.hypot(dx, dy);
        if (len < 1e-6) continue;
        const tx = dx / len, ty = dy / len;
        while (next <= traveled + len + 1e-6) {
            const t = clamp01((next - traveled) / len);
            out.push({ x: a.x + dx * t, y: a.y + dy * t, tx, ty, s: next });
            next += step;
        }
        traveled += len;
    }
    return out;
}

function sampleBank(samples: BankSample[], s: number): BankSample | null {
    if (!samples.length) return null;
    if (s <= 0) return samples[0];
    for (let i = 1; i < samples.length; i++) {
        if (samples[i].s >= s) {
            const a = samples[i - 1], b = samples[i];
            const span = b.s - a.s || 1;
            const t = (s - a.s) / span;
            return {
                x: a.x + (b.x - a.x) * t,
                y: a.y + (b.y - a.y) * t,
                tx: a.tx,
                ty: a.ty,
                s,
            };
        }
    }
    return samples[samples.length - 1];
}

function distToPolyline(pts: Pt[], x: number, y: number, closed: boolean) {
    let best = Infinity;
    const n = pts.length;
    const last = closed ? n : n - 1;
    for (let i = 0; i < last; i++) {
        const a = pts[i], b = pts[(i + 1) % n];
        const dx = b.x - a.x, dy = b.y - a.y;
        const len2 = dx * dx + dy * dy;
        const t = len2 < 1e-8 ? 0 : clamp01(((x - a.x) * dx + (y - a.y) * dy) / len2);
        const d = Math.hypot(x - (a.x + dx * t), y - (a.y + dy * t));
        if (d < best) best = d;
    }
    return best;
}

function lakeWaveArea(
    lakeField: WaterField,
    marshMask: WaterField,
    w: number,
    h: number
) {
    let area = 0;
    const step = 2;
    for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
            if (finite(lakeField(x, y)) > 0 && marshMask(x, y) < 0.4) area += step * step;
        }
    }
    return area;
}

function waveFits(
    pts: Pt[],
    lakeField: WaterField,
    fieldAt: WaterField,
    bankAt: WaterField,
    marshMask: WaterField,
    margin: number,
    channelWeight: WaterField
) {
    for (const p of pts) {
        if (finite(lakeField(p.x, p.y)) <= 0 || fieldAt(p.x, p.y) <= 0) return false;
        // bankAt is the distance to the shore or an island. lakeField is a soft water depth, not that distance.
        if (bankAt(p.x, p.y) < margin) return false;
        if (marshMask(p.x, p.y) > 0.3) return false;
        if (channelWeight(p.x, p.y) > 0.02) return false;
    }
    return true;
}

/** One hand-drawn wave: 2 or 3 shallow humps, nearly horizontal, tapered at both ends. */
function lakeWavePoints(
    cx: number,
    cy: number,
    len: number,
    humps: number,
    amp: number,
    tilt: number,
    phase: number,
    skew: number
): Pt[] {
    const pts: Pt[] = [];
    const steps = 24;
    const c = Math.cos(tilt), s = Math.sin(tilt);
    for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const along = (t - 0.5) * len;
        const envelope = Math.sin(t * Math.PI);
        const hump = Math.sin(t * Math.PI * humps + phase);
        const shaped = hump * (1 + skew * (t - 0.5));
        const rise = amp * shaped * envelope;
        pts.push({
            x: cx + along * c - rise * s,
            y: cy + along * s + rise * c,
        });
    }
    return pts;
}

function drawLakeWaves(
    ctx: CanvasRenderingContext2D,
    lakeField: WaterField,
    fieldAt: WaterField,
    bankAt: WaterField,
    marshMask: WaterField,
    w: number,
    h: number,
    seed: number,
    channelWeight: WaterField
) {
    const W = RIVER_W;
    const area = lakeWaveArea(lakeField, marshMask, w, h);
    if (area <= 0) return;
    const rng = mulberry32(seed * 9176 + 41);
    const raw = Math.round(area / (120 * W * W));
    const target = raw <= 1 ? 1 : Math.max(3, Math.min(6, raw));
    const placed: Pt[] = [];

    const makeGroup = (short: boolean) => {
        const waves: Pt[][] = [];
        const stack = short ? 2 : 2 + (rng() < 0.5 ? 1 : 0);
        const gap = (0.4 + rng() * 0.2) * W;
        for (let s = 0; s < stack; s++) {
            const len = (short ? 1.15 + rng() * 0.3 : 1.5 + rng()) * W;
            const humps = rng() < 0.55 ? 2 : 3;
            const amp = 0.15 * W;
            const tilt = ((rng() - 0.5) * 10 * Math.PI) / 180;
            const phase = (rng() - 0.5) * 0.7;
            const skew = (rng() - 0.5) * 0.55;
            const shift = (s - (stack - 1) / 2) * (0.35 + rng() * 0.45) * W * (rng() < 0.5 ? -1 : 1);
            const cy = (s - (stack - 1) / 2) * gap;
            waves.push(lakeWavePoints(shift, cy, len, humps, amp, tilt, phase, skew));
        }
        return waves;
    };

    const tryPlace = (margin: number, count: number, short: boolean) => {
        for (let attempt = 0; attempt < 700 && placed.length < count; attempt++) {
            const waves = makeGroup(short);
            const x = rng() * w, y = rng() * h;
            if (placed.some(p => Math.hypot(p.x - x, p.y - y) < 6 * W)) continue;
            const drawn = waves.map(wave => wave.map(p => ({ x: p.x + x, y: p.y + y })));
            if (!drawn.every(wave => waveFits(wave, lakeField, fieldAt, bankAt, marshMask, margin, channelWeight))) continue;
            placed.push({ x, y });
            for (const wave of drawn) drawTaperedDash(ctx, wave, 0.06 * W);
        }
    };

    ctx.save();
    ctx.fillStyle = `rgba(${INK_RGB[0]},${INK_RGB[1]},${INK_RGB[2]},0.8)`;
    tryPlace(2 * W, target, false);
    if (placed.length === 0) tryPlace(1 * W, 1, true);
    ctx.restore();
}

function drawIslandRipples(
    ctx: CanvasRenderingContext2D,
    loops: Pt[][],
    fieldAt: WaterField,
    bankAt: WaterField,
    rng: () => number,
    seed: number,
    channelWeight: WaterField
) {
    for (const loop of loops) {
        if (!isIslandLoop(loop, fieldAt)) continue;
        if (loop.some(p => channelWeight(p.x, p.y) > 0.22)) continue;
        const pts = resample(loop, 0.2 * WATER_U);
        if (pts.length < 8) continue;
        const arcs = 1 + (rng() < 0.55 ? 1 : 0);
        for (let a = 0; a < arcs; a++) {
            const offset = (a === 0 ? 0.2 : 0.4) * WATER_U;
            const start = Math.floor(rng() * pts.length);
            const span = Math.max(6, Math.floor(pts.length * (0.18 + rng() * 0.22)));
            const frag: Pt[] = [];
            for (let i = 0; i < span; i++) {
                const p = pts[(start + i) % pts.length];
                const n = inwardNormal(fieldAt, p.x, p.y);
                if (!n) continue;
                const q = { x: p.x + n.x * offset, y: p.y + n.y * offset };
                if (fieldAt(q.x, q.y) <= 0) continue;
                if (bankAt(q.x, q.y) < 0.8 * offset) continue;
                frag.push(q);
            }
            if (frag.length < 4) continue;
            dashFragment(ctx, wobbleLine(frag, seed + a * 9, INKED_WATER.wobble), rng, 0.85);
        }
    }
}

function pointInLoop(loop: Pt[], x: number, y: number) {
    let inside = false;
    for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
        const a = loop[i], b = loop[j];
        const crosses = (a.y > y) !== (b.y > y)
            && x < ((b.x - a.x) * (y - a.y)) / ((b.y - a.y) || 1e-9) + a.x;
        if (crosses) inside = !inside;
    }
    return inside;
}

function isIslandLoop(loop: Pt[], fieldAt: WaterField) {
    if (loop.length < 6) return false;
    let cx = 0, cy = 0;
    for (const p of loop) {
        cx += p.x;
        cy += p.y;
    }
    cx /= loop.length;
    cy /= loop.length;
    // A bent river outline can have its centroid on land. That land is outside
    // the loop, so the contour is a shore, not an island.
    if (fieldAt(cx, cy) >= 0 || !pointInLoop(loop, cx, cy)) return false;
    let wet = 0;
    let seen = 0;
    const step = Math.max(1, Math.floor(loop.length / 8));
    for (let i = 0; i < loop.length; i += step) {
        const p = loop[i];
        const dx = p.x - cx, dy = p.y - cy;
        const m = Math.hypot(dx, dy) || 1;
        seen++;
        if (fieldAt(p.x + (dx / m) * 1.4, p.y + (dy / m) * 1.4) > 0) wet++;
    }
    return seen > 0 && wet >= seen * 0.6;
}

function drawReeds(
    ctx: CanvasRenderingContext2D,
    loops: Pt[][],
    fieldAt: WaterField,
    lakeField: WaterField,
    riverField: WaterField,
    rng: () => number,
    seed: number,
    mouths: RiverMouth[],
    marshMask: WaterField,
    channelWeight: WaterField = () => 0
) {
    const lakeLoops = loops.filter(loop =>
        loop.some(p => isLakeBank(lakeField, riverField, p.x, p.y) && !isIslandLoop(loop, fieldAt) && channelWeight(p.x, p.y) <= 0.22)
    );
    if (lakeLoops.length === 0) return;
    const tufts = 2 + (rng() < 0.5 ? 1 : 0);
    let placed = 0;
    for (let t = 0; t < 40 && placed < tufts; t++) {
        const loop = lakeLoops[Math.floor(rng() * lakeLoops.length)];
        const p = loop[Math.floor(rng() * loop.length)];
        if (!isLakeBank(lakeField, riverField, p.x, p.y)) continue;
        if (inMouthOpening(mouths, p.x, p.y, 0.6)) continue;
        if (onMarshShore(marshMask, p.x, p.y)) continue;
        if (isIslandLoop(loop, fieldAt)) continue;
        if (channelWeight(p.x, p.y) > 0.01) continue;
        placed++;
        const blades = 5 + Math.floor(rng() * 5);
        const prev = loop[Math.max(0, loop.indexOf(p) - 1)];
        const next = loop[Math.min(loop.length - 1, loop.indexOf(p) + 1)];
        let tx = next.x - prev.x, ty = next.y - prev.y;
        const tm = Math.hypot(tx, ty) || 1;
        tx /= tm;
        ty /= tm;
        for (let b = 0; b < blades; b++) {
            const h = (0.5 + rng() * 0.5) * WATER_U;
            const along = ((b / Math.max(1, blades - 1)) - 0.5) * 0.85 * WATER_U;
            const x = p.x + tx * along;
            const baseY = p.y + ty * along;
            const lean = (rng() - 0.5) * 0.18 * WATER_U;
            const pts = wobbleLine(
                [
                    { x, y: baseY },
                    { x: x + lean * 0.4, y: baseY - h * 0.55 },
                    { x: x + lean, y: baseY - h },
                ],
                seed + placed * 11 + b,
                INKED_WATER.wobble * 0.6
            );
            ctx.beginPath();
            ctx.moveTo(pts[0].x, pts[0].y);
            for (const q of pts) ctx.lineTo(q.x, q.y);
            ctx.lineWidth = 0.05 * WATER_U;
            ctx.lineCap = "round";
            ctx.stroke();
        }
    }
}
