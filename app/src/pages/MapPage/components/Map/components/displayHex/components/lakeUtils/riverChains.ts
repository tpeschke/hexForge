import { fbm } from "./lakeGeometry";

/** Current river stroke width. The template path is only a guide. */
export const RIVER_W = 6;

export type RiverPt = { x: number; y: number };

export interface RiverSample extends RiverPt {
    width: number;
    /** Distance from the centerline to the left bank, along the chain direction. */
    left: number;
    /** Distance from the centerline to the right bank, along the chain direction. */
    right: number;
    /** Outline expansion past the bank. Falls to 0 through a fading end. */
    outline: number;
    /** 1 away from a fading dead end, 0 at the tip. */
    fade: number;
    /** Trumpet bank points at a lake mouth. */
    bankL?: RiverPt;
    bankR?: RiverPt;
}

export type MouthFlow = "in" | "out" | "unknown";

export interface RiverMouth {
    atStart: boolean;
    flow: MouthFlow;
    /** Local river width at the shore, before the flare. */
    width: number;
    /** Full width where the banks meet the shore. */
    flared: number;
    x: number;
    y: number;
    /** Unit direction into the lake. */
    dx: number;
    dy: number;
    /** Shoreline samples from the left bank landing to the right bank landing. */
    shore?: RiverPt[];
}

export interface RiverFinger {
    pts: { x: number; y: number; half: number }[];
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
}

export interface RiverDelta {
    atStart: boolean;
    /** Sample index at the upstream start of the end section. */
    sectionIndex: number;
    tipIndex: number;
    /** River width just before the end section. */
    W: number;
    /** End-section length, measured back from the tip. */
    L: number;
    x: number;
    y: number;
    /** Unit flow direction at the end, pointing outward. */
    dx: number;
    dy: number;
    fingers: RiverFinger[];
}

export interface RiverChain {
    pts: RiverSample[];
    mouths?: RiverMouth[];
    /** Dead end that should fan out and fade. */
    deltaStart?: boolean;
    deltaEnd?: boolean;
    deltas?: RiverDelta[];
    /** Closed ring. The last sample repeats the first so existing strokes join. */
    closed?: boolean;
    /** Island channel rebuilt as a river. Open ends join a lake and have no end cap. */
    channel?: boolean;
}

export interface RiverEndContext {
    reachesLake: (x: number, y: number) => boolean;
    reachesMapEdge: (x: number, y: number) => boolean;
    reachesMountains: (x: number, y: number) => boolean;
    /** Dead end sits on forest, hills, or mountains. */
    tapersAt: (x: number, y: number) => boolean;
    /** Dead end sits on an open water tile. Leave that end unchanged. */
    onWaterTile: (x: number, y: number) => boolean;
}

const MERGE = 0.5 * RIVER_W;
const STEP = RIVER_W / 8;
const SIGMA = 1.2 * RIVER_W;
const SIGMA_WIDE = 1.6 * RIVER_W;
const MEANDER = 0.35 * RIVER_W;
const MEANDER_WAVE = 5 * RIVER_W;
const MEANDER_FADE = 2 * RIVER_W;
const JUNCTION_BLEND = 3 * RIVER_W;
const STRAIGHT_LIMIT = 3 * RIVER_W;
const DELTA_SPAN = 6;
const DELTA_WIDE = 2.5;
const FINGER_MIN = 1;
const FINGER_MAX = 3;
const FINGER_SPREAD = (60 * Math.PI) / 180;
const BANK_NOISE = 0.08 * RIVER_W;
const CUT = 4 * RIVER_W;
const MERGE_MIN = 3 * RIVER_W;
const MERGE_MAX = 6 * RIVER_W;
const JUNCTION_GAP = 3 * RIVER_W;
const OUTLINE = 0.12 * (31 / 6);
const HAIRLINE = 0.035 * (31 / 6);

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const smoothstep = (a: number, b: number, v: number) => {
    const t = clamp((v - a) / (b - a || 1), 0, 1);
    return t * t * (3 - 2 * t);
};

function noise11(x: number, seed: number) {
    // fbm rarely reaches ±1; stretch it so the stated range is actually used.
    return clamp(fbm(x, 0.37, seed) * 1.7, -1, 1);
}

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
    else out[out.length - 1] = { x: last.x, y: last.y };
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

function closestOnSegment(p: RiverPt, a: RiverPt, b: RiverPt) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 < 1e-8 ? 0 : clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / len2, 0, 1);
    return { x: a.x + dx * t, y: a.y + dy * t, t, d: Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t)) };
}

function buildGraph(lines: RiverPt[][]): Graph {
    // Join rivers at endpoints only. Merging any nearby interior points
    // fuses branches that are merely converging on the same junction.
    const polys = lines.filter(line => line.length >= 2).map(line => line.map(p => ({ x: p.x, y: p.y })));
    for (let i = 0; i < polys.length; i++) {
        for (const end of [polys[i][0], polys[i][polys[i].length - 1]]) {
            for (let j = 0; j < polys.length; j++) {
                if (i === j) continue;
                let best = { d: MERGE, index: -1, p: { x: 0, y: 0 } };
                for (let s = 1; s < polys[j].length; s++) {
                    const hit = closestOnSegment(end, polys[j][s - 1], polys[j][s]);
                    if (hit.d < best.d) best = { d: hit.d, index: s, p: { x: hit.x, y: hit.y } };
                }
                if (best.index < 0) continue;
                const nearVertex = polys[j].some(p => Math.hypot(p.x - best.p.x, p.y - best.p.y) < 0.2);
                if (!nearVertex) polys[j].splice(best.index, 0, best.p);
            }
        }
    }

    const raw: RiverPt[] = [];
    const endpoint: boolean[] = [];
    const links: [number, number][] = [];
    for (const line of polys) {
        let prev = -1;
        for (let n = 0; n < line.length; n++) {
            const id = raw.length;
            raw.push({ x: line[n].x, y: line[n].y });
            endpoint.push(n === 0 || n === line.length - 1);
            if (prev >= 0) links.push([prev, id]);
            prev = id;
        }
    }

    const uf = new UnionFind(raw.length);
    const cell = MERGE;
    const buckets = new Map<string, number[]>();
    for (let i = 0; i < raw.length; i++) {
        const bx = Math.floor(raw[i].x / cell), by = Math.floor(raw[i].y / cell);
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                const list = buckets.get(`${bx + dx}:${by + dy}`);
                if (!list) continue;
                for (const j of list) {
                    if (!endpoint[i] && !endpoint[j]) continue;
                    if (Math.hypot(raw[i].x - raw[j].x, raw[i].y - raw[j].y) < MERGE) uf.union(i, j);
                }
            }
        }
        const k = `${bx}:${by}`;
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

