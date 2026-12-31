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
    /** Outline expansion past the bank. Shrinks with a dead-end taper. */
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

export interface RiverChain {
    pts: RiverSample[];
    mouths?: RiverMouth[];
}

export interface RiverEndContext {
    reachesLake: (x: number, y: number) => boolean;
    reachesMapEdge: (x: number, y: number) => boolean;
    reachesMountains: (x: number, y: number) => boolean;
    /** Dead end sits on forest, hills, or mountains, where the river should taper. */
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
const TAPER = 8 * RIVER_W;
const FADE = 5 * RIVER_W;
const FAN = 5 * RIVER_W;
const FAN_SCALE = 1.9;
const FAN_EXTEND = 1.6 * RIVER_W;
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

type EndKind = "open" | "taper" | "fan";

function endKind(
    p: RiverPt,
    endCount: Map<string, number>,
    ends: RiverEndContext | undefined
): EndKind {
    if ((endCount.get(keyOf(p)) ?? 0) >= 2) return "open";
    if (!ends) return "taper";
    if (ends.reachesLake(p.x, p.y)) return "open";
    if (ends.reachesMapEdge(p.x, p.y)) return "open";
    if (ends.onWaterTile(p.x, p.y)) return "open";
    if (ends.tapersAt(p.x, p.y)) return "taper";
    return "fan";
}

function extendFanEnd(pts: RiverPt[], atStart: boolean) {
    if (pts.length < 2) return pts;
    const tan = atStart ? tangentAt(pts, 0) : tangentAt(pts, pts.length - 1);
    const dir = atStart ? { x: -tan.x, y: -tan.y } : tan;
    const origin = atStart ? pts[0] : pts[pts.length - 1];
    const extra: RiverPt[] = [];
    for (let d = STEP; d <= FAN_EXTEND + 1e-6; d += STEP) {
        extra.push({ x: origin.x + dir.x * d, y: origin.y + dir.y * d });
    }
    return atStart ? [...extra.reverse(), ...pts] : [...pts, ...extra];
}

/**
 * Turn template river polylines into smoothed, meandering chains.
 * Junctions stay connected, crowded meetings are staggered, forest/hill/mountain
 * dead ends taper, and other land dead ends fan out.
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
    const endKinds = staggered.map(pts => ({
        start: pts.length >= 2 ? endKind(pts[0], endCount, ends) : "open" as EndKind,
        end: pts.length >= 2 ? endKind(pts[pts.length - 1], endCount, ends) : "open" as EndKind,
    }));
    const opened = staggered.map((pts, index) => {
        let next = pts;
        if (endKinds[index].start === "fan") next = extendFanEnd(next, true);
        if (endKinds[index].end === "fan") next = extendFanEnd(next, false);
        return next;
    });

    const widthSeed = seed + 17;
    const chains: RiverChain[] = opened.map((pts, index) => {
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

    for (let c = 0; c < chains.length; c++) {
        const pts = chains[c].pts;
        if (pts.length < 2) continue;
        const s = arcLengths(pts);
        const total = s[s.length - 1];
        const startKind = endKinds[c].start;
        const endKindAt = endKinds[c].end;
        const startDead = startKind === "taper";
        const endDead = endKindAt === "taper";
        const startFan = startKind === "fan";
        const endFan = endKindAt === "fan";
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
            const distDead = Math.min(startDead ? s[i] : Infinity, endDead ? total - s[i] : Infinity);
            const taper = Number.isFinite(distDead) ? smoothstep(0, TAPER, distDead) : 1;
            width *= taper;
            const distFan = Math.min(startFan ? s[i] : Infinity, endFan ? total - s[i] : Infinity);
            if (Number.isFinite(distFan)) {
                const fan = smoothstep(FAN, 0, distFan);
                width *= 1 + (FAN_SCALE - 1) * fan;
            }
            const fade = Number.isFinite(distDead) ? smoothstep(0, FADE, distDead) : 1;
            const junctionFade = Math.min(
                startJ ? smoothstep(0, JUNCTION_BLEND, s[i]) : 1,
                endJ ? smoothstep(0, JUNCTION_BLEND, total - s[i]) : 1
            );
            const bankFade = junctionFade * (taper > 0.15 ? 1 : taper / 0.15);
            const half = width / 2;
            pts[i].width = width;
            pts[i].left = Math.max(0, half + noise11(s[i] / (3.2 * RIVER_W), widthSeed + 200 + c) * BANK_NOISE * bankFade);
            pts[i].right = Math.max(0, half + noise11(s[i] / (3.2 * RIVER_W), widthSeed + 700 + c) * BANK_NOISE * bankFade);
            const outlineScale = width <= 1e-3 ? 0 : Math.max(HAIRLINE / OUTLINE, clamp(width / RIVER_W, 0, 1.7));
            pts[i].outline = width <= 1e-3 ? 0 : Math.max(HAIRLINE, OUTLINE * outlineScale);
            pts[i].fade = fade;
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
        side: dx * (py - a.y) - dy * (px - a.x),
        len: Math.hypot(dx, dy) || 1,
    };
}

type Seg = { a: RiverSample; b: RiverSample; pts: RiverSample[]; i: number; bendA: number; bendB: number };

const FIELD_REACH = RIVER_W * 1.25;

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
            const minX = Math.min(a.x, b.x) - FIELD_REACH, maxX = Math.max(a.x, b.x) + FIELD_REACH;
            const minY = Math.min(a.y, b.y) - FIELD_REACH, maxY = Math.max(a.y, b.y) + FIELD_REACH;
            for (let gy = Math.floor(minY / cell); gy <= Math.floor(maxY / cell); gy++) {
                for (let gx = Math.floor(minX / cell); gx <= Math.floor(maxX / cell); gx++) {
                    const k = `${gx}:${gy}`;
                    const list = buckets.get(k);
                    const seg = { a, b, pts, i, bendA: bends[i - 1], bendB: bends[i] };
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

/** Signed distance: positive inside the variable, uneven banks. */
export function makeRiverChainField(chains: RiverChain[]) {
    const nearby = forNearbySegments(chains, () => {});
    return (x: number, y: number) => {
        const list = nearby(x, y);
        if (!list.length) return -Infinity;
        let best = -Infinity;
        for (const seg of list) {
            const hit = distToSeg(x, y, seg.a, seg.b);
            const left = seg.a.left + (seg.b.left - seg.a.left) * hit.t;
            const right = seg.a.right + (seg.b.right - seg.a.right) * hit.t;
            const lateral = (hit.side >= 0 ? 1 : -1) * hit.d;
            const inside = lateral >= 0 ? left - lateral : right + lateral;
            best = Math.max(best, inside);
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
        const t = tangentAt(pts, i);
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
        for (const p of chain.pts) {
            const pad = Math.max(p.left, p.right, p.bankL ? Math.hypot(p.bankL.x - p.x, p.bankL.y - p.y) : 0, p.bankR ? Math.hypot(p.bankR.x - p.x, p.bankR.y - p.y) : 0) + p.outline + 2;
            minX = Math.min(minX, p.x - pad);
            minY = Math.min(minY, p.y - pad);
            maxX = Math.max(maxX, p.x + pad);
            maxY = Math.max(maxY, p.y + pad);
        }
    }
    if (!Number.isFinite(minX)) return null;
    return { minX, minY, maxX, maxY };
}
