import { UNIT } from "@hexforge/common/interfaces/render/pathTypes";
import { fbm } from "./lakeGeometry";
import { chainBankPoints, makeRiverFadeField, riverDeltaAlpha, RIVER_W, type RiverChain, type RiverDelta, type RiverMouth } from "./riverChains";
import { inMouthOpening, mouthCurrentFade } from "./riverMouths";
import type { WaterBlurImage } from "./waterBlur";

/** Map drawing unit: one river-lattice step. */
export const WATER_U = UNIT;

export const INKED_WATER = {
    ink: "#15160F",
    riverFill: "#425F73",
    lakeFill: "#3B5668",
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
    marshMask: WaterField;
    seed: number;
    RES: number;
    /** Tinted land-blur stamps. Empty until the images have loaded. */
    blurImages?: WaterBlurImage[];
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

function buildFieldGrid(field: WaterField, w: number, h: number, RES: number) {
    const gw = Math.ceil(w * RES) + 1;
    const gh = Math.ceil(h * RES) + 1;
    const grid = new Float32Array(gw * gh);
    for (let j = 0; j < gh; j++) {
        for (let i = 0; i < gw; i++) {
            grid[j * gw + i] = finite(field(i / RES, j / RES));
        }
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

function strokeLakeBank(ctx: CanvasRenderingContext2D, pts: Pt[], seed: number, mouths: RiverMouth[]) {
    if (pts.length < 2) return;
    for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i];
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        if (inMouthOpening(mouths, mx, my, INKED_WATER.outlineWidth)) continue;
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
export function paintInkedWater(ctx: CanvasRenderingContext2D, paint: InkedWaterPaint) {
    const { w, h, field, lakeField, riverField, marshMask, seed, RES } = paint;
    const riverChains = paint.riverChains ?? [];
    const mouths = paint.mouths ?? [];
    const blurImages = paint.blurImages ?? [];
    const rng = mulberry32(seed * 997 + 13);
    const { grid, gw, gh } = buildFieldGrid(field, w, h, RES);
    const fieldAt = (x: number, y: number) => sampleGrid(grid, gw, gh, x * RES, y * RES);

    const mask = new Uint8Array(gw * gh);
    for (let k = 0; k < grid.length; k++) mask[k] = grid[k] > 0 ? 1 : 0;
    const bankDist = distanceToBank(mask, gw, gh, RES);
    const bankAt = (x: number, y: number) => sampleGrid(bankDist, gw, gh, x * RES, y * RES);

    const loops = marchingContours(grid, gw, gh, RES).map(loop => resample(loop, 0.18));
    const lakeGrid = buildFieldGrid(lakeField, w, h, RES);
    const lakeLoops = marchingContours(lakeGrid.grid, lakeGrid.gw, lakeGrid.gh, RES).map(loop => resample(loop, 0.18));

    ctx.save();
    ctx.scale(RES, RES);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";

    // 1a. Lake banks from the union-style lake outline, then every river ink circle.
    // River water is filled afterwards, so a lake stroke cannot cross a mouth.
    ctx.strokeStyle = INKED_WATER.ink;
    ctx.fillStyle = INKED_WATER.ink;
    for (const loop of lakeLoops) {
        strokeLakeBank(ctx, loop, seed + 5, mouths);
    }

    // Rivers are drawn on their own layer so a dead-end fade can mask the
    // whole stroke, including outline, current lines, and stipple.
    const riverLayer = paintRiverLayer(w, h, RES, riverChains, lakeField, mouths, seed);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(riverLayer, 0, 0);
    ctx.restore();

    // 1b/2. Fill lakes and the river-lake blend on top, leaving the outline outside.
    const W = Math.ceil(w * RES), H = Math.ceil(h * RES);
    const img = ctx.createImageData(W, H);
    for (let j = 0; j < H; j++) {
        for (let i = 0; i < W; i++) {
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
                if (lf <= 0) continue;
                let col: RGB;
                if (lf > 0 && rf > 0) {
                    col = mix(RIVER_RGB, LAKE_RGB, smooth(0, INKED_WATER.blend, lf));
                } else if (lf > 0) {
                    col = LAKE_RGB;
                } else if (rf > 0 && lf > -INKED_WATER.blend) {
                    col = mix(LAKE_RGB, RIVER_RGB, smooth(0, INKED_WATER.blend, -lf));
                } else {
                    col = rf > 0 ? RIVER_RGB : LAKE_RGB;
                }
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

    // Soft land-style stamps across the whole water body, before any ink lines.
    if (blurImages.length) {
        stampWaterBlur(ctx, w, h, RES, fieldAt, marshMask, riverChains, blurImages, seed);
    }

    ctx.save();
    ctx.scale(RES, RES);

    // River currents and bank dots sit on top of the color, then fade with the dead end.
    if (mouths.some(mouth => mouth.flow === "in")) {
        paintInflowFans(ctx, w, h, RES, mouths, lakeField, fieldAt);
    }

    // Lake waves sit on the color patches and stay inside the lake shape.
    if (lakeLoops.length) {
        ctx.save();
        clipToWater(ctx, lakeLoops);
        drawLakeWaves(ctx, lakeField, fieldAt, bankAt, marshMask, mouths, w, h, seed);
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
    drawCurrentLines(ctx, lakeLoops, fieldAt, lakeField, riverField, bankAt, rng, seed, mouths);
    ctx.restore();

    // 5. Island ripple arcs.
    ctx.save();
    if (loops.length) clipToWater(ctx, loops);
    ctx.fillStyle = `rgba(${INK_RGB[0]},${INK_RGB[1]},${INK_RGB[2]},0.8)`;
    drawIslandRipples(ctx, loops, fieldAt, bankAt, rng, seed);
    ctx.restore();

    // 6. Bank stipple on land.
    ctx.fillStyle = INKED_WATER.ink;
    drawLakeBankDots(ctx, lakeLoops, fieldAt, rng, mouths);

    // 7. Reeds on lake banks.
    ctx.strokeStyle = INKED_WATER.ink;
    ctx.fillStyle = INKED_WATER.ink;
    drawReeds(ctx, lakeLoops, fieldAt, lakeField, riverField, rng, seed, mouths);
    if (mouths.some(mouth => mouth.flow === "in")) {
        paintMouthFlowLines(ctx, mouths, riverChains, lakeLoops, lakeField, fieldAt, rng);
    }

    ctx.restore();
}

function bitmapFrom(img: ImageData) {
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    c.getContext("2d")!.putImageData(img, 0, 0);
    return c;
}

function paintRiverLayer(
    w: number,
    h: number,
    RES: number,
    chains: RiverChain[],
    lakeField: WaterField,
    mouths: RiverMouth[],
    seed: number
) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(w * RES);
    canvas.height = Math.ceil(h * RES);
    const ctx = canvas.getContext("2d")!;
    ctx.scale(RES, RES);
    ctx.lineJoin = "round";
    ctx.lineCap = "butt";
    ctx.fillStyle = INKED_WATER.ink;
    drawRiverPolygons(ctx, chains, true);
    ctx.fillStyle = INKED_WATER.riverFill;
    drawRiverPolygons(ctx, chains, false);
    drawRiverDeltas(ctx, chains, seed);
    applyRiverFade(ctx, canvas, chains, RES);
    applyDeltaFade(ctx, canvas, chains, RES, seed);
    clearRiverInsideLake(canvas, lakeField, mouths, RES);
    openMouthInk(canvas, chains, mouths, lakeField, RES);
    if (mouths.length && chains.some(chain => chain.deltas?.length)) {
        const ctx = canvas.getContext("2d")!;
        ctx.save();
        ctx.scale(RES, RES);
        drawRiverDeltas(ctx, chains, seed);
        ctx.restore();
        applyDeltaFade(ctx, canvas, chains, RES, seed);
        clearRiverInsideLake(canvas, lakeField, mouths, RES);
    }
    return canvas;
}

/** Remove the ink rim across a mouth so the river and lake stay one body. */
function openMouthInk(
    canvas: HTMLCanvasElement,
    chains: RiverChain[],
    mouths: RiverMouth[],
    lakeField: WaterField,
    RES: number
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
    clearRiverInsideLake(canvas, lakeField, mouths, RES);
}

/** River banks and fill stop at the shore. The fan is the only river mark inside the lake. */
function clearRiverInsideLake(
    canvas: HTMLCanvasElement,
    lakeField: WaterField,
    mouths: RiverMouth[],
    RES: number
) {
    if (!mouths.length) return;
    const ctx = canvas.getContext("2d")!;
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    for (let j = 0; j < canvas.height; j++) {
        for (let i = 0; i < canvas.width; i++) {
            const x = (i + 0.5) / RES, y = (j + 0.5) / RES;
            if (finite(lakeField(x, y)) <= 0) continue;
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

/** Draw the same tinted, rotated, blurred stamps the land background uses, clipped to water. */
function stampWaterBlur(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    RES: number,
    fieldAt: WaterField,
    marshMask: WaterField,
    chains: RiverChain[],
    stamps: WaterBlurImage[],
    seed: number
) {
    const rng = mulberry32(seed * 419 + 29);
    const layer = document.createElement("canvas");
    layer.width = Math.ceil(w * RES);
    layer.height = Math.ceil(h * RES);
    const lctx = layer.getContext("2d")!;
    const step = 210;
    for (let y = -step; y < h + step; y += step) {
        for (let x = -step; x < w + step; x += step) {
            const stamp = stamps[Math.floor(rng() * stamps.length)];
            const size = 350 + rng() * 150;
            const cx = x + rng() * step;
            const cy = y + rng() * step;
            const rotate = rng() * Math.PI * 2;
            const flip = rng() < 0.5;
            // Land stamps sit near 0.1–0.3, but these water tints are close to the
            // base fill, so the opacity is higher or the patches disappear.
            const opacity = 0.5 + rng() * 0.18;
            const blurPx = (0.2 + rng() * 0.8) * 16 * RES;
            const drawn = blurredStamp(stamp.image, size * RES, blurPx);
            lctx.save();
            lctx.globalAlpha = opacity;
            lctx.translate(cx * RES, cy * RES);
            lctx.rotate(rotate);
            if (flip) lctx.scale(-1, 1);
            lctx.drawImage(drawn.canvas, -drawn.canvas.width / 2, -drawn.canvas.height / 2);
            lctx.restore();
        }
    }

    const img = lctx.getImageData(0, 0, layer.width, layer.height);
    for (let j = 0; j < layer.height; j++) {
        for (let i = 0; i < layer.width; i++) {
            const x = (i + 0.5) / RES, y = (j + 0.5) / RES;
            const k = (j * layer.width + i) * 4;
            if (img.data[k + 3] === 0) continue;
            const cover = fieldAt(x, y) > 0 ? clamp01(fieldAt(x, y) * RES + 0.5) : 0;
            const marsh = marshMask(x, y) > 0.92 ? 0 : 1;
            img.data[k + 3] = Math.round(img.data[k + 3] * cover * marsh);
        }
    }
    lctx.putImageData(img, 0, 0);
    applyRiverFade(lctx, layer, chains, RES);
    applyDeltaFade(lctx, layer, chains, RES, seed);

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(layer, 0, 0);
    ctx.restore();
}

function blurredStamp(image: HTMLImageElement, sizePx: number, blurPx: number) {
    const pad = Math.ceil(blurPx * 2) + 2;
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(sizePx) + pad * 2;
    canvas.height = Math.ceil(sizePx) + pad * 2;
    const ctx = canvas.getContext("2d")!;
    ctx.filter = `blur(${blurPx}px)`;
    ctx.drawImage(image, pad, pad, sizePx, sizePx);
    return { canvas, pad };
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
    for (let j = 0; j < mask.height; j++) {
        for (let i = 0; i < mask.width; i++) {
            const x = (i + 0.5) / RES, y = (j + 0.5) / RES;
            let alpha = 1;
            for (const chain of chains) alpha = Math.min(alpha, riverDeltaAlpha(chain, x, y, seed));
            const k = (j * mask.width + i) * 4;
            img.data[k] = 255;
            img.data[k + 1] = 255;
            img.data[k + 2] = 255;
            img.data[k + 3] = Math.round(clamp01(alpha) * 255);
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

function drawRiverPolygons(ctx: CanvasRenderingContext2D, chains: RiverChain[], ink: boolean) {
    for (const chain of chains) {
        if (chain.pts.length < 2) continue;
        const { left, right } = chainBankPoints(chain, ink);
        const { i0, i1 } = deltaBodyRange(chain);
        if (i1 - i0 < 1) continue;
        const startMouth = chain.mouths?.find(mouth => mouth.atStart);
        const endMouth = chain.mouths?.find(mouth => !mouth.atStart);
        const sliced = i0 > 0 || i1 < chain.pts.length - 1;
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
            ctx.beginPath();
            ctx.moveTo(left[i0].x, left[i0].y);
            for (let i = i0 + 1; i <= i1; i++) ctx.lineTo(left[i].x, left[i].y);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(right[i0].x, right[i0].y);
            for (let i = i0 + 1; i <= i1; i++) ctx.lineTo(right[i].x, right[i].y);
            ctx.stroke();
            if (i0 === 0 || i1 === chain.pts.length - 1) {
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
    mouths: RiverMouth[]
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
            if (!isLakeBank(lakeField, riverField, p.x, p.y) || inMouthOpening(mouths, p.x, p.y, 0.4)) {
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
        const left = bankOutsideDeltaTail(chain, banks.left);
        const right = bankOutsideDeltaTail(chain, banks.right);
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
    mouths: RiverMouth[]
) {
    const rim = INKED_WATER.outlineWidth * 0.55;
    for (const loop of loops) {
        if (loop.length < 6) continue;
        const outer: Pt[] = [];
        for (const p of loop) {
            const n = landNormal(fieldAt, p.x, p.y);
            if (!n) {
                outer.push({ x: p.x, y: p.y });
                continue;
            }
            outer.push({ x: p.x + n.x * rim, y: p.y + n.y * rim });
        }
        const kept = outer.filter(p => !inMouthOpening(mouths, p.x, p.y, 0.3));
        if (kept.length < 4) continue;
        drawBankClusters(ctx, kept, false, fieldAt, () => -1, rng, (x, y) => distToPolyline(kept, x, y, false));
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

function inMouthFan(mouths: RiverMouth[], x: number, y: number) {
    return mouths.some(mouth => {
        if (mouth.flow !== "in") return false;
        const vx = x - mouth.x, vy = y - mouth.y;
        const along = vx * mouth.dx + vy * mouth.dy;
        const reach = 4.4 * mouth.width;
        if (along < -0.4 * mouth.width || along > reach) return false;
        const dist = Math.hypot(vx, vy) || 1e-4;
        const ang = Math.acos(clamp01((vx * mouth.dx + vy * mouth.dy) / dist));
        return ang < (42 * Math.PI) / 180;
    });
}

function waveFits(
    pts: Pt[],
    lakeField: WaterField,
    fieldAt: WaterField,
    bankAt: WaterField,
    marshMask: WaterField,
    mouths: RiverMouth[],
    margin: number
) {
    for (const p of pts) {
        if (finite(lakeField(p.x, p.y)) <= 0 || fieldAt(p.x, p.y) <= 0) return false;
        // bankAt is the distance to the shore or an island. lakeField is a soft water depth, not that distance.
        if (bankAt(p.x, p.y) < margin) return false;
        if (marshMask(p.x, p.y) > 0.3) return false;
        if (inMouthFan(mouths, p.x, p.y)) return false;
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
    mouths: RiverMouth[],
    w: number,
    h: number,
    seed: number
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
            if (!drawn.every(wave => waveFits(wave, lakeField, fieldAt, bankAt, marshMask, mouths, margin))) continue;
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
    seed: number
) {
    for (const loop of loops) {
        if (!isIslandLoop(loop, fieldAt)) continue;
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

function isIslandLoop(loop: Pt[], fieldAt: WaterField) {
    let cx = 0, cy = 0;
    for (const p of loop) {
        cx += p.x;
        cy += p.y;
    }
    cx /= loop.length;
    cy /= loop.length;
    return fieldAt(cx, cy) < 0;
}

function drawReeds(
    ctx: CanvasRenderingContext2D,
    loops: Pt[][],
    fieldAt: WaterField,
    lakeField: WaterField,
    riverField: WaterField,
    rng: () => number,
    seed: number,
    mouths: RiverMouth[]
) {
    const lakeLoops = loops.filter(loop =>
        loop.some(p => isLakeBank(lakeField, riverField, p.x, p.y) && !isIslandLoop(loop, fieldAt))
    );
    if (lakeLoops.length === 0) return;
    const tufts = 2 + (rng() < 0.5 ? 1 : 0);
    let placed = 0;
    for (let t = 0; t < 40 && placed < tufts; t++) {
        const loop = lakeLoops[Math.floor(rng() * lakeLoops.length)];
        const p = loop[Math.floor(rng() * loop.length)];
        if (!isLakeBank(lakeField, riverField, p.x, p.y)) continue;
        if (inMouthOpening(mouths, p.x, p.y, 0.6)) continue;
        if (isIslandLoop(loop, fieldAt)) continue;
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

function paintInflowFans(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    RES: number,
    mouths: RiverMouth[],
    lakeField: WaterField,
    fieldAt: WaterField
) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(w * RES);
    canvas.height = Math.ceil(h * RES);
    const fctx = canvas.getContext("2d")!;
    const img = fctx.createImageData(canvas.width, canvas.height);
    const half = (35 * Math.PI) / 180;
    for (const mouth of mouths) {
        if (mouth.flow !== "in") continue;
        const len = 4 * mouth.width;
        const reach = len + mouth.width;
        const minX = Math.max(0, Math.floor((mouth.x - reach) * RES));
        const maxX = Math.min(canvas.width - 1, Math.ceil((mouth.x + reach) * RES));
        const minY = Math.max(0, Math.floor((mouth.y - reach) * RES));
        const maxY = Math.min(canvas.height - 1, Math.ceil((mouth.y + reach) * RES));
        for (let j = minY; j <= maxY; j++) {
            for (let i = minX; i <= maxX; i++) {
                const x = (i + 0.5) / RES, y = (j + 0.5) / RES;
                if (finite(lakeField(x, y)) <= -0.15 || fieldAt(x, y) <= 0) continue;
                const vx = x - mouth.x, vy = y - mouth.y;
                const along = vx * mouth.dx + vy * mouth.dy;
                if (along < -0.4 || along > len) continue;
                const dist = Math.hypot(vx, vy) || 1e-4;
                const ang = Math.acos(clamp01((vx * mouth.dx + vy * mouth.dy) / dist));
                const side = 1 - smooth(half * 0.35, half * 1.35, ang);
                if (side <= 0) continue;
                const radial = 1 - clamp01(along / len);
                const alpha = 0.8 * radial * side;
                if (alpha <= 0.01) continue;
                const k = (j * canvas.width + i) * 4;
                const prev = img.data[k + 3] / 255;
                const out = alpha + prev * (1 - alpha);
                img.data[k] = RIVER_RGB[0];
                img.data[k + 1] = RIVER_RGB[1];
                img.data[k + 2] = RIVER_RGB[2];
                img.data[k + 3] = Math.round(out * 255);
            }
        }
    }
    fctx.putImageData(img, 0, 0);

    const soft = document.createElement("canvas");
    soft.width = canvas.width;
    soft.height = canvas.height;
    const sctx = soft.getContext("2d")!;
    sctx.filter = `blur(${Math.max(1.4, 0.28 * RIVER_W * RES)}px)`;
    sctx.drawImage(canvas, 0, 0);
    const blurred = sctx.getImageData(0, 0, soft.width, soft.height);
    const core = fctx.getImageData(0, 0, canvas.width, canvas.height);
    for (let k = 0; k < blurred.data.length; k += 4) {
        blurred.data[k + 3] = Math.max(blurred.data[k + 3], Math.round(core.data[k + 3] * 0.92));
        if (blurred.data[k + 3] > 0) {
            blurred.data[k] = RIVER_RGB[0];
            blurred.data[k + 1] = RIVER_RGB[1];
            blurred.data[k + 2] = RIVER_RGB[2];
        }
    }
    for (let j = 0; j < soft.height; j++) {
        for (let i = 0; i < soft.width; i++) {
            const x = (i + 0.5) / RES, y = (j + 0.5) / RES;
            const k = (j * soft.width + i) * 4;
            if (blurred.data[k + 3] === 0) continue;
            if (finite(lakeField(x, y)) <= 0 || fieldAt(x, y) <= 0) blurred.data[k + 3] = 0;
        }
    }
    sctx.putImageData(blurred, 0, 0);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(soft, 0, 0);
    ctx.restore();
}

function lakeCentroid(loops: Pt[][]): Pt | null {
    let x = 0, y = 0, n = 0;
    for (const loop of loops) {
        if (loop.length < 8) continue;
        for (const p of loop) {
            x += p.x;
            y += p.y;
            n++;
        }
    }
    return n ? { x: x / n, y: y / n } : null;
}

function lakeLooksRound(loops: Pt[][], center: Pt) {
    const radii: number[] = [];
    for (const loop of loops) {
        for (const p of loop) radii.push(Math.hypot(p.x - center.x, p.y - center.y));
    }
    if (radii.length < 12) return false;
    const mean = radii.reduce((sum, r) => sum + r, 0) / radii.length;
    if (mean < 1) return false;
    const variance = radii.reduce((sum, r) => sum + (r - mean) * (r - mean), 0) / radii.length;
    return Math.sqrt(variance) / mean < 0.28;
}

/** Unit direction from the river into the lake, from the last 2W of the chain. */
function riverIntoLake(chain: RiverChain, mouth: RiverMouth, lakeField: WaterField, center: Pt | null, round: boolean): Pt {
    const pts = chain.pts;
    const mouthPt = mouth.atStart ? pts[0] : pts[pts.length - 1];
    const span = 2 * mouth.width;
    let walked = 0;
    let upstream = mouthPt;
    if (mouth.atStart) {
        for (let i = 1; i < pts.length; i++) {
            walked += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
            upstream = pts[i];
            if (walked >= span) break;
        }
    } else {
        for (let i = pts.length - 2; i >= 0; i--) {
            walked += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
            upstream = pts[i];
            if (walked >= span) break;
        }
    }
    let dx = mouthPt.x - upstream.x, dy = mouthPt.y - upstream.y;
    const mag = Math.hypot(dx, dy) || 1;
    dx /= mag;
    dy /= mag;
    const ahead = finite(lakeField(mouth.x + dx * 0.8, mouth.y + dy * 0.8));
    const behind = finite(lakeField(mouth.x - dx * 0.8, mouth.y - dy * 0.8));
    if (ahead < behind) {
        dx = -dx;
        dy = -dy;
    }
    if (round && center) {
        const cx = center.x - mouth.x, cy = center.y - mouth.y;
        if (dx * cx + dy * cy < -0.15 * Math.hypot(cx, cy)) {
            dx = -dx;
            dy = -dy;
        }
    }
    return { x: dx, y: dy };
}

function chainForMouth(chains: RiverChain[], mouth: RiverMouth) {
    return chains.find(chain => chain.mouths?.some(item => item === mouth || (
        item.atStart === mouth.atStart && Math.hypot(item.x - mouth.x, item.y - mouth.y) < 0.2
    )));
}

function paintMouthFlowLines(
    ctx: CanvasRenderingContext2D,
    mouths: RiverMouth[],
    chains: RiverChain[],
    lakeLoops: Pt[][],
    lakeField: WaterField,
    fieldAt: WaterField,
    rng: () => number
) {
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 0.05 * WATER_U;
    const center = lakeCentroid(lakeLoops);
    const round = center ? lakeLooksRound(lakeLoops, center) : false;
    mouths.forEach(mouth => {
        if (mouth.flow !== "in") return;
        const chain = chainForMouth(chains, mouth);
        const dir = chain
            ? riverIntoLake(chain, mouth, lakeField, center, round)
            : { x: mouth.dx, y: mouth.dy };
        const count = 5 + Math.floor(rng() * 3);
        // side is d rotated a quarter turn, so a positive offset and a positive rotation share a side.
        const side = { x: -dir.y, y: dir.x };
        const W = mouth.width;
        for (let i = 0; i < count; i++) {
            const t = count === 1 ? 0 : i / (count - 1) - 0.5;
            const len = (1.5 + rng() * 2) * W;
            const build = (sign: number) => {
                const angle = sign * t * (70 * Math.PI) / 180;
                const c = Math.cos(angle), s = Math.sin(angle);
                const dx = dir.x * c + side.x * s;
                const dy = dir.y * c + side.y * s;
                let startX = mouth.x + side.x * (t * 0.8 * W);
                let startY = mouth.y + side.y * (t * 0.8 * W);
                if (finite(lakeField(startX, startY)) <= 0.08) {
                    startX += dir.x * 0.35 * W;
                    startY += dir.y * 0.35 * W;
                }
                const endX = startX + dx * len;
                const endY = startY + dy * len;
                const signed = (x: number, y: number) => (x - mouth.x) * side.x + (y - mouth.y) * side.y;
                return { dx, dy, startX, startY, endX, endY, signed };
            };
            const opensOut = (line: { startX: number; startY: number; endX: number; endY: number; signed: (x: number, y: number) => number }) => {
                const start = line.signed(line.startX, line.startY);
                const end = line.signed(line.endX, line.endY);
                return start * end > 0 && Math.abs(end) > Math.abs(start);
            };
            let line = build(1);
            const middle = Math.abs(t) < 1e-6;
            if (!middle && !opensOut(line)) line = build(-1);
            if (!middle && !opensOut(line)) continue;
            const pts: Pt[] = [];
            const steps = Math.max(12, Math.round(len / (0.1 * W)));
            for (let s = 0; s <= steps; s++) {
                const u = s / steps;
                const x = line.startX + (line.endX - line.startX) * u;
                const y = line.startY + (line.endY - line.startY) * u;
                if (finite(lakeField(x, y)) <= 0.04 || fieldAt(x, y) <= 0) break;
                pts.push({ x, y });
            }
            if (pts.length < 6) continue;
            const dash = 0.42 * mouth.width;
            const gap = 0.22 * mouth.width;
            let walked = 0;
            let drawing = true;
            let budget = dash * (0.7 + rng() * 0.5);
            ctx.beginPath();
            ctx.moveTo(pts[0].x, pts[0].y);
            const flush = (alpha: number) => {
                ctx.strokeStyle = `rgba(${INK_RGB[0]},${INK_RGB[1]},${INK_RGB[2]},${alpha})`;
                ctx.stroke();
                ctx.beginPath();
            };
            for (let i = 1; i < pts.length; i++) {
                const seg = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
                walked += seg;
                const fade = 0.88 * (1 - walked / len);
                if (drawing) ctx.lineTo(pts[i].x, pts[i].y);
                else ctx.moveTo(pts[i].x, pts[i].y);
                budget -= seg;
                if (budget <= 0) {
                    if (drawing) flush(Math.max(0.08, fade));
                    drawing = !drawing;
                    budget = drawing ? dash * (0.65 + rng() * 0.55) : gap * (0.7 + rng() * 0.6);
                    ctx.moveTo(pts[i].x, pts[i].y);
                }
            }
            if (drawing) flush(0.12);
        }
    });
    ctx.restore();
}