function gaussianSmooth(pts: RiverPt[], sigma: number, closed = false): RiverPt[] {
    if (pts.length < 3) return pts.map(p => ({ x: p.x, y: p.y }));
    const sigmaPts = sigma / STEP;
    const maxRadius = Math.max(1, Math.ceil(sigmaPts * 3));
    const out: RiverPt[] = pts.map(p => ({ x: p.x, y: p.y }));
    const n = pts.length;
    const start = closed ? 0 : 1;
    const end = closed ? n : n - 1;
    for (let i = start; i < end; i++) {
        const radius = closed ? maxRadius : Math.min(maxRadius, i, n - 1 - i);
        let sx = 0, sy = 0, sw = 0;
        for (let k = i - radius; k <= i + radius; k++) {
            const idx = closed ? ((k % n) + n) % n : k;
            const d = (k - i) / sigmaPts;
            const w = Math.exp(-0.5 * d * d);
            sx += pts[idx].x * w;
            sy += pts[idx].y * w;
            sw += w;
        }
        out[i] = { x: sx / sw, y: sy / sw };
    }
    if (!closed) {
        out[0] = { x: pts[0].x, y: pts[0].y };
        out[out.length - 1] = { x: pts[pts.length - 1].x, y: pts[pts.length - 1].y };
    }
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

function tangentAlong(pts: RiverPt[], i: number, closed: boolean): RiverPt {
    if (!closed || pts.length < 3) return tangentAt(pts, i);
    const last = pts.length - 1;
    const wrapped = i <= 0 || i >= last ? 0 : i;
    return tangentClosed(pts.slice(0, last), wrapped);
}

function meanderChain(pts: RiverPt[], seed: number, closed = false): RiverPt[] {
    const s = arcLengths(pts);
    const total = s[s.length - 1] || 1;
    return pts.map((p, i) => {
        if (!closed && (i === 0 || i === pts.length - 1)) return { x: p.x, y: p.y };
        const fade = closed ? 1 : smoothstep(0, MEANDER_FADE, Math.min(s[i], total - s[i]));
        // Closed rings sample noise on the circle so the seam matches.
        const sample = closed
            ? Math.cos((s[i] / total) * Math.PI * 2) * (total / MEANDER_WAVE)
            : s[i] / MEANDER_WAVE;
        const sampleY = closed ? Math.sin((s[i] / total) * Math.PI * 2) * (total / MEANDER_WAVE) : 0.37;
        const shift = clamp(fbm(sample, sampleY, seed) * 1.7, -1, 1) * MEANDER * fade;
        const t = closed ? tangentClosed(pts, i) : tangentAt(pts, i);
        return { x: p.x - t.y * shift, y: p.y + t.x * shift };
    });
}

function tangentClosed(pts: RiverPt[], i: number): RiverPt {
    const n = pts.length;
    const a = pts[(i - 1 + n) % n];
    const b = pts[(i + 1) % n];
    const dx = b.x - a.x, dy = b.y - a.y;
    const m = Math.hypot(dx, dy) || 1;
    return { x: dx / m, y: dy / m };
}

function norm(v: RiverPt): RiverPt {
    const m = Math.hypot(v.x, v.y) || 1;
    return { x: v.x / m, y: v.y / m };
}

function pointAlong(pts: RiverPt[], dist: number, fromStart: boolean): { p: RiverPt; i: number; t: number } {
    const s = arcLengths(pts);
    const total = s[s.length - 1];
    const target = fromStart ? clamp(dist, 0, total) : clamp(total - dist, 0, total);
    for (let i = 1; i < pts.length; i++) {
        if (s[i] >= target) {
            const span = s[i] - s[i - 1] || 1;
            const t = (target - s[i - 1]) / span;
            return {
                p: {
                    x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t,
                    y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t,
                },
                i,
                t,
            };
        }
    }
    const last = pts[pts.length - 1];
    return { p: { x: last.x, y: last.y }, i: pts.length - 1, t: 1 };
}

function sliceFrom(pts: RiverPt[], dist: number, fromStart: boolean): RiverPt[] {
    const hit = pointAlong(pts, dist, fromStart);
    if (fromStart) {
        const rest = pts.slice(hit.i).map(p => ({ x: p.x, y: p.y }));
        if (Math.hypot(rest[0].x - hit.p.x, rest[0].y - hit.p.y) > 1e-4) rest.unshift(hit.p);
        else rest[0] = hit.p;
        return rest;
    }
    const head = pts.slice(0, hit.i).map(p => ({ x: p.x, y: p.y }));
    if (!head.length || Math.hypot(head[head.length - 1].x - hit.p.x, head[head.length - 1].y - hit.p.y) > 1e-4) {
        head.push(hit.p);
    } else head[head.length - 1] = hit.p;
    return head;
}

function bezier(a: RiverPt, b: RiverPt, c: RiverPt, d: RiverPt, t: number): RiverPt {
    const u = 1 - t;
    return {
        x: u * u * u * a.x + 3 * u * u * t * b.x + 3 * u * t * t * c.x + t * t * t * d.x,
        y: u * u * u * a.y + 3 * u * u * t * b.y + 3 * u * t * t * c.y + t * t * t * d.y,
    };
}

function curvePoints(from: RiverPt, fromDir: RiverPt, to: RiverPt, toDir: RiverPt): RiverPt[] {
    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    const pull = Math.max(STEP * 2, dist * 0.45);
    const c1 = { x: from.x + fromDir.x * pull, y: from.y + fromDir.y * pull };
    const c2 = { x: to.x - toDir.x * pull, y: to.y - toDir.y * pull };
    const raw: RiverPt[] = [];
    const steps = Math.max(6, Math.ceil(dist / STEP));
    for (let i = 0; i <= steps; i++) raw.push(bezier(from, c1, c2, to, i / steps));
    return resample(raw, STEP);
}

interface Branch {
    chain: number;
    atStart: boolean;
    angle: number;
}

function chainEnds(chains: RiverPt[][]) {
    const ends: { chain: number; atStart: boolean; p: RiverPt }[] = [];
    chains.forEach((pts, chain) => {
        if (pts.length < 2) return;
        ends.push({ chain, atStart: true, p: pts[0] });
        ends.push({ chain, atStart: false, p: pts[pts.length - 1] });
    });
    return ends;
}

function clusterEnds(chains: RiverPt[][]) {
    const ends = chainEnds(chains);
    const parent = ends.map((_, i) => i);
    const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    for (let i = 0; i < ends.length; i++) {
        for (let j = i + 1; j < ends.length; j++) {
            if (Math.hypot(ends[i].p.x - ends[j].p.x, ends[i].p.y - ends[j].p.y) < 0.6) {
                parent[find(j)] = find(i);
            }
        }
    }
    const groups = new Map<number, number[]>();
    for (let i = 0; i < ends.length; i++) {
        const r = find(i);
        const list = groups.get(r);
        if (list) list.push(i);
        else groups.set(r, [i]);
    }
    return [...groups.values()].map(ids => {
        const members = ids.map(i => ends[i]);
        const x = members.reduce((s, m) => s + m.p.x, 0) / members.length;
        const y = members.reduce((s, m) => s + m.p.y, 0) / members.length;
        return { x, y, members };
    });
}

function branchAngle(pts: RiverPt[], atStart: boolean) {
    const t = atStart ? tangentAt(pts, 0) : tangentAt(pts, pts.length - 1);
    const dir = atStart ? t : { x: -t.x, y: -t.y };
    return Math.atan2(dir.y, dir.x);
}

function distToPolyline(p: RiverPt, pts: RiverPt[]) {
    let best = Infinity;
    for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i];
        const dx = b.x - a.x, dy = b.y - a.y;
        const len2 = dx * dx + dy * dy;
        const t = len2 < 1e-8 ? 0 : clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / len2, 0, 1);
        best = Math.min(best, Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t)));
    }
    return best;
}

function segmentsCross(a: RiverPt, b: RiverPt, c: RiverPt, d: RiverPt) {
    const orient = (p: RiverPt, q: RiverPt, r: RiverPt) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
    const o1 = orient(a, b, c), o2 = orient(a, b, d), o3 = orient(c, d, a), o4 = orient(c, d, b);
    return o1 * o2 < 0 && o3 * o4 < 0;
}

