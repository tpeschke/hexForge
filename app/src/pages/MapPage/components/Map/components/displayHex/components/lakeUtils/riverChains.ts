import { fbm } from "./lakeGeometry";

/** Current river stroke width. The template path is only a guide. */
export const RIVER_W = 6;

export type RiverPt = { x: number; y: number };

export interface RiverSample extends RiverPt {
    width: number;
}

export interface RiverChain {
    pts: RiverSample[];
}

const MERGE = 0.5 * RIVER_W;
const STEP = RIVER_W / 8;
const SIGMA = 1.2 * RIVER_W;
const SIGMA_WIDE = 1.6 * RIVER_W;
const MEANDER = 0.35 * RIVER_W;
const MEANDER_WAVE = 5 * RIVER_W;
const MEANDER_FADE = 2 * RIVER_W;
const WIDTH_WAVE = 7 * RIVER_W;
const JUNCTION_BLEND = 3 * RIVER_W;
const STRAIGHT_LIMIT = 3 * RIVER_W;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const smoothstep = (a: number, b: number, v: number) => {
    const t = clamp((v - a) / (b - a || 1), 0, 1);
    return t * t * (3 - 2 * t);
};

function noise11(x: number, seed: number) {
    // fbm rarely reaches ±1; stretch it so width and meander use the stated range.
    return clamp(fbm(x, 0.37, seed) * 1.7, -1, 1);
}

function pathLength(pts: RiverPt[]) {
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    return len;
}

function resample(pts: RiverPt[], step: number): RiverPt[] {
    if (pts.length < 2) return pts.map(p => ({ x: p.x, y: p.y }));
    const out: RiverPt[] = [{ x: pts[0].x, y: pts[0].y }];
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
    if (Math.hypot(last.x - tail.x, last.y - tail.y) > 1e-4) out.push({ x: last.x, y: last.y });
    else {
        out[out.length - 1] = { x: last.x, y: last.y };
    }
    return out;
}

class UnionFind {
    parent: number[];
    constructor(n: number) {
        this.parent = Array.from({ length: n }, (_, i) => i);
    }
    find(i: number): number {
        while (this.parent[i] !== i) {
            this.parent[i] = this.parent[this.parent[i]];
            i = this.parent[i];
        }
        return i;
    }
    union(a: number, b: number) {
        const ra = this.find(a), rb = this.find(b);
        if (ra !== rb) this.parent[rb] = ra;
    }
}

interface Graph {
    pts: RiverPt[];
    adj: number[][];
}

function buildGraph(lines: RiverPt[][]): Graph {
    const raw: RiverPt[] = [];
    const links: [number, number][] = [];
    for (const line of lines) {
        let prev = -1;
        for (const p of line) {
            const id = raw.length;
            raw.push({ x: p.x, y: p.y });
            if (prev >= 0) links.push([prev, id]);
            prev = id;
        }
    }

    const uf = new UnionFind(raw.length);
    const cell = MERGE;
    const buckets = new Map<string, number[]>();
    const key = (x: number, y: number) => `${Math.floor(x / cell)}:${Math.floor(y / cell)}`;
    for (let i = 0; i < raw.length; i++) {
        const bx = Math.floor(raw[i].x / cell), by = Math.floor(raw[i].y / cell);
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                const list = buckets.get(`${bx + dx}:${by + dy}`);
                if (!list) continue;
                for (const j of list) {
                    if (Math.hypot(raw[i].x - raw[j].x, raw[i].y - raw[j].y) < MERGE) uf.union(i, j);
                }
            }
        }
        const k = key(raw[i].x, raw[i].y);
        const list = buckets.get(k);
        if (list) list.push(i);
        else buckets.set(k, [i]);
    }

    const rootIndex = new Map<number, number>();
    const pts: RiverPt[] = [];
    const sums: { x: number; y: number; n: number }[] = [];
    for (let i = 0; i < raw.length; i++) {
        const r = uf.find(i);
        let id = rootIndex.get(r);
        if (id === undefined) {
            id = pts.length;
            rootIndex.set(r, id);
            pts.push({ x: 0, y: 0 });
            sums.push({ x: 0, y: 0, n: 0 });
        }
        sums[id].x += raw[i].x;
        sums[id].y += raw[i].y;
        sums[id].n++;
    }
    for (let i = 0; i < pts.length; i++) {
        pts[i] = { x: sums[i].x / sums[i].n, y: sums[i].y / sums[i].n };
    }

    const adj: number[][] = pts.map(() => []);
    const seen = new Set<string>();
    const addEdge = (a: number, b: number) => {
        if (a === b) return;
        const k = a < b ? `${a}:${b}` : `${b}:${a}`;
        if (seen.has(k)) return;
        seen.add(k);
        adj[a].push(b);
        adj[b].push(a);
    };
    for (const [a, b] of links) addEdge(rootIndex.get(uf.find(a))!, rootIndex.get(uf.find(b))!);
    return { pts, adj };
}

