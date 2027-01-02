import {
    makeRiverChainField,
    RIVER_W,
    shapeChannelChain,
    type RiverChain,
    type RiverPt,
} from "./riverChains";
import { rasterOf } from "./waterRaster";

type WaterField = (x: number, y: number) => number;

/** A shore-to-shore gap narrower than this is a channel, not a lake. */
export const CHANNEL_LIMIT = 3 * RIVER_W;
/** Shape and color ease from channel into lake over this distance. */
export const CHANNEL_BLEND = 3 * RIVER_W;

export interface ChannelRebuild {
    /** Final water shape. > 0 is water. */
    field: WaterField;
    /** Lake coloring. Negative through a full channel. */
    lakeField: WaterField;
    /** Channel water, rebuilt from the river centerline. */
    riverField: WaterField;
    /** 1 inside a channel, easing to 0 across CHANNEL_BLEND where it opens into a lake. */
    weight: WaterField;
    chains: RiverChain[];
}

interface Grid {
    data: Float32Array;
    gw: number;
    gh: number;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smoothstep = (a: number, b: number, v: number) => {
    const t = clamp01((v - a) / (b - a || 1));
    return t * t * (3 - 2 * t);
};

function sample(grid: Grid, x: number, y: number) {
    const fx = Math.max(0, Math.min(grid.gw - 1.001, x));
    const fy = Math.max(0, Math.min(grid.gh - 1.001, y));
    const i = Math.floor(fx), j = Math.floor(fy);
    const u = fx - i, v = fy - j;
    const a = grid.data[j * grid.gw + i];
    const b = grid.data[j * grid.gw + i + 1];
    const c = grid.data[(j + 1) * grid.gw + i];
    const d = grid.data[(j + 1) * grid.gw + i + 1];
    return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
}

function buildGrid(field: WaterField, w: number, h: number): Grid {
    const gw = Math.ceil(w) + 1;
    const gh = Math.ceil(h) + 1;
    const ready = rasterOf(field);
    if (ready && ready.step === 1 && ready.gw === gw && ready.gh === gh) {
        return { data: ready.grid, gw, gh };
    }
    const data = new Float32Array(gw * gh);
    for (let j = 0; j < gh; j++) {
        for (let i = 0; i < gw; i++) {
            const v = field(i, j);
            data[j * gw + i] = Number.isFinite(v) ? v : -1e6;
        }
    }
    return { data, gw, gh };
}

function contours(grid: Grid): RiverPt[][] {
    const { data, gw, gh } = grid;
    const segs: [RiverPt, RiverPt][] = [];
    const lerp = (x0: number, y0: number, v0: number, x1: number, y1: number, v1: number): RiverPt => {
        const t = v0 === v1 ? 0.5 : v0 / (v0 - v1);
        return { x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t };
    };
    for (let j = 0; j < gh - 1; j++) {
        for (let i = 0; i < gw - 1; i++) {
            const v0 = data[j * gw + i];
            const v1 = data[j * gw + i + 1];
            const v2 = data[(j + 1) * gw + i + 1];
            const v3 = data[(j + 1) * gw + i];
            const idx = (v0 > 0 ? 1 : 0) | (v1 > 0 ? 2 : 0) | (v2 > 0 ? 4 : 0) | (v3 > 0 ? 8 : 0);
            if (idx === 0 || idx === 15) continue;
            const top = () => lerp(i, j, v0, i + 1, j, v1);
            const right = () => lerp(i + 1, j, v1, i + 1, j + 1, v2);
            const bot = () => lerp(i, j + 1, v3, i + 1, j + 1, v2);
            const left = () => lerp(i, j, v0, i, j + 1, v3);
            const pair = (a: RiverPt, b: RiverPt) => segs.push([a, b]);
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

function stitch(segs: [RiverPt, RiverPt][]): RiverPt[][] {
    const snap = 0.2;
    const key = (p: RiverPt) => `${Math.round(p.x / snap)}:${Math.round(p.y / snap)}`;
    const adj = new Map<string, RiverPt[]>();
    const pts = new Map<string, RiverPt>();
    const add = (a: RiverPt, b: RiverPt) => {
        const ka = key(a), kb = key(b);
        if (ka === kb) return;
        pts.set(ka, a);
        pts.set(kb, b);
        const la = adj.get(ka);
        if (la) la.push(b);
        else adj.set(ka, [b]);
        const lb = adj.get(kb);
        if (lb) lb.push(a);
        else adj.set(kb, [a]);
    };
    for (const [a, b] of segs) add(a, b);

    const used = new Set<string>();
    const edgeId = (a: RiverPt, b: RiverPt) => {
        const ka = key(a), kb = key(b);
        return ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
    };
    const loops: RiverPt[][] = [];
    for (const start of adj.keys()) {
        const origin = pts.get(start)!;
        for (const first of adj.get(start) ?? []) {
            const id0 = edgeId(origin, first);
            if (used.has(id0)) continue;
            const loop = [origin];
            let prev = origin;
            let cur = first;
            used.add(id0);
            let closed = false;
            for (let n = 0; n < segs.length + 2; n++) {
                loop.push(cur);
                if (key(cur) === start) {
                    closed = true;
                    break;
                }
                const nexts = adj.get(key(cur)) ?? [];
                let next: RiverPt | null = null;
                for (const cand of nexts) {
                    if (key(cand) === key(prev)) continue;
                    const id = edgeId(cur, cand);
                    if (used.has(id)) continue;
                    next = cand;
                    used.add(id);
                    break;
                }
                if (!next) break;
                prev = cur;
                cur = next;
            }
            if (closed && loop.length >= 8) loops.push(loop);
        }
    }
    return loops;
}

function pointInLoop(loop: RiverPt[], x: number, y: number) {
    let inside = false;
    for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
        const a = loop[i], b = loop[j];
        const crosses = (a.y > y) !== (b.y > y)
            && x < ((b.x - a.x) * (y - a.y)) / ((b.y - a.y) || 1e-9) + a.x;
        if (crosses) inside = !inside;
    }
    return inside;
}

function isIsland(loop: RiverPt[], grid: Grid) {
    let cx = 0, cy = 0;
    for (const p of loop) {
        cx += p.x;
        cy += p.y;
    }
    cx /= loop.length;
    cy /= loop.length;
    if (sample(grid, cx, cy) >= 0 || !pointInLoop(loop, cx, cy)) return false;
    let wet = 0, seen = 0;
    const step = Math.max(1, Math.floor(loop.length / 10));
    for (let i = 0; i < loop.length; i += step) {
        const p = loop[i];
        const dx = p.x - cx, dy = p.y - cy;
        const m = Math.hypot(dx, dy) || 1;
        seen++;
        if (sample(grid, p.x + (dx / m) * 2.2, p.y + (dy / m) * 2.2) > 0) wet++;
    }
    return seen > 0 && wet >= seen * 0.6;
}

function resampleLoop(loop: RiverPt[], step: number): RiverPt[] {
    const closed = loop.concat([loop[0]]);
    const out: RiverPt[] = [{ x: closed[0].x, y: closed[0].y }];
    let carry = 0;
    for (let i = 1; i < closed.length; i++) {
        const a = closed[i - 1], b = closed[i];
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
    if (out.length > 2) {
        const last = out[out.length - 1];
        if (Math.hypot(last.x - out[0].x, last.y - out[0].y) < step * 0.4) out.pop();
    }
    return out;
}

function outwardNormal(grid: Grid, x: number, y: number): RiverPt | null {
    const e = 0.8;
    // Field rises into water. On an island shore that is away from the land centroid side...
    // Gradient points toward increasing water, which is off the island into the channel.
    const gx = sample(grid, x + e, y) - sample(grid, x - e, y);
    const gy = sample(grid, x, y + e) - sample(grid, x, y - e);
    const m = Math.hypot(gx, gy);
    return m > 1e-4 ? { x: gx / m, y: gy / m } : null;
}

function rayWidth(grid: Grid, x: number, y: number, nx: number, ny: number, limit: number) {
    const step = 0.6;
    let prev = 0.4;
    for (let d = step; d <= limit; d += step) {
        const v = sample(grid, x + nx * d, y + ny * d);
        if (v <= 0) {
            // Hit the far shore. Back up to the water edge.
            let lo = prev, hi = d;
            for (let k = 0; k < 6; k++) {
                const mid = (lo + hi) / 2;
                if (sample(grid, x + nx * mid, y + ny * mid) > 0) lo = mid;
                else hi = mid;
            }
            return { width: hi, hit: true };
        }
        prev = d;
    }
    return { width: limit, hit: false };
}

interface ShoreSample {
    x: number;
    y: number;
    nx: number;
    ny: number;
    width: number;
    hit: boolean;
    cx: number;
    cy: number;
}

function measureIsland(loop: RiverPt[], grid: Grid): ShoreSample[] {
    const pts = resampleLoop(loop, 1.4);
    const out: ShoreSample[] = [];
    const limit = CHANNEL_LIMIT + CHANNEL_BLEND + 2 * RIVER_W;
    for (const p of pts) {
        const n = outwardNormal(grid, p.x, p.y);
        if (!n) continue;
        const hit = rayWidth(grid, p.x, p.y, n.x, n.y, limit);
        const width = hit.width;
        out.push({
            x: p.x,
            y: p.y,
            nx: n.x,
            ny: n.y,
            width,
            hit: hit.hit,
            cx: p.x + n.x * width * 0.5,
            cy: p.y + n.y * width * 0.5,
        });
    }
    return out;
}

function runsOf(flags: boolean[]): { start: number; end: number; closed: boolean }[] {
    const n = flags.length;
    if (!n) return [];
    if (flags.every(Boolean)) return [{ start: 0, end: n, closed: true }];
    const runs: { start: number; end: number; closed: boolean }[] = [];
    let i = 0;
    while (i < n) {
        while (i < n && !flags[i]) i++;
        if (i >= n) break;
        const start = i;
        while (i < n && flags[i]) i++;
        runs.push({ start, end: i, closed: false });
    }
    // Join a run that wraps across the seam.
    if (runs.length >= 2 && flags[0] && flags[n - 1]) {
        const first = runs[0];
        const last = runs[runs.length - 1];
        runs.pop();
        runs[0] = { start: last.start, end: first.end + n, closed: false };
    }
    return runs.filter(run => run.end - run.start >= 4);
}

function sampleRun(samples: ShoreSample[], start: number, end: number): ShoreSample[] {
    const n = samples.length;
    const out: ShoreSample[] = [];
    for (let i = start; i < end; i++) out.push(samples[i % n]);
    return out;
}

function widthAlong(widths: number[], arc: number, total: number) {
    if (widths.length === 0) return RIVER_W;
    const t = clamp01(arc / (total || 1)) * (widths.length - 1);
    const i = Math.min(widths.length - 2, Math.floor(t));
    const u = t - i;
    const a = widths[i], b = widths[Math.min(widths.length - 1, i + 1)];
    return a + (b - a) * u;
}

function channelSample(sample: ShoreSample) {
    return sample.hit && sample.width < CHANNEL_LIMIT && sample.width > 1.2;
}

/** Midline of samples whose ray actually crossed a narrow gap. Pads continue that midline. */
function repairGuide(samples: ShoreSample[], closed: boolean): { pts: RiverPt[]; widths: number[] } {
    const n = samples.length;
    const ok = samples.map(channelSample);
    const cx = samples.map(s => s.cx);
    const cy = samples.map(s => s.cy);
    const widths = samples.map(s => s.width);
    const fill = (i: number, from: number) => {
        const src = samples[from];
        const dst = samples[i];
        // Keep the pad on the channel midline, offset from this sample's island shore.
        const half = Math.max(RIVER_W * 0.45, Math.min(src.width, CHANNEL_LIMIT) * 0.5);
        cx[i] = dst.x + dst.nx * half;
        cy[i] = dst.y + dst.ny * half;
        widths[i] = Math.min(src.width, CHANNEL_LIMIT);
    };
    if (closed) {
        for (let i = 0; i < n; i++) {
            if (ok[i]) continue;
            let prev = i, next = i;
            for (let k = 1; k < n; k++) {
                if (ok[(i - k + n) % n]) { prev = (i - k + n) % n; break; }
            }
            for (let k = 1; k < n; k++) {
                if (ok[(i + k) % n]) { next = (i + k) % n; break; }
            }
            fill(i, prev);
            const span = ((next - prev + n) % n) || 1;
            const t = ((i - prev + n) % n) / span;
            cx[i] = cx[prev] + (cx[next] - cx[prev]) * t;
            cy[i] = cy[prev] + (cy[next] - cy[prev]) * t;
            widths[i] = widths[prev] + (samples[next].width - widths[prev]) * t;
        }
    } else {
        let first = ok.findIndex(Boolean);
        let last = -1;
        for (let i = n - 1; i >= 0; i--) if (ok[i]) { last = i; break; }
        if (first < 0) first = 0;
        if (last < 0) last = n - 1;
        for (let i = 0; i < first; i++) fill(i, first);
        for (let i = last + 1; i < n; i++) fill(i, last);
        for (let i = first + 1; i < last; i++) {
            if (ok[i]) continue;
            let prev = i - 1;
            while (prev > first && !ok[prev]) prev--;
            let next = i + 1;
            while (next < last && !ok[next]) next++;
            const t = (i - prev) / Math.max(1, next - prev);
            cx[i] = cx[prev] + (cx[next] - cx[prev]) * t;
            cy[i] = cy[prev] + (cy[next] - cy[prev]) * t;
            widths[i] = widths[prev] + (widths[next] - widths[prev]) * t;
        }
        // Open into the lake: widen over the pad, but never follow a ray that escaped into open water.
        const coreW = widths[first];
        const coreEnd = widths[last];
        for (let i = 0; i < first; i++) {
            const t = (first - i) / Math.max(1, first);
            widths[i] = coreW + (Math.min(CHANNEL_LIMIT, coreW * 1.85) - coreW) * t;
        }
        for (let i = last + 1; i < n; i++) {
            const t = (i - last) / Math.max(1, n - 1 - last);
            widths[i] = coreEnd + (Math.min(CHANNEL_LIMIT, coreEnd * 1.85) - coreEnd) * t;
        }
        for (let i = first; i <= last; i++) widths[i] = Math.min(widths[i], CHANNEL_LIMIT * 0.96);
    }
    return {
        pts: samples.map((_, i) => ({ x: cx[i], y: cy[i] })),
        widths,
    };
}

function stampCorridor(
    mask: Float32Array,
    gw: number,
    gh: number,
    samples: ShoreSample[],
    widths: number[],
    closed: boolean,
    pad: number
) {
    const n = samples.length;
    for (let s = 0; s < n; s++) {
        const sample = samples[s];
        const width = widths[s] ?? sample.width;
        // Clear the whole old strip on a closed ring. An open channel only
        // clears its own gap, so a join cannot eat the lake shore.
        const oldGap = sample.hit ? sample.width : width;
        const reach = (closed ? Math.max(width, oldGap) : Math.min(Math.max(width, oldGap), CHANNEL_LIMIT)) + 3.2;
        const i0 = Math.max(0, Math.floor(sample.x - reach - 2));
        const i1 = Math.min(gw - 1, Math.ceil(sample.x + reach + 2));
        const j0 = Math.max(0, Math.floor(sample.y - reach - 2));
        const j1 = Math.min(gh - 1, Math.ceil(sample.y + reach + 2));
        let alongWeight = 1;
        if (!closed) {
            const fromCore = s < pad ? pad - s : s >= n - pad ? s - (n - 1 - pad) : 0;
            const fade = pad > 0 ? 1 - fromCore / pad : 1;
            alongWeight = clamp01(fade);
        }
        if (alongWeight <= 0) continue;
        for (let j = j0; j <= j1; j++) {
            for (let i = i0; i <= i1; i++) {
                const dx = i - sample.x, dy = j - sample.y;
                const along = dx * sample.nx + dy * sample.ny;
                const across = Math.abs(-dx * sample.ny + dy * sample.nx);
                if (across > 2.5) continue;
                if (along < -3.2 || along > reach) continue;
                const k = j * gw + i;
                if (alongWeight > mask[k]) mask[k] = alongWeight;
            }
        }
    }
}

function shoreIndex(samples: ShoreSample[], i: number) {
    const n = samples.length;
    return (i % n + n) % n;
}

/**
 * Open a channel into the lake along the gap between the two shores.
 * The centerline stays midway, and the width never exceeds the local gap,
 * so the join cannot cut a hook into the island.
 */
function buildOpenChannel(
    samples: ShoreSample[],
    start: number,
    end: number,
    corePts: RiverPt[],
    coreWidths: number[]
) {
    const padCount = Math.max(2, Math.round(CHANNEL_BLEND / 1.4));
    const guideSamples: ShoreSample[] = [];
    for (let i = start - padCount; i < end + padCount; i++) {
        guideSamples.push(samples[shoreIndex(samples, i)]);
    }
    const pts = corePts.map(p => ({ x: p.x, y: p.y }));
    const widths = coreWidths.slice();

    const place = (sample: ShoreSample, want: number, from: RiverPt, outward: RiverPt) => {
        const gap = sample.hit ? sample.width : want;
        const width = Math.max(RIVER_W * 0.7, Math.min(want, gap * 0.92));
        if (sample.hit && sample.width > 1.2) {
            const half = width * 0.5;
            return { x: sample.x + sample.nx * half, y: sample.y + sample.ny * half, width };
        }
        const m = Math.hypot(outward.x, outward.y) || 1;
        return { x: from.x + (outward.x / m) * 1.4, y: from.y + (outward.y / m) * 1.4, width };
    };

    const startW = widths[0] || RIVER_W;
    let prev = pts[0];
    let outward = {
        x: corePts[0].x - (corePts[1]?.x ?? corePts[0].x),
        y: corePts[0].y - (corePts[1]?.y ?? corePts[0].y),
    };
    for (let i = padCount - 1; i >= 0; i--) {
        const sample = guideSamples[i];
        const t = (padCount - i) / padCount;
        const gap = sample.hit ? sample.width : CHANNEL_LIMIT;
        // Open only a little. A wide flare cuts the island where the gap is still narrow.
        const open = Math.min(gap * 0.92, Math.min(CHANNEL_LIMIT, startW * 1.25));
        const placed = place(sample, startW + (open - startW) * t, prev, outward);
        pts.unshift({ x: placed.x, y: placed.y });
        widths.unshift(placed.width);
        outward = { x: placed.x - prev.x, y: placed.y - prev.y };
        prev = { x: placed.x, y: placed.y };
    }

    const endW = coreWidths[coreWidths.length - 1] || RIVER_W;
    prev = pts[pts.length - 1];
    outward = {
        x: corePts[corePts.length - 1].x - (corePts[corePts.length - 2]?.x ?? corePts[corePts.length - 1].x),
        y: corePts[corePts.length - 1].y - (corePts[corePts.length - 2]?.y ?? corePts[corePts.length - 1].y),
    };
    for (let i = 0; i < padCount; i++) {
        const sample = guideSamples[padCount + (end - start) + i];
        const t = (i + 1) / padCount;
        const gap = sample.hit ? sample.width : CHANNEL_LIMIT;
        const open = Math.min(gap * 0.92, Math.min(CHANNEL_LIMIT, endW * 1.25));
        const placed = place(sample, endW + (open - endW) * t, prev, outward);
        pts.push({ x: placed.x, y: placed.y });
        widths.push(placed.width);
        outward = { x: placed.x - prev.x, y: placed.y - prev.y };
        prev = { x: placed.x, y: placed.y };
    }

    return { pts, widths, samples: guideSamples, pad: padCount };
}

function blurAt(src: Float32Array, gw: number, gh: number, i: number, j: number, radius: number) {
    let sum = 0, n = 0;
    for (let dj = -radius; dj <= radius; dj++) {
        for (let di = -radius; di <= radius; di++) {
            const x = i + di, y = j + dj;
            if (x < 0 || y < 0 || x >= gw || y >= gh) continue;
            sum += src[y * gw + x];
            n++;
        }
    }
    return sum / n;
}

/** Round the shore over 3W where an open channel meets the lake. */
function smoothNearOpenEnds(data: Float32Array, chains: RiverChain[], gw: number, gh: number) {
    const ends: RiverPt[] = [];
    for (const chain of chains) {
        if (chain.closed || chain.pts.length < 2) continue;
        ends.push(chain.pts[0], chain.pts[chain.pts.length - 1]);
    }
    if (!ends.length) return;
    for (let pass = 0; pass < 3; pass++) {
        const src = data.slice();
        for (let j = 0; j < gh; j++) {
            for (let i = 0; i < gw; i++) {
                let dist = Infinity;
                for (const end of ends) dist = Math.min(dist, Math.hypot(i - end.x, j - end.y));
                const reach = CHANNEL_BLEND + 2 * RIVER_W;
                if (dist > reach) continue;
                const t = 1 - dist / reach;
                const k = j * gw + i;
                data[k] = src[k] * (1 - t) + blurAt(src, gw, gh, i, j, 4) * t;
            }
        }
    }
}

/** Take the corner off a rebuilt channel bank without moving the lake shore. */
function roundChannelBanks(data: Float32Array, weight: Float32Array, gw: number, gh: number) {
    const src = data.slice();
    for (let j = 0; j < gh; j++) {
        for (let i = 0; i < gw; i++) {
            const k = j * gw + i;
            if (weight[k] < 0.55) continue;
            data[k] = src[k] * 0.35 + blurAt(src, gw, gh, i, j, 2) * 0.65;
        }
    }
}

/** Flood a land speck left where a rebuilt bank pinched off a corner. */
function dropLandTips(data: Float32Array, gw: number, gh: number, weight: Float32Array) {
    for (let pass = 0; pass < 3; pass++) {
        const flood: number[] = [];
        for (let j = 1; j < gh - 1; j++) {
            for (let i = 1; i < gw - 1; i++) {
                const k = j * gw + i;
                if (data[k] > 0 || weight[k] < 0.08) continue;
                let wet = 0;
                for (let dj = -1; dj <= 1; dj++) {
                    for (let di = -1; di <= 1; di++) {
                        if ((di || dj) && data[(j + dj) * gw + i + di] > 0) wet++;
                    }
                }
                if (wet >= 5) flood.push(k);
            }
        }
        if (!flood.length) break;
        for (const k of flood) data[k] = 1.2;
    }
}

function dropSpecks(data: Float32Array, gw: number, gh: number) {
    const seen = new Uint8Array(data.length);
    const stack: number[] = [];
    let best: number[] = [];
    const comps: number[][] = [];
    for (let start = 0; start < data.length; start++) {
        if (seen[start] || data[start] <= 0) continue;
        const cells: number[] = [];
        stack.length = 0;
        stack.push(start);
        seen[start] = 1;
        while (stack.length) {
            const k = stack.pop()!;
            cells.push(k);
            const x = k % gw, y = (k - x) / gw;
            const tryPush = (nk: number) => {
                if (nk < 0 || nk >= data.length || seen[nk] || data[nk] <= 0) return;
                seen[nk] = 1;
                stack.push(nk);
            };
            if (x > 0) tryPush(k - 1);
            if (x + 1 < gw) tryPush(k + 1);
            if (y > 0) tryPush(k - gw);
            if (y + 1 < gh) tryPush(k + gw);
        }
        comps.push(cells);
        if (cells.length > best.length) best = cells;
    }
    for (const cells of comps) {
        if (cells === best || cells.length >= 28) continue;
        for (const k of cells) data[k] = -1;
    }
}

/**
 * Find island shores whose water gap is narrower than 3W and rebuild those
 * stretches as rivers. Open water around an island is left unchanged.
 */
export function rebuildIslandChannels(
    field: WaterField,
    w: number,
    h: number,
    seed: number
): ChannelRebuild {
    const grid = buildGrid(field, w, h);
    const loops = contours(grid);
    const islands = loops.filter(loop => isIsland(loop, grid));
    const untouched = (): ChannelRebuild => ({
        field,
        lakeField: field,
        riverField: () => -1e6,
        weight: () => 0,
        chains: [],
    });
    if (!islands.length) return untouched();

    const chains: RiverChain[] = [];
    const corridors: {
        samples: ShoreSample[];
        widths: number[];
        closed: boolean;
        pad: number;
    }[] = [];

    islands.forEach((loop, islandIndex) => {
        const samples = measureIsland(loop, grid);
        if (samples.length < 8) return;
        const flags = samples.map(channelSample);
        // A ring that is mostly narrow still reads as one channel around the island.
        const narrow = flags.filter(Boolean).length;
        if (narrow >= samples.length * 0.72) flags.fill(true);
        const runs = runsOf(flags).map(run => {
            const span = run.end - run.start;
            // A nearly complete ring is one closed channel, even if a short
            // stretch measured a little wider than the cutoff.
            if (!run.closed && span >= samples.length * 0.72) {
                return { start: 0, end: samples.length, closed: true };
            }
            return run;
        });
        runs.forEach((run, runIndex) => {
            const closed = run.closed;
            const core = closed
                ? sampleRun(samples, 0, samples.length)
                : sampleRun(samples, run.start, run.end);
            if (core.length < 4) return;
            const repaired = repairGuide(core, closed);
            // Open into the lake along the shores. A straight tangent cuts the island.
            const guided = closed
                ? { pts: repaired.pts, widths: repaired.widths, samples: core, pad: 0 }
                : buildOpenChannel(samples, run.start, run.end, repaired.pts, repaired.widths);
            const measured = repaired.widths.slice().sort((a, b) => a - b);
            const median = measured[Math.floor(measured.length / 2)] || RIVER_W;
            const chain = shapeChannelChain(
                guided.pts,
                seed + 1301 * (islandIndex + 1) + 17 * (runIndex + 1),
                closed,
                (arc, total) => closed ? median : widthAlong(guided.widths, arc, total)
            );
            if (chain.pts.length < 4) return;
            chain.channel = true;
            chains.push(chain);
            corridors.push({
                samples: guided.samples,
                widths: guided.widths,
                closed,
                pad: guided.pad,
            });
        });
    });

    if (!chains.length) return untouched();

    const riverAt = makeRiverChainField(chains);
    const weightGrid = new Float32Array(grid.gw * grid.gh);
    const channelSigned = new Float32Array(grid.gw * grid.gh);
    const outGrid = new Float32Array(grid.gw * grid.gh);
    channelSigned.fill(-1e6);

    for (const corridor of corridors) {
        stampCorridor(weightGrid, grid.gw, grid.gh, corridor.samples, corridor.widths, corridor.closed, corridor.pad);
    }

    for (let j = 0; j < grid.gh; j++) {
        for (let i = 0; i < grid.gw; i++) {
            const x = i, y = j;
            const k = j * grid.gw + i;
            const shaped = riverAt(x, y);
            const river = Number.isFinite(shaped) ? shaped : -1e6;
            channelSigned[k] = river;
            // Closed rings can meander outside the stamped strip. Open joins keep
            // their fade, so a river pixel there must not jump to full channel.
            if (river > 0 && weightGrid[k] <= 0.001 && corridors.every(corridor => corridor.closed)) {
                weightGrid[k] = 1;
            }
            const original = grid.data[k];
            const weight = weightGrid[k];
            if (weight <= 0.001) outGrid[k] = original;
            else if (weight >= 0.999) outGrid[k] = river;
            else outGrid[k] = original * (1 - weight) + river * weight;
            // An open join must not bite the lake shore. Keep original water
            // wherever the rebuilt river has not reached and the fade has begun.
            if (original > 0 && river <= 0 && weight < 0.98 && corridors.some(corridor => !corridor.closed)) {
                outGrid[k] = Math.max(outGrid[k], original);
            }
        }
    }
    // Ray stamps can miss a sideways bulge of the old shore. Grow only the
    // marked channel strip, then dry leftover original water inside it.
    const grown = weightGrid.slice();
    const grow = chains.every(chain => chain.closed) ? 6 : 2;
    for (let j = 0; j < grid.gh; j++) {
        for (let i = 0; i < grid.gw; i++) {
            if (weightGrid[j * grid.gw + i] < 0.85) continue;
            for (let dj = -grow; dj <= grow; dj++) {
                for (let di = -grow; di <= grow; di++) {
                    const x = i + di, y = j + dj;
                    if (x < 0 || y < 0 || x >= grid.gw || y >= grid.gh) continue;
                    if (di * di + dj * dj > grow * grow) continue;
                    const k = y * grid.gw + x;
                    if (grown[k] < 0.85) grown[k] = 0.85;
                }
            }
        }
    }
    const openJoin = corridors.some(corridor => !corridor.closed);
    for (let k = 0; k < outGrid.length; k++) {
        if (grown[k] < 0.85 || channelSigned[k] > 0 || grid.data[k] <= 0) continue;
        // The join fade keeps the lake shore. Only the rebuilt core replaces it.
        if (openJoin && weightGrid[k] < 0.999) continue;
        weightGrid[k] = 1;
        outGrid[k] = channelSigned[k];
    }
    // Carry channel weight onto the shore so the bank outline is not dropped
    // where the rebuilt river bulged just past the stamped strip.
    const shoreWeight = weightGrid.slice();
    for (let j = 0; j < grid.gh; j++) {
        for (let i = 0; i < grid.gw; i++) {
            const w0 = weightGrid[j * grid.gw + i];
            if (w0 < 0.2) continue;
            for (let dj = -2; dj <= 2; dj++) {
                for (let di = -2; di <= 2; di++) {
                    const x = i + di, y = j + dj;
                    if (x < 0 || y < 0 || x >= grid.gw || y >= grid.gh) continue;
                    const k = y * grid.gw + x;
                    if (shoreWeight[k] < w0) shoreWeight[k] = w0;
                }
            }
        }
    }
    weightGrid.set(shoreWeight);
    // Where a channel opens into a lake, round the shore so the rebuilt bank
    // eases into the lake bank instead of leaving a beak or a tooth.
    if (chains.some(chain => !chain.closed)) {
        smoothNearOpenEnds(outGrid, chains, grid.gw, grid.gh);
        roundChannelBanks(outGrid, weightGrid, grid.gw, grid.gh);
    }
    dropLandTips(outGrid, grid.gw, grid.gh, weightGrid);
    dropSpecks(outGrid, grid.gw, grid.gh);

    const weightAt = (x: number, y: number) => sample({ data: weightGrid, gw: grid.gw, gh: grid.gh }, x, y);
    const signedAt = (x: number, y: number) => sample({ data: channelSigned, gw: grid.gw, gh: grid.gh }, x, y);
    const outAt = (x: number, y: number) => sample({ data: outGrid, gw: grid.gw, gh: grid.gh }, x, y);

    const riverField: WaterField = (x, y) => {
        const weight = weightAt(x, y);
        const shaped = signedAt(x, y);
        if (weight <= 0.001 && shaped <= 0) return -1e6;
        return shaped;
    };

    const outField: WaterField = (x, y) => outAt(x, y);

    const lakeField: WaterField = (x, y) => {
        const weight = weightAt(x, y);
        const shaped = outAt(x, y);
        const original = field(x, y);
        if (weight >= 0.28) return shaped > 0 ? -2 : shaped;
        if (weight <= 0.001) {
            // The old shore was deleted. Do not keep a lake outline on dried land.
            if (shaped <= 0 && original > 0) return -1;
            return original;
        }
        // The blend contour has to follow the painted shore, or the lake outline hooks.
        return shaped;
    };

    return { field: outField, lakeField, riverField, weight: weightAt, chains };
}