function curveClear(curve: RiverPt[], chains: RiverPt[][], merge: RiverPt) {
    const start = curve[0];
    for (let i = 0; i < curve.length; i++) {
        const p = curve[i];
        const nearJoin = Math.hypot(p.x - merge.x, p.y - merge.y) < RIVER_W * 1.15
            || Math.hypot(p.x - start.x, p.y - start.y) < RIVER_W * 1.15;
        for (const pts of chains) {
            if (!nearJoin && distToPolyline(p, pts) < RIVER_W * 0.42) return false;
            if (i === 0) continue;
            for (let s = 1; s < pts.length; s++) {
                if (!segmentsCross(curve[i - 1], p, pts[s - 1], pts[s])) continue;
                const hitNearJoin = Math.hypot(p.x - merge.x, p.y - merge.y) < RIVER_W * 1.4
                    || Math.hypot(curve[i - 1].x - start.x, curve[i - 1].y - start.y) < RIVER_W * 1.4;
                if (!hitNearJoin) return false;
            }
        }
    }
    return true;
}

function arrivalDir(neighbor: RiverPt[], mergeFromStart: boolean, mergeDist: number, from: RiverPt): RiverPt {
    const hit = pointAlong(neighbor, mergeDist, mergeFromStart);
    const along = tangentAt(neighbor, Math.min(neighbor.length - 1, hit.i));
    const forward = mergeFromStart ? along : { x: -along.x, y: -along.y };
    const chord = norm({ x: hit.p.x - from.x, y: hit.p.y - from.y });
    // Meet the neighbor on a slant, closer to its flow than to a right angle.
    const slant = norm({
        x: forward.x * 0.82 + chord.x * 0.55,
        y: forward.y * 0.82 + chord.y * 0.55,
    });
    return slant;
}

/**
 * Split any point where four or more branches meet.
 * Extra branches are cut back and merged into a neighboring branch on a slant.
 */
function staggerJunctions(input: RiverPt[][], seed: number): RiverPt[][] {
    let chains = input.map(pts => pts.map(p => ({ x: p.x, y: p.y })));
    const rand = mulberry32(seed + 404);
    for (let guard = 0; guard < 24; guard++) {
        const junctions = clusterEnds(chains).filter(j => j.members.length >= 4);
        if (!junctions.length) break;
        const junction = junctions[0];
        const branches: Branch[] = junction.members.map(m => ({
            chain: m.chain,
            atStart: m.atStart,
            angle: branchAngle(chains[m.chain], m.atStart),
        })).sort((a, b) => a.angle - b.angle);

        let moved = false;
        while (branches.length > 3) {
            const ranked = branches.map((branch, i) => {
                const prev = branches[(i + branches.length - 1) % branches.length];
                const next = branches[(i + 1) % branches.length];
                const gap = Math.min(
                    Math.abs(angleDelta(prev.angle, branch.angle)),
                    Math.abs(angleDelta(branch.angle, next.angle))
                );
                return { i, gap };
            }).sort((a, b) => a.gap - b.gap);

            let attached = false;
            for (const candidate of ranked) {
                const pick = candidate.i;
                const extra = branches[pick];
                const left = branches[(pick + branches.length - 1) % branches.length];
                const right = branches[(pick + 1) % branches.length];
                const order = rand() < 0.5 ? [left, right] : [right, left];
                const hostLen = pathLength(chains[extra.chain]);
                const scale = hostLen < CUT + RIVER_W ? Math.max(0.35, (hostLen - RIVER_W * 0.6) / CUT) : 1;
                const cut = Math.min(CUT * scale, Math.max(STEP * 2, hostLen * 0.45));
                if (cut < STEP * 2 || hostLen < cut + STEP) continue;

                for (const neighbor of order) {
                    if (neighbor.chain === extra.chain) continue;
                    const neighborLen = pathLength(chains[neighbor.chain]);
                    const room = neighborLen - STEP * 2;
                    if (room < STEP * 3) continue;
                    const mergeScale = neighborLen < MERGE_MAX + JUNCTION_GAP
                        ? Math.max(0.35, neighborLen / (MERGE_MAX + JUNCTION_GAP))
                        : 1;
                    const gapNeed = Math.min(JUNCTION_GAP, Math.max(STEP * 3, neighborLen * 0.34));

                    for (let attempt = 0; attempt < 5 && !attached; attempt++) {
                        let mergeDist = (MERGE_MIN + rand() * (MERGE_MAX - MERGE_MIN)) * Math.min(scale, mergeScale);
                        mergeDist = Math.min(mergeDist, room * 0.62);
                        if (mergeDist < STEP * 2) continue;
                        const mergeHit = pointAlong(chains[neighbor.chain], mergeDist, neighbor.atStart);
                        const tooClose = clusterEnds(chains).some(j =>
                            Math.hypot(j.x - mergeHit.p.x, j.y - mergeHit.p.y) < gapNeed - 0.4
                            && Math.hypot(j.x - junction.x, j.y - junction.y) > 0.8
                        );
                        if (tooClose) continue;

                        const kept = sliceFrom(chains[extra.chain], cut, extra.atStart);
                        if (kept.length < 2) continue;
                        const from = extra.atStart ? kept[0] : kept[kept.length - 1];
                        const fromTan = extra.atStart ? tangentAt(kept, 0) : tangentAt(kept, kept.length - 1);
                        const incoming = extra.atStart ? { x: -fromTan.x, y: -fromTan.y } : fromTan;
                        const toward = norm({ x: mergeHit.p.x - from.x, y: mergeHit.p.y - from.y });
                        // Leave toward the neighbor, so the tributary does not dive back through the old junction.
                        const fromDir = norm({
                            x: incoming.x * 0.25 + toward.x,
                            y: incoming.y * 0.25 + toward.y,
                        });
                        const toDir = arrivalDir(chains[neighbor.chain], neighbor.atStart, mergeDist, from);
                        const curve = curvePoints(from, fromDir, mergeHit.p, toDir);
                        if (!curveClear(curve, chains, mergeHit.p)) continue;

                        const rebuilt = extra.atStart
                            ? [...curve.slice().reverse(), ...kept.slice(1)]
                            : [...kept.slice(0, -1), ...curve];
                        chains[extra.chain] = resample(rebuilt, STEP);

                        const neighborPts = chains[neighbor.chain];
                        const split = pointAlong(neighborPts, mergeDist, neighbor.atStart);
                        const before = neighborPts.slice(0, split.i).map(p => ({ x: p.x, y: p.y }));
                        const after = neighborPts.slice(split.i).map(p => ({ x: p.x, y: p.y }));
                        if (!before.length || Math.hypot(before[before.length - 1].x - split.p.x, before[before.length - 1].y - split.p.y) > 1e-3) {
                            before.push(split.p);
                        } else before[before.length - 1] = { x: split.p.x, y: split.p.y };
                        if (!after.length || Math.hypot(after[0].x - split.p.x, after[0].y - split.p.y) > 1e-3) {
                            after.unshift({ x: split.p.x, y: split.p.y });
                        } else after[0] = { x: split.p.x, y: split.p.y };
                        // Keep the half that still meets the original junction on this chain.
                        if (neighbor.atStart) {
                            chains[neighbor.chain] = resample(before, STEP);
                            if (after.length >= 2) chains.push(resample(after, STEP));
                        } else {
                            chains[neighbor.chain] = resample(after, STEP);
                            if (before.length >= 2) chains.push(resample(before, STEP));
                        }

                        const movedPts = chains[extra.chain];
                        if (extra.atStart) movedPts[0] = { x: split.p.x, y: split.p.y };
                        else movedPts[movedPts.length - 1] = { x: split.p.x, y: split.p.y };

                        branches.splice(pick, 1);
                        attached = true;
                        moved = true;
                    }
                    if (attached) break;
                }
                if (attached) break;
            }
            if (!attached) break;
        }
        if (!moved) break;
    }
    return chains.filter(pts => pts.length >= 2 && pathLength(pts) > 0.4);
}