function extractChains(graph: Graph): RiverPt[][] {
    const { pts, adj } = graph;
    const used = new Set<string>();
    const edgeKey = (a: number, b: number) => (a < b ? `${a}:${b}` : `${b}:${a}`);
    const chains: RiverPt[][] = [];

    const walk = (start: number, next: number) => {
        const ids = [start, next];
        used.add(edgeKey(start, next));
        let prev = start;
        let cur = next;
        while (adj[cur].length === 2) {
            const nxt = adj[cur][0] === prev ? adj[cur][1] : adj[cur][0];
            const k = edgeKey(cur, nxt);
            if (used.has(k)) break;
            used.add(k);
            ids.push(nxt);
            prev = cur;
            cur = nxt;
        }
        if (ids.length >= 2) chains.push(ids.map(i => ({ x: pts[i].x, y: pts[i].y })));
    };

    for (let i = 0; i < pts.length; i++) {
        if (adj[i].length === 2) continue;
        for (const n of adj[i]) {
            if (!used.has(edgeKey(i, n))) walk(i, n);
        }
    }
    for (let i = 0; i < pts.length; i++) {
        for (const n of adj[i]) {
            if (!used.has(edgeKey(i, n))) walk(i, n);
        }
    }
    return chains;
}

function gaussianSmooth(pts: RiverPt[], sigma: number): RiverPt[] {
    if (pts.length < 3) return pts.map(p => ({ x: p.x, y: p.y }));
    const sigmaPts = sigma / STEP;
    const maxRadius = Math.max(1, Math.ceil(sigmaPts * 3));
    const out: RiverPt[] = pts.map(p => ({ x: p.x, y: p.y }));
    for (let i = 1; i < pts.length - 1; i++) {
        const radius = Math.min(maxRadius, i, pts.length - 1 - i);
        let sx = 0, sy = 0, sw = 0;
        for (let k = i - radius; k <= i + radius; k++) {
            const d = (k - i) / sigmaPts;
            const w = Math.exp(-0.5 * d * d);
            sx += pts[k].x * w;
            sy += pts[k].y * w;
            sw += w;
        }
        out[i] = { x: sx / sw, y: sy / sw };
    }
    out[0] = { x: pts[0].x, y: pts[0].y };
    out[out.length - 1] = { x: pts[pts.length - 1].x, y: pts[pts.length - 1].y };
    return out;
}

function heading(a: RiverPt, b: RiverPt) {
    return Math.atan2(b.y - a.y, b.x - a.x);
}

function angleDelta(a: number, b: number) {
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
}

function needsWiderSmooth(pts: RiverPt[]) {
    if (pts.length < 4) return false;
    let run = 0;
    let runHeading = heading(pts[0], pts[1]);
    for (let i = 1; i < pts.length; i++) {
        const h = heading(pts[i - 1], pts[i]);
        const turn = Math.abs(angleDelta(i === 1 ? h : heading(pts[i - 2], pts[i - 1]), h));
        if (turn > (18 * Math.PI) / 180) return true;
        if (Math.abs(angleDelta(runHeading, h)) < (8 * Math.PI) / 180) {
            run += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
            if (run > STRAIGHT_LIMIT) return true;
        } else {
            run = 0;
            runHeading = h;
        }
    }
    return false;
}

function smoothChain(guide: RiverPt[]): RiverPt[] {
    const sampled = resample(guide, STEP);
    let smoothed = resample(gaussianSmooth(sampled, SIGMA), STEP);
    if (needsWiderSmooth(smoothed)) smoothed = resample(gaussianSmooth(sampled, SIGMA_WIDE), STEP);
    return smoothed;
}