function keyOf(p: RiverPt) {
    return `${p.x.toFixed(2)}:${p.y.toFixed(2)}`;
}

function bendSharpness(pts: RiverPt[], i: number) {
    const span = Math.max(1, Math.round(RIVER_W / STEP));
    const a = pts[Math.max(0, i - span)];
    const b = pts[i];
    const c = pts[Math.min(pts.length - 1, i + span)];
    const turn = Math.abs(angleDelta(heading(a, b), heading(b, c)));
    return smoothstep((22 * Math.PI) / 180, (70 * Math.PI) / 180, turn);
}

function baseWidth(s: number, seed: number, bend: number) {
    const slow = noise11(s / (8 * RIVER_W), seed);
    const fast = noise11(s / (2.5 * RIVER_W), seed + 53);
    let width = RIVER_W * (1 + 0.4 * slow + 0.2 * fast);
    width *= 1 + 0.15 * bend;
    return clamp(width, 0.55 * RIVER_W, 1.7 * RIVER_W);
}

function isDeltaEnd(
    p: RiverPt,
    endCount: Map<string, number>,
    ends: RiverEndContext | undefined
) {
    if ((endCount.get(keyOf(p)) ?? 0) >= 2) return false;
    if (!ends) return true;
    if (ends.reachesLake(p.x, p.y)) return false;
    if (ends.reachesMapEdge(p.x, p.y)) return false;
    if (ends.onWaterTile(p.x, p.y)) return false;
    if (ends.reachesMountains(p.x, p.y)) return false;
    return true;
}

/**
 * Turn template river polylines into smoothed, meandering chains.
 * Junctions stay connected and crowded meetings are staggered.
 * Open dead ends are marked so they can fan out and fade.
 */
export function buildRiverChains(lines: RiverPt[][], seed: number, ends?: RiverEndContext): RiverChain[] {
    const guides = extractChains(buildGraph(lines));
    const shaped = guides.map((guide, index) => {
        const smoothed = smoothChain(guide);
        const wandered = meanderChain(smoothed, seed + 101 * (index + 1));
        return resample(wandered, STEP);
    });
    const staggered = staggerJunctions(shaped, seed);

    const endCount = new Map<string, number>();
    for (const pts of staggered) {
        if (pts.length < 2) continue;
        for (const p of [pts[0], pts[pts.length - 1]]) {
            const k = keyOf(p);
            endCount.set(k, (endCount.get(k) ?? 0) + 1);
        }
    }
    const widthSeed = seed + 17;
    const chains: RiverChain[] = staggered.map((pts, index) => {
        const s = arcLengths(pts);
        const samples = pts.map((p, i) => ({
            x: p.x,
            y: p.y,
            width: baseWidth(s[i] + index * 13.7, widthSeed, bendSharpness(pts, i)),
            left: 0,
            right: 0,
            outline: OUTLINE,
            fade: 1,
        }));
        return {
            pts: samples,
            deltaStart: pts.length >= 2 && isDeltaEnd(pts[0], endCount, ends),
            deltaEnd: pts.length >= 2 && isDeltaEnd(pts[pts.length - 1], endCount, ends),
        };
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

    for (let c = 0; c < chains.length; c++) {
        const pts = chains[c].pts;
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
            const junctionFade = Math.min(
                startJ ? smoothstep(0, JUNCTION_BLEND, s[i]) : 1,
                endJ ? smoothstep(0, JUNCTION_BLEND, total - s[i]) : 1
            );
            const half = width / 2;
            pts[i].width = width;
            pts[i].left = Math.max(0, half + noise11(s[i] / (3.2 * RIVER_W), widthSeed + 200 + c) * BANK_NOISE * junctionFade);
            pts[i].right = Math.max(0, half + noise11(s[i] / (3.2 * RIVER_W), widthSeed + 700 + c) * BANK_NOISE * junctionFade);
            const outlineScale = width <= 1e-3 ? 0 : Math.max(HAIRLINE / OUTLINE, clamp(width / RIVER_W, 0, 1.7));
            pts[i].outline = width <= 1e-3 ? 0 : Math.max(HAIRLINE, OUTLINE * outlineScale);
            pts[i].fade = 1;
        }
    }

    return chains.filter(c => c.pts.length >= 2 && pathLength(c.pts) > 0.4);
}

function resampleClosed(pts: RiverPt[], step: number): RiverPt[] {
    if (pts.length < 3) return pts.map(p => ({ x: p.x, y: p.y }));
    const loop = pts.concat([{ x: pts[0].x, y: pts[0].y }]);
    const sampled = resample(loop, step);
    if (sampled.length > 1) {
        const last = sampled[sampled.length - 1];
        if (Math.hypot(last.x - sampled[0].x, last.y - sampled[0].y) < step * 0.45) sampled.pop();
    }
    return sampled.length >= 3 ? sampled : pts.map(p => ({ x: p.x, y: p.y }));
}

/**
 * Smooth, meander, and vary a channel guide with the same river shaping.
 * A closed guide is a ring: wraparound smooth, no pinned ends.
 * `widthAt` is the local shore-to-shore width before river variation.
 */
export function shapeChannelChain(
    guide: RiverPt[],
    seed: number,
    closed: boolean,
    widthAt: (arc: number, total: number) => number
): RiverChain {
    const sampled = closed ? resampleClosed(guide, STEP) : resample(guide, STEP);
    let smoothed = closed
        ? resampleClosed(gaussianSmooth(sampled, SIGMA, true), STEP)
        : resample(gaussianSmooth(sampled, SIGMA), STEP);
    if (!closed && needsWiderSmooth(smoothed)) {
        smoothed = resample(gaussianSmooth(sampled, SIGMA_WIDE), STEP);
    } else if (closed && needsWiderSmooth(smoothed.concat([smoothed[0]]))) {
        smoothed = resampleClosed(gaussianSmooth(sampled, SIGMA_WIDE, true), STEP);
    }
    const wandered = meanderChain(smoothed, seed + 101, closed);
    const shaped = closed ? resampleClosed(wandered, STEP) : resample(wandered, STEP);
    const pts = closed ? shaped.concat([{ x: shaped[0].x, y: shaped[0].y }]) : shaped;
    const s = arcLengths(pts);
    const total = s[s.length - 1] || 1;
    const widthSeed = seed + 17;
    const local = pts.map((_, i) => Math.max(0.7 * RIVER_W, widthAt(s[i], total)));
    const even = smoothWidths(local, closed);
    const samples: RiverSample[] = pts.map((p, i) => {
        const bend = closed
            ? bendSharpness(pts, Math.min(i, pts.length - 2))
            : bendSharpness(pts, i);
        const base = even[i];
        const wave = closed ? (s[i] / total) * Math.PI * 2 : 0;
        const slow = closed
            ? clamp(fbm(Math.cos(wave) * (total / (8 * RIVER_W)), Math.sin(wave) * (total / (8 * RIVER_W)), widthSeed) * 1.7, -1, 1)
            : noise11(s[i] / (8 * RIVER_W), widthSeed);
        const fast = closed
            ? clamp(fbm(Math.cos(wave) * (total / (2.5 * RIVER_W)), Math.sin(wave) * (total / (2.5 * RIVER_W)), widthSeed + 53) * 1.7, -1, 1)
            : noise11(s[i] / (2.5 * RIVER_W), widthSeed + 53);
        let width = base * (1 + 0.16 * slow + 0.08 * fast);
        width *= 1 + 0.08 * bend;
        // Stay inside the measured gap so one wide stretch cannot swallow the island.
        width = clamp(width, Math.max(0.55 * RIVER_W, base * 0.78), Math.min(local[i] * 0.96, base * 1.16));
        const half = width / 2;
        const bankSlow = closed
            ? clamp(fbm(Math.cos(wave) * (total / (3.2 * RIVER_W)), Math.sin(wave) * (total / (3.2 * RIVER_W)), widthSeed + 200) * 1.7, -1, 1)
            : noise11(s[i] / (3.2 * RIVER_W), widthSeed + 200);
        const bankFast = closed
            ? clamp(fbm(Math.cos(wave) * (total / (3.2 * RIVER_W)), Math.sin(wave) * (total / (3.2 * RIVER_W)), widthSeed + 700) * 1.7, -1, 1)
            : noise11(s[i] / (3.2 * RIVER_W), widthSeed + 700);
        return {
            x: p.x,
            y: p.y,
            width,
            left: Math.max(0.4, half + bankSlow * BANK_NOISE),
            right: Math.max(0.4, half + bankFast * BANK_NOISE),
            outline: Math.max(HAIRLINE, OUTLINE * Math.max(HAIRLINE / OUTLINE, clamp(width / RIVER_W, 0, 1.7))),
            fade: 1,
        };
    });
    if (closed && samples.length > 1) {
        const first = samples[0];
        samples[samples.length - 1] = { ...first, x: first.x, y: first.y };
    }
    // A tight bend folds the inner bank when the turn radius is smaller than
    // the half-width. Ease only those bends so the banks stay simple curves.
    return relaxChannelChain({ pts: samples, closed, deltaStart: false, deltaEnd: false });
}

function circumRadius(a: RiverPt, b: RiverPt, c: RiverPt) {
    const ab = Math.hypot(b.x - a.x, b.y - a.y);
    const bc = Math.hypot(c.x - b.x, c.y - b.y);
    const ca = Math.hypot(a.x - c.x, a.y - c.y);
    const area2 = Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
    if (area2 < 1e-4) return 1e6;
    return (ab * bc * ca) / (2 * area2);
}

function copyChannelAttrs(src: RiverSample[], p: RiverPt, closed: boolean): RiverSample {
    const n = src.length;
    const last = closed ? n : n - 1;
    let best = 0;
    let bestD = Infinity;
    let bestT = 0;
    for (let i = 0; i < last; i++) {
        const a = src[i];
        const b = src[closed ? (i + 1) % n : i + 1];
        const hit = closestOnSegment(p, a, b);
        if (hit.d < bestD) {
            bestD = hit.d;
            best = i;
            bestT = hit.t;
        }
    }
    const a = src[best];
    const b = src[closed ? (best + 1) % n : Math.min(n - 1, best + 1)];
    const mix = (u: number, v: number) => u + (v - u) * bestT;
    return {
        ...a,
        x: p.x,
        y: p.y,
        width: mix(a.width, b.width),
        left: mix(a.left, b.left),
        right: mix(a.right, b.right),
        outline: mix(a.outline, b.outline),
        fade: 1,
    };
}

/** Keep channel banks from folding on a bend tighter than the river width. */
function relaxChannelChain(chain: RiverChain): RiverChain {
    const closed = !!chain.closed;
    const src = closed && chain.pts.length > 2 ? chain.pts.slice(0, -1) : chain.pts.map(p => ({ ...p }));
    let pts = src.map(p => ({ ...p }));
    const n = pts.length;
    if (n < 8) return chain;
    // Open bends that are tighter than the banks. A closed ring wraps.
    const opened = gaussianSmooth(pts, RIVER_W, closed);
    for (let i = 0; i < n; i++) {
        pts[i].x = opened[i].x;
        pts[i].y = opened[i].y;
    }
    const at = (i: number) => pts[closed ? (i + n * 4) % n : Math.max(0, Math.min(n - 1, i))];
    for (let i = 0; i < n; i++) {
        if (!closed && (i === 0 || i === n - 1)) continue;
        const radius = circumRadius(at(i - 4), pts[i], at(i + 4));
        const maxHalf = Math.max(0.5 * RIVER_W, radius - 1.4);
        pts[i].left = Math.min(pts[i].left, maxHalf);
        pts[i].right = Math.min(pts[i].right, maxHalf);
        pts[i].width = pts[i].left + pts[i].right;
    }
    for (const key of ["left", "right"] as const) {
        const src = pts.map(p => p[key]);
        for (let i = 0; i < n; i++) {
            if (!closed && (i === 0 || i === n - 1)) continue;
            const prev = src[closed ? (i - 1 + n) % n : i - 1];
            const next = src[closed ? (i + 1) % n : i + 1];
            pts[i][key] = prev * 0.25 + src[i] * 0.5 + next * 0.25;
            pts[i].width = pts[i].left + pts[i].right;
        }
    }
    const shaped = closed ? resampleClosed(pts, STEP) : resample(pts, STEP);
    const samples = shaped.map(p => copyChannelAttrs(pts, p, closed));
    if (closed && samples.length > 1) samples.push({ ...samples[0] });
    return { ...chain, pts: samples, closed };
}

function smoothWidths(widths: number[], closed: boolean) {
    const n = widths.length;
    const radius = Math.max(2, Math.round((4 * RIVER_W) / STEP));
    return widths.map((_, i) => {
        let sum = 0, wsum = 0;
        for (let k = -radius; k <= radius; k++) {
            const idx = closed ? (i + k + n * 4) % n : Math.max(0, Math.min(n - 1, i + k));
            const w = 1 - Math.abs(k) / (radius + 1);
            sum += widths[idx] * w;
            wsum += w;
        }
        return sum / wsum;
    });
}

function outwardAt(pts: RiverSample[], atStart: boolean): RiverPt {
    const t = atStart ? tangentAt(pts, 0) : tangentAt(pts, pts.length - 1);
    return atStart ? { x: -t.x, y: -t.y } : t;
}

function sectionIndex(pts: RiverSample[], atStart: boolean, L: number) {
    const s = arcLengths(pts);
    const total = s[s.length - 1];
    if (atStart) {
        for (let i = 0; i < pts.length; i++) if (s[i] >= L) return i;
        return pts.length - 1;
    }
    for (let i = pts.length - 1; i >= 0; i--) if (total - s[i] >= L) return i;
    return 0;
}

function buildFingers(delta: Omit<RiverDelta, "fingers">, seed: number): RiverFinger[] {
    const rand = mulberry32(seed);
    const count = 5 + Math.floor(rand() * 3);
    const fingers: RiverFinger[] = [];
    const nx = -delta.dy, ny = delta.dx;
    const span = delta.W * DELTA_WIDE * 0.92;
    const spacing = span / Math.max(1, count - 1);
    for (let i = 0; i < count; i++) {
        const slot = count === 1 ? 0.5 : i / (count - 1);
        const angle = (slot - 0.5) * FINGER_SPREAD + (rand() - 0.5) * 0.06;
        const len = delta.W * (FINGER_MIN + rand() * (FINGER_MAX - FINGER_MIN));
        const dir = {
            x: delta.dx * Math.cos(angle) - delta.dy * Math.sin(angle),
            y: delta.dx * Math.sin(angle) + delta.dy * Math.cos(angle),
        };
        const across = (slot - 0.5) * span;
        // Roots sit back inside the channel and overlap, so the tip never closes on a straight bar.
        const back = delta.W * (0.45 + rand() * 0.2);
        const root = {
            x: delta.x + nx * across - delta.dx * back,
            y: delta.y + ny * across - delta.dy * back,
        };
        const half0 = Math.max(delta.W * 0.13, spacing * 0.48) * (0.9 + rand() * 0.18);
        const steps = Math.max(6, Math.ceil((len + back) / (RIVER_W / 5)));
        const pts: RiverFinger["pts"] = [];
        for (let s = 0; s <= steps; s++) {
            const t = s / steps;
            const wobble = Math.sin(t * Math.PI) * (rand() - 0.5) * delta.W * 0.12;
            pts.push({
                x: root.x + dir.x * (len + back) * t + nx * wobble,
                y: root.y + dir.y * (len + back) * t + ny * wobble,
                half: half0 * Math.pow(1 - t, 1.35),
            });
        }
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (const p of pts) {
            minX = Math.min(minX, p.x - p.half);
            minY = Math.min(minY, p.y - p.half);
            maxX = Math.max(maxX, p.x + p.half);
            maxY = Math.max(maxY, p.y + p.half);
        }
        fingers.push({ pts, minX, minY, maxX, maxY });
    }
    return fingers;
}

/** Widen open dead ends and grow the fading fingers. Safe to call again after mouths are cut. */
export function attachRiverDeltas(chains: RiverChain[], seed: number) {
    chains.forEach((chain, chainIndex) => {
        const pts = chain.pts;
        if (chain.deltas) return;
        chain.deltas = [];
        if (pts.length < 2 || chain.closed) return;
        const ends = [
            { atStart: true, on: !!chain.deltaStart && !chain.mouths?.some(m => m.atStart) },
            { atStart: false, on: !!chain.deltaEnd && !chain.mouths?.some(m => !m.atStart) },
        ];
        const s = arcLengths(pts);
        const total = s[s.length - 1];
        const endCount = ends.filter(end => end.on).length;
        for (const end of ends) {
            if (!end.on) continue;
            const tipIndex = end.atStart ? 0 : pts.length - 1;
            let W = Math.max(0.55 * RIVER_W, pts[tipIndex].width);
            // A fan on the far end of a short lake river must not spread back over the mouth.
            const mouthsOpposite = !!chain.mouths?.some(mouth => mouth.atStart !== end.atStart);
            const mouthGap = mouthsOpposite ? 3.2 * W : W;
            const available = endCount > 1 ? total * 0.46 : total - mouthGap;
            // Too short to fan and still leave a channel into the lake.
            if (mouthsOpposite && available < W * 4.6) {
                if (end.atStart) chain.deltaStart = false;
                else chain.deltaEnd = false;
                continue;
            }
            const room = endCount > 1
                ? total * 0.46
                : mouthsOpposite
                    ? Math.max(W * 1.8, available)
                    : Math.max(W * 2.5, total - W);
            let L = Math.min(DELTA_SPAN * W, room);
            let startIndex = sectionIndex(pts, end.atStart, L);
            W = Math.max(0.55 * RIVER_W, pts[startIndex].width);
            const mouthGap2 = mouthsOpposite ? 3.2 * W : W;
            const available2 = endCount > 1 ? total * 0.46 : total - mouthGap2;
            const room2 = endCount > 1
                ? total * 0.46
                : mouthsOpposite
                    ? Math.max(W * 1.8, available2)
                    : Math.max(W * 2.5, total - W);
            L = Math.min(DELTA_SPAN * W, room2);
            startIndex = sectionIndex(pts, end.atStart, L);
            for (let i = 0; i < pts.length; i++) {
                const dist = end.atStart ? s[i] : total - s[i];
                if (dist > L) continue;
                const t = smoothstep(0, 1, 1 - dist / L);
                const width = W + (W * DELTA_WIDE - W) * t;
                const scale = pts[i].width > 1e-3 ? width / pts[i].width : 1;
                pts[i].width = width;
                pts[i].left *= scale;
                pts[i].right *= scale;
                pts[i].fade = 1;
            }
            // Keep the upstream outline, then thin it and drop it by halfway.
            for (let i = 0; i < pts.length; i++) {
                const dist = end.atStart ? s[i] : total - s[i];
                if (dist >= L) continue;
                if (dist > L * 0.5) pts[i].outline = 0;
                else pts[i].outline *= 1 - dist / (L * 0.5);
            }
            const tip = pts[tipIndex];
            const dir = outwardAt(pts, end.atStart);
            const delta: RiverDelta = {
                atStart: end.atStart,
                sectionIndex: startIndex,
                tipIndex,
                W,
                L,
                x: tip.x,
                y: tip.y,
                dx: dir.x,
                dy: dir.y,
                fingers: [],
            };
            delta.fingers = buildFingers(delta, seed + chainIndex * 97 + (end.atStart ? 3 : 11));
            chain.deltas.push(delta);
        }
    });
}

function arcFromTip(pts: RiverSample[], index: number, atStart: boolean) {
    const arc = chainIndexOf(pts).arc;
    const i = Math.max(0, Math.min(pts.length - 1, index));
    return atStart ? arc[i] : arc[arc.length - 1] - arc[i];
}

type ChainIndex = {
    cell: number;
    buckets: Map<number, number[]>;
    arc: Float64Array;
};

const chainIndexes = new WeakMap<RiverSample[], ChainIndex>();

function bucketKey(gx: number, gy: number) {
    return (gx + 0x4000) * 0x8000 + (gy + 0x4000);
}

/** Segment buckets so a delta test does not walk the whole river. */
function chainIndexOf(pts: RiverSample[]): ChainIndex {
    const cached = chainIndexes.get(pts);
    if (cached) return cached;
    const cell = 8;
    const buckets = new Map<number, number[]>();
    const arc = new Float64Array(pts.length);
    for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i];
        arc[i] = arc[i - 1] + Math.hypot(b.x - a.x, b.y - a.y);
        const minX = Math.min(a.x, b.x), maxX = Math.max(a.x, b.x);
        const minY = Math.min(a.y, b.y), maxY = Math.max(a.y, b.y);
        for (let gy = Math.floor(minY / cell); gy <= Math.floor(maxY / cell); gy++) {
            for (let gx = Math.floor(minX / cell); gx <= Math.floor(maxX / cell); gx++) {
                const key = bucketKey(gx, gy);
                const list = buckets.get(key);
                if (list) list.push(i);
                else buckets.set(key, [i]);
            }
        }
    }
    const built = { cell, buckets, arc };
    chainIndexes.set(pts, built);
    return built;
}