function arcLengths(pts: RiverPt[]) {
    const s = [0];
    for (let i = 1; i < pts.length; i++) {
        s.push(s[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    }
    return s;
}

function tangentAt(pts: RiverPt[], i: number): RiverPt {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b.x - a.x, dy = b.y - a.y;
    const m = Math.hypot(dx, dy) || 1;
    return { x: dx / m, y: dy / m };
}

function meanderChain(pts: RiverPt[], seed: number): RiverPt[] {
    const s = arcLengths(pts);
    const total = s[s.length - 1] || 1;
    return pts.map((p, i) => {
        if (i === 0 || i === pts.length - 1) return { x: p.x, y: p.y };
        const fade = smoothstep(0, MEANDER_FADE, Math.min(s[i], total - s[i]));
        const shift = noise11(s[i] / MEANDER_WAVE, seed) * MEANDER * fade;
        const t = tangentAt(pts, i);
        return { x: p.x - t.y * shift, y: p.y + t.x * shift };
    });
}

function baseWidth(s: number, seed: number) {
    return RIVER_W * (1 + 0.25 * noise11(s / WIDTH_WAVE, seed));
}

function keyOf(p: RiverPt) {
    return `${p.x.toFixed(2)}:${p.y.toFixed(2)}`;
}

/**
 * Turn template river polylines into smoothed, meandering chains.
 * Endpoints stay put so chains remain joined at junctions and sources.
 */
export function buildRiverChains(lines: RiverPt[][], seed: number): RiverChain[] {
    const guides = extractChains(buildGraph(lines));
    const shaped = guides.map((guide, index) => {
        const smoothed = smoothChain(guide);
        const wandered = meanderChain(smoothed, seed + 101 * (index + 1));
        return resample(wandered, STEP);
    });

    const endCount = new Map<string, number>();
    for (const pts of shaped) {
        if (pts.length < 2) continue;
        for (const p of [pts[0], pts[pts.length - 1]]) {
            const k = keyOf(p);
            endCount.set(k, (endCount.get(k) ?? 0) + 1);
        }
    }

    const widthSeed = seed + 17;
    const chains: RiverChain[] = shaped.map((pts, index) => {
        const s = arcLengths(pts);
        const samples = pts.map((p, i) => ({
            x: p.x,
            y: p.y,
            width: baseWidth(s[i] + index * 13.7, widthSeed),
        }));
        return { pts: samples };
    });

    const junctionWidth = new Map<string, { sum: number; n: number }>();
    for (const chain of chains) {
        if (chain.pts.length < 2) continue;
        for (const p of [chain.pts[0], chain.pts[chain.pts.length - 1]]) {
            const k = keyOf(p);
            if ((endCount.get(k) ?? 0) < 2) continue;
            const slot = junctionWidth.get(k) ?? { sum: 0, n: 0 };
            slot.sum += p.width;
            slot.n++;
            junctionWidth.set(k, slot);
        }
    }

    for (const chain of chains) {
        const pts = chain.pts;
        if (pts.length < 2) continue;
        const s = arcLengths(pts);
        const total = s[s.length - 1];
        const startJ = junctionWidth.get(keyOf(pts[0]));
        const endJ = junctionWidth.get(keyOf(pts[pts.length - 1]));
        const startW = startJ ? startJ.sum / startJ.n : 0;
        const endW = endJ ? endJ.sum / endJ.n : 0;
        for (let i = 0; i < pts.length; i++) {
            let width = pts[i].width;
            if (startJ) {
                const t = smoothstep(0, JUNCTION_BLEND, s[i]);
                width = startW + (width - startW) * t;
            }
            if (endJ) {
                const t = smoothstep(0, JUNCTION_BLEND, total - s[i]);
                width = endW + (width - endW) * t;
            }
            pts[i].width = width;
        }
    }

    return chains.filter(c => c.pts.length >= 2 && pathLength(c.pts) > 0.4);
}

function distToSeg(px: number, py: number, a: RiverPt, b: RiverPt) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 < 1e-8 ? 0 : clamp(((px - a.x) * dx + (py - a.y) * dy) / len2, 0, 1);
    return {
        d: Math.hypot(px - (a.x + dx * t), py - (a.y + dy * t)),
        t,
    };
}

type Seg = { a: RiverSample; b: RiverSample };

/** Signed distance: positive inside the variable-width river. */
export function makeRiverChainField(chains: RiverChain[]) {
    const cell = RIVER_W * 2;
    const buckets = new Map<string, Seg[]>();
    const reach = RIVER_W * 0.8;
    for (const chain of chains) {
        const pts = chain.pts;
        for (let i = 1; i < pts.length; i++) {
            const a = pts[i - 1], b = pts[i];
            const minX = Math.min(a.x, b.x) - reach, maxX = Math.max(a.x, b.x) + reach;
            const minY = Math.min(a.y, b.y) - reach, maxY = Math.max(a.y, b.y) + reach;
            for (let gy = Math.floor(minY / cell); gy <= Math.floor(maxY / cell); gy++) {
                for (let gx = Math.floor(minX / cell); gx <= Math.floor(maxX / cell); gx++) {
                    const k = `${gx}:${gy}`;
                    const list = buckets.get(k);
                    const seg = { a, b };
                    if (list) list.push(seg);
                    else buckets.set(k, [seg]);
                }
            }
        }
    }
    return (x: number, y: number) => {
        const list = buckets.get(`${Math.floor(x / cell)}:${Math.floor(y / cell)}`);
        if (!list) return -Infinity;
        let best = -Infinity;
        for (const seg of list) {
            const hit = distToSeg(x, y, seg.a, seg.b);
            const width = seg.a.width + (seg.b.width - seg.a.width) * hit.t;
            best = Math.max(best, width / 2 - hit.d);
        }
        return best;
    };
}

export function riverChainBounds(chains: RiverChain[]) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const chain of chains) {
        for (const p of chain.pts) {
            const pad = p.width / 2 + 2;
            minX = Math.min(minX, p.x - pad);
            minY = Math.min(minY, p.y - pad);
            maxX = Math.max(maxX, p.x + pad);
            maxY = Math.max(maxY, p.y + pad);
        }
    }
    if (!Number.isFinite(minX)) return null;
    return { minX, minY, maxX, maxY };
}