function nearestChainSample(pts: RiverSample[], x: number, y: number) {
    if (pts.length < 2) return { index: 0, dist: Infinity };
    const indexOf = chainIndexOf(pts);
    const cx = Math.floor(x / indexOf.cell), cy = Math.floor(y / indexOf.cell);
    let index = 0;
    let dist = Infinity;
    let bestSeg = Infinity;
    const consider = (i: number) => {
        const hit = distToSeg(x, y, pts[i - 1], pts[i]);
        // Earlier segments win ties, matching a straight scan of the chain.
        if (hit.d < dist - 1e-9 || (Math.abs(hit.d - dist) <= 1e-9 && i < bestSeg)) {
            dist = hit.d;
            bestSeg = i;
            index = hit.t < 0.5 ? i - 1 : i;
        }
    };
    for (let ring = 0; ring < 64; ring++) {
        for (let gy = cy - ring; gy <= cy + ring; gy++) {
            for (let gx = cx - ring; gx <= cx + ring; gx++) {
                if (ring > 0 && Math.abs(gx - cx) !== ring && Math.abs(gy - cy) !== ring) continue;
                const list = indexOf.buckets.get(bucketKey(gx, gy));
                if (!list) continue;
                for (const i of list) consider(i);
            }
        }
        // After ring r, anything unsearched is at least r * cell away.
        if (dist < ring * indexOf.cell) break;
    }
    if (!Number.isFinite(dist)) {
        for (let i = 1; i < pts.length; i++) consider(i);
    }
    return { index, dist };
}

function nearDeltaWater(chain: RiverChain, delta: RiverDelta, x: number, y: number) {
    const vx = x - delta.x, vy = y - delta.y;
    const reach = delta.L + delta.W * (FINGER_MAX + 1.2);
    if (vx * vx + vy * vy > reach * reach) return false;
    for (const finger of delta.fingers) {
        if (fingerInside(finger, x, y) > -delta.W * 0.35) return true;
    }
    // Measure along the chain. A later bend can pass beside the tip, and that
    // stretch is still the river body, not part of this fan.
    const hit = nearestChainSample(chain.pts, x, y);
    const back = arcFromTip(chain.pts, hit.index, delta.atStart);
    const half = Math.max(chain.pts[hit.index].left, chain.pts[hit.index].right);
    if (hit.dist > half + delta.W * 0.55) return false;
    if (back <= delta.L + delta.W * 0.15) return true;
    const ahead = vx * delta.dx + vy * delta.dy;
    return hit.index === delta.tipIndex && ahead > -0.2 && ahead < delta.W * (FINGER_MAX + 0.6);
}

function deltaAlphaAt(chain: RiverChain, delta: RiverDelta, x: number, y: number, seed: number) {
    const hit = nearestChainSample(chain.pts, x, y);
    const back = arcFromTip(chain.pts, hit.index, delta.atStart);
    const ahead = (x - delta.x) * delta.dx + (y - delta.y) * delta.dy;
    // Past the tip, fade by distance along the outward direction.
    const along = ahead > 0.15 && hit.index === delta.tipIndex ? delta.L + ahead : delta.L - back;
    // Hold the stated stops, then fall to 0 before the finger tips.
    // Shortest fingers end about 1W past the tip; longer ones dissolve sooner
    // along this same mask because they have already narrowed.
    const fadeEnd = delta.L + delta.W * 1.85;
    let a = 1;
    if (along > 0 && along <= delta.L * 0.5) {
        a = 1 - 0.4 * smoothstep(0, delta.L * 0.5, along);
    } else if (along > delta.L * 0.5) {
        a = 0.6 * (1 - smoothstep(delta.L * 0.5, fadeEnd, along));
    }
    const n = fbm(x * 0.16, y * 0.16, seed);
    a = clamp(a + n * 0.08 * smoothstep(0.15, 0.85, 1 - a), 0, 1);
    return a;
}

/** True when the point sits on a fan-and-fade end, including its opaque root. */
export function riverDeltaCovers(chain: RiverChain, x: number, y: number) {
    return !!chain.deltas?.some(delta => nearDeltaWater(chain, delta, x, y));
}

/** Along-flow opacity for a fan-and-fade end. 1 outside the end section. */
export function riverDeltaAlpha(chain: RiverChain, x: number, y: number, seed: number) {
    if (!chain.deltas?.length) return 1;
    let alpha = 1;
    for (let d = 0; d < chain.deltas.length; d++) {
        const delta = chain.deltas[d];
        if (!nearDeltaWater(chain, delta, x, y)) continue;
        alpha = Math.min(alpha, deltaAlphaAt(chain, delta, x, y, seed + d * 17));
    }
    return alpha;
}

export function riverDeltaReach(chain: RiverChain) {
    let reach = 0;
    for (const delta of chain.deltas ?? []) {
        reach = Math.max(reach, delta.W * (DELTA_WIDE * 0.5 + FINGER_MAX + 0.6));
    }
    return reach;
}

/** Tip box used by the delta cover test. Pixels outside every box cannot be on a fan. */
export function riverDeltaTipBounds(delta: RiverDelta) {
    const reach = delta.L + delta.W * (FINGER_MAX + 1.2);
    return {
        minX: delta.x - reach,
        minY: delta.y - reach,
        maxX: delta.x + reach,
        maxY: delta.y + reach,
    };
}

function distToSeg(px: number, py: number, a: RiverPt, b: RiverPt) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 < 1e-8 ? 0 : clamp(((px - a.x) * dx + (py - a.y) * dy) / len2, 0, 1);
    return {
        d: Math.hypot(px - (a.x + dx * t), py - (a.y + dy * t)),
        t,
        side: dx * (py - a.y) - dy * (px - a.x),
        len: Math.hypot(dx, dy) || 1,
    };
}

type Seg = { a: RiverSample; b: RiverSample; pts: RiverSample[]; i: number; bendA: number; bendB: number; chain: RiverChain };

const FIELD_REACH = RIVER_W * 5.2;

function signedBend(pts: RiverSample[], i: number) {
    const a = tangentAt(pts, Math.max(0, i - 3));
    const b = tangentAt(pts, Math.min(pts.length - 1, i + 3));
    return Math.atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y);
}

function forNearbySegments(chains: RiverChain[], visit: (seg: Seg) => void) {
    const cell = RIVER_W * 2;
    const buckets = new Map<string, Seg[]>();
    for (const chain of chains) {
        const pts = chain.pts;
        const bends = pts.map((_, i) => signedBend(pts, i));
        for (let i = 1; i < pts.length; i++) {
            const a = pts[i - 1], b = pts[i];
            if (![a.x, a.y, b.x, b.y].every(Number.isFinite)) continue;
            const minX = Math.min(a.x, b.x) - FIELD_REACH, maxX = Math.max(a.x, b.x) + FIELD_REACH;
            const minY = Math.min(a.y, b.y) - FIELD_REACH, maxY = Math.max(a.y, b.y) + FIELD_REACH;
            if (maxX - minX > 4000 || maxY - minY > 4000) continue;
            for (let gy = Math.floor(minY / cell); gy <= Math.floor(maxY / cell); gy++) {
                for (let gx = Math.floor(minX / cell); gx <= Math.floor(maxX / cell); gx++) {
                    const k = `${gx}:${gy}`;
                    const list = buckets.get(k);
                    const seg = { a, b, pts, i, bendA: bends[i - 1], bendB: bends[i], chain };
                    visit(seg);
                    if (list) list.push(seg);
                    else buckets.set(k, [seg]);
                }
            }
        }
    }
    return (x: number, y: number) => buckets.get(`${Math.floor(x / cell)}:${Math.floor(y / cell)}`) ?? [];
}

export interface RiverLook {
    /** Positive inside the water, measured to the local bank. */
    inside: number;
    width: number;
    fade: number;
    /** -1 at the right bank, +1 at the left bank. */
    leftness: number;
    /** Positive on the outer side of a bend. */
    outer: number;
    tx: number;
    ty: number;
}

/** Local river shape at a point, blended where branches meet. */
export function makeRiverLook(chains: RiverChain[]) {
    const nearby = forNearbySegments(chains, () => {});
    return (x: number, y: number): RiverLook | null => {
        const list = nearby(x, y);
        if (!list.length) return null;
        let bestInside = -Infinity;
        let width = RIVER_W, fade = 1, leftness = 0, bend = 0;
        let fx = 0, fy = 0, wsum = 0;
        for (const seg of list) {
            const hit = distToSeg(x, y, seg.a, seg.b);
            const left = seg.a.left + (seg.b.left - seg.a.left) * hit.t;
            const right = seg.a.right + (seg.b.right - seg.a.right) * hit.t;
            // Distance to the segment, not the infinite line, so a bend does not
            // paint a straight corridor past the end of the segment.
            const lateral = (hit.side >= 0 ? 1 : -1) * hit.d;
            const inside = lateral >= 0 ? left - lateral : right + lateral;
            const reach = Math.max(left, right) + Math.max(seg.a.outline, seg.b.outline) + 1.5;
            if (hit.d > reach) continue;
            const side = lateral >= 0
                ? lateral / Math.max(left, 0.25)
                : lateral / Math.max(right, 0.25);
            const localBend = seg.bendA + (seg.bendB - seg.bendA) * hit.t;
            const localWidth = seg.a.width + (seg.b.width - seg.a.width) * hit.t;
            const localFade = seg.a.fade + (seg.b.fade - seg.a.fade) * hit.t;
            const dx = seg.b.x - seg.a.x, dy = seg.b.y - seg.a.y;
            const len = Math.hypot(dx, dy) || 1;
            const weight = Math.max(0.05, inside + 0.8);
            fx += (dx / len) * weight;
            fy += (dy / len) * weight;
            wsum += weight;
            if (inside > bestInside) {
                bestInside = inside;
                width = localWidth;
                fade = localFade;
                leftness = clamp(side, -1.4, 1.4);
                bend = localBend;
            }
        }
        if (!Number.isFinite(bestInside) || wsum <= 0) return null;
        const fm = Math.hypot(fx, fy);
        const tx = fm > 1e-4 ? fx / fm : 1;
        const ty = fm > 1e-4 ? fy / fm : 0;
        // Turning left puts the outer bank on the right, where leftness is negative.
        const outer = clamp(-leftness * clamp(bend / 0.55, -1, 1), -1, 1);
        return { inside: bestInside, width, fade, leftness, outer, tx, ty };
    };
}

function pastDeltaTip(chain: RiverChain, segIndex: number, x: number, y: number) {
    for (const delta of chain.deltas ?? []) {
        const tipSeg = delta.atStart ? 1 : chain.pts.length - 1;
        if (segIndex !== tipSeg) continue;
        const along = (x - delta.x) * delta.dx + (y - delta.y) * delta.dy;
        if (along > 0.02) return true;
    }
    return false;
}

function fingerInside(finger: RiverFinger, x: number, y: number) {
    let best = -Infinity;
    if (!finger.pts.length) return best;
    if (x < finger.minX - 1.5 || x > finger.maxX + 1.5 || y < finger.minY - 1.5 || y > finger.maxY + 1.5) return best;
    for (let i = 1; i < finger.pts.length; i++) {
        const a = finger.pts[i - 1], b = finger.pts[i];
        const hit = distToSeg(x, y, a, b);
        const half = a.half + (b.half - a.half) * hit.t;
        // Keep the point sharp: do not grow a round cap past the finger tip.
        if (i === finger.pts.length - 1 && hit.t >= 0.999) {
            const dx = b.x - a.x, dy = b.y - a.y;
            if ((x - b.x) * dx + (y - b.y) * dy > 0) {
                best = Math.max(best, -hit.d);
                continue;
            }
        }
        best = Math.max(best, half - hit.d);
    }
    return best;
}

/** Signed distance: positive inside the variable, uneven banks. */
export function makeRiverChainField(chains: RiverChain[]) {
    const nearby = forNearbySegments(chains, () => {});
    return (x: number, y: number) => {
        const list = nearby(x, y);
        let best = -Infinity;
        for (const seg of list) {
            const chain = seg.chain;
            if (chain && pastDeltaTip(chain, seg.i, x, y)) continue;
            const hit = distToSeg(x, y, seg.a, seg.b);
            const left = seg.a.left + (seg.b.left - seg.a.left) * hit.t;
            const right = seg.a.right + (seg.b.right - seg.a.right) * hit.t;
            const lateral = (hit.side >= 0 ? 1 : -1) * hit.d;
            const inside = lateral >= 0 ? left - lateral : right + lateral;
            best = Math.max(best, inside);
        }
        for (const chain of chains) {
            for (const delta of chain.deltas ?? []) {
                for (const finger of delta.fingers) {
                    if (x < finger.minX - 1.5 || x > finger.maxX + 1.5 || y < finger.minY - 1.5 || y > finger.maxY + 1.5) continue;
                    best = Math.max(best, fingerInside(finger, x, y));
                }
            }
        }
        return best;
    };
}

/** Opacity of the river at a point, from dead-end fades. */
export function makeRiverFadeField(chains: RiverChain[]) {
    const nearby = forNearbySegments(chains, () => {});
    return (x: number, y: number) => {
        const list = nearby(x, y);
        if (!list.length) return 1;
        let fade = 0;
        let hitAny = false;
        for (const seg of list) {
            const hit = distToSeg(x, y, seg.a, seg.b);
            const left = seg.a.left + (seg.b.left - seg.a.left) * hit.t;
            const right = seg.a.right + (seg.b.right - seg.a.right) * hit.t;
            const outline = Math.max(seg.a.outline, seg.b.outline);
            if (hit.d > Math.max(left, right) + outline + 1.2) continue;
            hitAny = true;
            fade = Math.max(fade, seg.a.fade + (seg.b.fade - seg.a.fade) * hit.t);
        }
        return hitAny ? fade : 1;
    };
}

export function chainBankPoints(chain: RiverChain, ink: boolean) {
    const left: RiverPt[] = [];
    const right: RiverPt[] = [];
    const pts = chain.pts;
    for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const t = tangentAlong(pts, i, !!chain.closed);
        const nx = -t.y, ny = t.x;
        const extra = ink ? p.outline : 0;
        if (p.bankL && p.bankR) {
            left.push(expandBank(p, p.bankL, extra));
            right.push(expandBank(p, p.bankR, extra));
            continue;
        }
        left.push({ x: p.x + nx * (p.left + extra), y: p.y + ny * (p.left + extra) });
        right.push({ x: p.x - nx * (p.right + extra), y: p.y - ny * (p.right + extra) });
    }
    return { left, right };
}

function expandBank(center: RiverPt, bank: RiverPt, extra: number): RiverPt {
    if (extra <= 0) return { x: bank.x, y: bank.y };
    const dx = bank.x - center.x, dy = bank.y - center.y;
    const m = Math.hypot(dx, dy) || 1;
    return { x: bank.x + (dx / m) * extra, y: bank.y + (dy / m) * extra };
}

export function riverChainBounds(chains: RiverChain[]) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const chain of chains) {
        const extra = riverDeltaReach(chain);
        for (const p of chain.pts) {
            const pad = Math.max(p.left, p.right, p.bankL ? Math.hypot(p.bankL.x - p.x, p.bankL.y - p.y) : 0, p.bankR ? Math.hypot(p.bankR.x - p.x, p.bankR.y - p.y) : 0) + p.outline + 2 + extra;
            minX = Math.min(minX, p.x - pad);
            minY = Math.min(minY, p.y - pad);
            maxX = Math.max(maxX, p.x + pad);
            maxY = Math.max(maxY, p.y + pad);
        }
        for (const delta of chain.deltas ?? []) {
            for (const finger of delta.fingers) {
                for (const p of finger.pts) {
                    minX = Math.min(minX, p.x - p.half - 2);
                    minY = Math.min(minY, p.y - p.half - 2);
                    maxX = Math.max(maxX, p.x + p.half + 2);
                    maxY = Math.max(maxY, p.y + p.half + 2);
                }
            }
        }
    }
    if (!Number.isFinite(minX)) return null;
    return { minX, minY, maxX, maxY };
}
