/**
 * Geometry for snaking hex paths.
 *
 * Paths are drawn on a triangular lattice whose six directions match the hex's
 * six edge directions (0 = up, then clockwise in 60° steps). Every bend turns
 * by exactly one direction (60°), so every hinge is an obtuse 120° angle. That
 * includes the hub when exactly two edges meet there.
 *
 * Each layer (one kind of one path type, e.g. rivers) has one hub somewhere
 * near the middle of the hex. Every edge the layer touches is routed to it:
 *   1 edge  → a dead end that stops at the hub
 *   2 edges → a single path that bends through the hub
 *   3+      → the hub is a junction
 *
 * A group may also ask for spurs: short dead-end branches off the hub or off
 * a bend. A group with spurs and no edges at all still gets one layer, a hub
 * near the middle with 1–3 branches that stop short of the border.
 *
 * A ridge group offsets a two-edge hub off the chord between its crossings
 * and prefers shorter runs, so the spine zigzags even when those edges line up.
 *
 * Layers are built in drawing order, and each one routes around the layers
 * before it. Paths may cross each other, straight through and at an angle,
 * but never share a stretch, a bend or a hub. A path never crosses itself.
 *
 * Where a path crosses an edge (how far along it, and at what angle) is seeded
 * from a key both neighbouring hexes share, so the two halves always meet.
 */

/** Distance from the hex centre to an edge midpoint, in px (half the centre-to-centre spacing). */
export const HEX_APOTHEM = 31;

/** Lattice steps from the centre to an edge midpoint. */
export const STEPS_TO_EDGE = 6;

/** Length of one lattice step in px. */
export const UNIT = HEX_APOTHEM / STEPS_TO_EDGE;

/** Values in a facings array that get drawn; each value is its own layer. */
const KINDS = [1, 2];

/** How far (in steps) bends must stay inside the hex border. */
const MARGIN = 0.6;

/** How far (in steps) from the centre a hub may sit. */
const HUB_REACH = 3;

/** Longest stretch between bends, in steps. Longer than 3 is drawn as several straights. */
const MAX_RUN = 5;

const SQRT3 = Math.sqrt(3);

/** 1 = short, 2 = medium, 3 = long. */
export type StraightSize = 1 | 2 | 3;

export const STRAIGHT_LENGTH: Record<StraightSize, number> = {
  1: UNIT,
  2: UNIT * 2,
  3: UNIT * 3,
};

export interface Point {
  x: number;
  y: number;
}

export type Piece =
  | { kind: "straight"; size: StraightSize; x: number; y: number; angle: number }
  | { kind: "hinge"; x: number; y: number };

/** Length of a bridge deck: one lattice step either side of the crossing. */
export const BRIDGE_LENGTH = UNIT * 2;

/** Where this path crosses a bridged path (a river), centred on the crossing. */
export interface BridgeSpot {
  x: number;
  y: number;
  /** Direction this path runs across, in degrees clockwise from "up". */
  angle: number;
}

export interface Layer {
  /** The facings value this layer was built from. */
  kind: number;
  /** Edges (0–5) this layer touches, in the same order as `routes`. */
  edges: number[];
  routes: Piece[][];
  /** Dead-end branches off the hub or a bend. Empty unless the group asked for spurs. */
  spurs: Piece[][];
  hub: Point;
  hubIsJunction: boolean;
  /** Bridges this layer needs over earlier bridged paths. */
  bridges: BridgeSpot[];
}

export interface PathGroup<T extends string> {
  type: T;
  /** One value per edge (0–5); 0 or missing means no path on that edge. */
  facings: readonly unknown[] | undefined;
  /** Other groups' paths get a bridge wherever they cross this group's (e.g. rivers). */
  bridged?: boolean;
  /**
   * Grow dead-end spurs off the hub and off bends. A group with no edges at all
   * still gets one layer: a hub near the middle with 1–3 branches that stop
   * short of the border.
   *
   * `"ridge"` grows straighter hub-only spurs (more of them on linked hexes) so
   * a mountain spine reads as one path with clean side branches.
   */
  spurs?: boolean | "ridge";
  /** Prefer calmer, less wander-y routes. */
  calm?: boolean;
  /**
   * Mountain ridge routing: offset the hub off a two-edge chord and prefer
   * shorter, wandering runs so the spine zigzags even when the hexes line up.
   * Falls back to calmer tiers if a zigzag route cannot be found.
   */
  ridge?: boolean;
}

/* ---------- lattice maths (axial coordinates on basis e0, e1) ---------- */

interface Ax {
  q: number;
  r: number;
}

interface Run {
  dir: number;
  len: number;
}

interface Crossing {
  edge: number;
  point: Ax;
  /** Direction of the first step into the hex. */
  inward: number;
  /** -1, 0 or 1 steps along the edge from its midpoint (already mirrored for edges 3–5). */
  offset: number;
  /** -1, 0 or 1: how far `inward` is turned from straight across. */
  tilt: number;
}

const DIRS: Ax[] = [
  { q: 1, r: 0 },
  { q: 0, r: 1 },
  { q: -1, r: 1 },
  { q: -1, r: 0 },
  { q: 0, r: -1 },
  { q: 1, r: -1 },
];

const CENTRE: Ax = { q: 0, r: 0 };

const mod6 = (n: number) => ((n % 6) + 6) % 6;
const add = (a: Ax, b: Ax, k = 1): Ax => ({ q: a.q + b.q * k, r: a.r + b.r * k });
const keyOf = (p: Ax) => `${p.q},${p.r}`;
const same = (a: Ax, b: Ax) => a.q === b.q && a.r === b.r;

export function directionVector(dir: number): Point {
  const r = (dir * Math.PI) / 3;
  return { x: Math.sin(r), y: -Math.cos(r) };
}

function toUnits(p: Ax): Point {
  return { x: (p.r * SQRT3) / 2, y: -p.q - p.r / 2 };
}

function toPx(p: Ax): Point {
  const u = toUnits(p);
  return { x: u.x * UNIT, y: u.y * UNIT };
}

function fromUnits(pt: Point): Ax {
  const r = (2 * pt.x) / SQRT3;
  return { q: Math.round(-pt.y - r / 2), r: Math.round(r) };
}

/** How far out a point is, measured against the nearest-facing edge (6 = on the border). */
function reach(p: Ax): number {
  const u = toUnits(p);
  let max = -Infinity;
  for (let i = 0; i < 6; i++) {
    const v = directionVector(i);
    max = Math.max(max, u.x * v.x + u.y * v.y);
  }
  return max;
}

/** Lattice steps between two points. */
function dist(a: Ax, b: Ax): number {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

/* ---------- deterministic randomness ---------- */

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = <T,>(items: T[], rand: () => number) =>
  items[Math.floor(rand() * items.length)];

function shuffled<T>(items: readonly T[], rand: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Index chosen by weights that sum to 1. */
function weightedCount(weights: number[], rand: () => number): number {
  let r = rand();
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r < 0) return i;
  }
  return weights.length - 1;
}

/** A hub for a layer with no edges: the centre or one step off it. Tests are tried strictest first. */
function pickCentralHub(rand: () => number, ...tests: ((p: Ax) => boolean)[]): Ax {
  const ring = shuffled(DIRS, rand);
  const options = rand() < 0.5 ? [CENTRE, ...ring] : [...ring, CENTRE];
  for (const test of tests) {
    const hit = options.find(test);
    if (hit) return hit;
  }
  return CENTRE;
}

/* ---------- what's already drawn in the hex ---------- */

interface Occupant {
  /**
   * The lattice line (direction mod 3) a path runs straight along here, or
   * null where it bends, ends, meets the border or is already crossed.
   * Other paths may only cross at points with a line.
   */
  line: number | null;
  /** The layer that put it there (-1 once two layers share the point). */
  layer: number;
}

type Occupancy = Map<string, Occupant>;

function occupy(occ: Occupancy, p: Ax, line: number | null, layer: number) {
  const k = keyOf(p);
  const prev = occ.get(k);
  if (!prev) occ.set(k, { line, layer });
  // A crossing point can't take a third path.
  else occ.set(k, { line: null, layer: prev.layer === layer ? layer : -1 });
}

function markRoute(occ: Occupancy, start: Ax, runs: Run[], layer: number) {
  occupy(occ, start, null, layer);
  let p = start;
  for (const run of runs) {
    for (let s = 1; s <= run.len; s++) {
      p = add(p, DIRS[run.dir]);
      occupy(occ, p, s === run.len ? null : run.dir % 3, layer);
    }
  }
}

/* ---------- edge crossings ---------- */

/**
 * Where a path crosses `edge` and which way it is heading.
 *
 * Both hexes sharing an edge must pass the same `edgeKey`. The offset along
 * the edge is mirrored for edges 3–5 because the neighbour sees the same edge
 * from the other side; the tilt reads the same from both sides.
 * Without a key, the path crosses the midpoint head-on, which always matches.
 *
 * `slot` forces an offset when several layers cross the same edge, so each
 * gets its own lane. Both hexes see the same layers there, so they agree.
 */
function crossingFor(edge: number, seedKey: string, edgeKey?: string, slot?: number): Crossing {
  let offset = 0;
  let tilt = 0;

  if (slot !== undefined) {
    offset = slot;
  } else if (edgeKey !== undefined) {
    // Off-centre OR angled, never both: an angled line through an off-centre
    // point always aims at a corner on one side. If the neighbouring edge's
    // half of the same path aims at that corner too, it would have to cross itself.
    const rand = mulberry32(hashString(`${edgeKey}:${seedKey}`));
    const style = rand();
    if (style < 0.35) offset = pick([-1, 1], rand);
    else if (style < 0.7) tilt = pick([-1, 1], rand);
  }
  if (edge >= 3) offset = -offset;

  // Lattice vector running along the edge (perpendicular to its direction).
  const along = add(DIRS[mod6(edge + 1)], DIRS[mod6(edge + 2)]);
  const point = add(add(CENTRE, DIRS[edge], STEPS_TO_EDGE), along, offset);

  return { edge, point, inward: mod6(edge + tilt + 3), offset, tilt };
}

/* ---------- hub + routing ---------- */

/** Signed distance from `p` to the chord through `a` and `b`, in lattice units. */
function chordSide(p: Ax, a: Ax, b: Ax): number {
  const pu = toUnits(p);
  const au = toUnits(a);
  const bu = toUnits(b);
  const dx = bu.x - au.x;
  const dy = bu.y - au.y;
  const len = Math.hypot(dx, dy) || 1;
  return ((pu.x - au.x) * dy - (pu.y - au.y) * dx) / len;
}

/**
 * Hub for a two-edge ridge. Sits off the line between the crossings so an
 * aligned pair of edges still has to kink through the hex. Offset amount and
 * side vary by hex so neighboring ridges do not lean the same way.
 */
function pickRidgeHub(
  crossings: Crossing[],
  rand: () => number,
  free: (p: Ax) => boolean
): Ax {
  const a = crossings[0].point;
  const b = crossings[1].point;
  const preferred = rand() < 0.5 ? 1 : -1;
  const wantRoll = rand();
  const want = wantRoll < 0.3 ? 1 : wantRoll < 0.8 ? 2 : 3;
  const au = toUnits(a);
  const bu = toUnits(b);
  const mid = { x: ((au.x + bu.x) / 2) * 0.25, y: ((au.y + bu.y) / 2) * 0.25 };

  const choose = (side: number): Ax | null => {
    let best: Ax | null = null;
    let bestScore = Infinity;
    for (let q = -HUB_REACH; q <= HUB_REACH; q++) {
      for (let r = -HUB_REACH; r <= HUB_REACH; r++) {
        const p = { q, r };
        if (reach(p) > HUB_REACH || !free(p)) continue;
        if (dist(p, a) < 2 || dist(p, b) < 2) continue;
        const lateral = chordSide(p, a, b);
        if (lateral * side < 0.6) continue;
        const u = toUnits(p);
        const score =
          Math.abs(Math.abs(lateral) - want) * 1.6 +
          Math.hypot(u.x - mid.x, u.y - mid.y) * 0.4 +
          rand() * 0.55;
        if (score < bestScore) {
          bestScore = score;
          best = p;
        }
      }
    }
    return best;
  };

  return choose(preferred) ?? choose(-preferred) ?? pickHub(crossings, rand, free);
}

function pickHub(crossings: Crossing[], rand: () => number, free: (p: Ax) => boolean): Ax {
  const pts = crossings.map((c) => toUnits(c.point));
  const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
  const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;

  for (let i = 0; i < 12; i++) {
    // Pull toward the edges in use, so a path between two adjacent edges
    // cuts across the corner instead of detouring through the middle.
    const s = crossings.length === 1 ? 0.35 + rand() * 0.3 : 0.2 + rand() * 0.4;
    let hub = fromUnits({ x: cx * s, y: cy * s });
    if (rand() < 0.5) hub = add(hub, pick(DIRS, rand));
    if (reach(hub) <= HUB_REACH && free(hub)) return hub;
  }

  // Busy hex: take the free spot closest to where the hub would like to be.
  const target = fromUnits({ x: cx * 0.4, y: cy * 0.4 });
  let best: Ax | null = null;
  for (let q = -HUB_REACH; q <= HUB_REACH; q++) {
    for (let r = -HUB_REACH; r <= HUB_REACH; r++) {
      const p = { q, r };
      if (reach(p) > HUB_REACH || !free(p)) continue;
      if (!best || dist(p, target) + rand() * 0.5 < dist(best, target)) best = p;
    }
  }
  return best ?? CENTRE;
}

interface SearchOptions {
  /** Points used by the other half of this same path (two-edge layers only). */
  avoid: Set<string>;
  /**
   * Keep a one-step gap from this path's own other parts. Without it, strokes
   * on neighbouring lattice lines overlap and read as a crossing.
   */
  clearance: boolean;
  /** Points used by other paths, which this one may only cross. */
  others: Occupancy;
  /** Also keep a one-step gap from other paths, except where crossing them. */
  othersClearance: boolean;
  /**
   * Last resort before the fallback: cross other paths at any point (even a
   * bend), as long as it never runs along them for a step.
   */
  crossAnywhere?: boolean;
  /** This layer's index, so junction branches may bunch up at their own hub. */
  layer: number;
  /** How far (in steps) bends must stay inside the hex border. */
  margin: number;
  /** Extra steps allowed beyond the shortest possible route. */
  slack: number;
  /** How strongly the route ignores the direct line (bigger = snakier). */
  wander: number;
  /** Longest straight run. Defaults to `MAX_RUN`. */
  maxRun?: number;
  /** Score penalty per step past 2, so ridge routes bend sooner. */
  shortBias?: number;
  /** If set, the final run must arrive at the hub in one of these directions. */
  arriveDirs?: number[];
}

interface RouteResult {
  runs: Run[];
  points: Ax[];
  arrive: number;
}

/**
 * Randomised depth-first search from an edge crossing to the hub. Every new
 * run turns exactly ±1 direction (60°) from the last, so every hinge is an
 * obtuse 120° bend. Runs longer than 3 steps are drawn as several straights.
 */
function searchRoute(
  c: Crossing,
  hub: Ax,
  rand: () => number,
  opts: SearchOptions
): RouteResult | null {
  const runs: Run[] = [];
  const points: Ax[] = [];
  const visited = new Set<string>([keyOf(c.point)]);
  const limit = STEPS_TO_EDGE - opts.margin;

  /** Another path at `p`, ignoring this junction's own branches right at the hub. */
  const otherAt = (p: Ax, from?: Ax): Occupant | undefined => {
    const o = opts.others.get(keyOf(p));
    if (!o) return undefined;
    if (o.layer === opts.layer && (dist(p, hub) <= 1 || (from && dist(from, hub) <= 1))) {
      return undefined;
    }
    return o;
  };

  /** True if stepping from `prev` to `q` would cross or crowd this path itself. */
  const blockedSelf = (q: Ax, prev: Ax): boolean => {
    const k = keyOf(q);
    if (visited.has(k) || opts.avoid.has(k)) return true;
    if (!opts.clearance) return false;
    const nearHub = dist(q, hub) <= 1;
    for (const d of DIRS) {
      const n = add(q, d);
      if (same(n, prev)) continue;
      const nk = keyOf(n);
      if (visited.has(nk)) return true;
      if (!nearHub && opts.avoid.has(nk)) return true;
    }
    return false;
  };

  /**
   * Checks one straight run of points. Another path may only be crossed
   * straight through (never at this path's bend or hub), at an angle,
   * at a point where that path also runs straight, with free points on both sides.
   */
  const runOk = (start: Ax, dir: number, pts: Ax[], endsAtHub: boolean, checkLimit: boolean) => {
    const on = pts.map((q) => otherAt(q));
    const line = dir % 3;

    for (let i = 0; i < pts.length; i++) {
      const q = pts[i];
      const prev = i === 0 ? start : pts[i - 1];
      const isHub = endsAtHub && i === pts.length - 1;

      if (checkLimit && !isHub && reach(q) > limit) return false;
      if (blockedSelf(q, prev)) return false;

      const o = on[i];
      if (o && opts.crossAnywhere) {
        if (i > 0 ? on[i - 1] : otherAt(start)) return false;
        continue;
      }
      if (o) {
        if (o.line === null || o.line === line || isHub) return false;
        // The previous point (`start` when i is 0) is this path's own, so the
        // crossing is straight through as long as the run carries on past it.
        if (i === pts.length - 1 || (i > 0 && on[i - 1]) || on[i + 1]) return false;
        continue;
      }

      if (opts.othersClearance) {
        for (const d of DIRS) {
          const n = add(q, d);
          if (!otherAt(n, q)) continue;
          const nearCrossing =
            (i > 0 && on[i - 1] && dist(n, pts[i - 1]) <= 1) ||
            (i < pts.length - 1 && on[i + 1] && dist(n, pts[i + 1]) <= 1);
          if (!nearCrossing) return false;
        }
      }
    }
    return true;
  };

  if (otherAt(c.point)) return null;

  // Enter along the crossing direction so the neighbour's half lines up.
  const lead = rand() < 0.35 ? 2 : 1;
  const leadPts = Array.from({ length: lead }, (_, s) => add(c.point, DIRS[c.inward], s + 1));
  if (leadPts.some((q) => same(q, hub))) return null;
  if (!runOk(c.point, c.inward, leadPts, false, false)) return null;

  runs.push({ dir: c.inward, len: lead });
  points.push(...leadPts);
  leadPts.forEach((q) => visited.add(keyOf(q)));

  const startPos = leadPts[leadPts.length - 1];
  const budget = dist(startPos, hub) + opts.slack;
  let expansions = 0;
  let arrive = c.inward;

  const dfs = (pos: Ax, dir: number, used: number): boolean => {
    if (++expansions > 1500) return false;
    if (dist(pos, hub) > budget - used) return false;

    const candidates: { dir: number; len: number; score: number }[] = [];
    const maxRun = opts.maxRun ?? MAX_RUN;
    for (const turn of [-1, 1]) {
      const nd = mod6(dir + turn);
      for (let len = 1; len <= maxRun; len++) {
        const end = add(pos, DIRS[nd], len);
        const short = (opts.shortBias ?? 0) * Math.max(0, len - 2);
        candidates.push({
          dir: nd,
          len,
          score: dist(end, hub) + rand() * opts.wander + short,
        });
      }
    }
    candidates.sort((a, b) => a.score - b.score);

    for (const cand of candidates) {
      const pts = Array.from({ length: cand.len }, (_, s) => add(pos, DIRS[cand.dir], s + 1));
      const hubAt = pts.findIndex((q) => same(q, hub));
      if (hubAt !== -1 && hubAt !== pts.length - 1) continue;
      const reached = hubAt !== -1;
      if (reached && opts.arriveDirs && !opts.arriveDirs.includes(cand.dir)) continue;
      if (!runOk(pos, cand.dir, pts, reached, true)) continue;

      runs.push({ dir: cand.dir, len: cand.len });
      points.push(...pts);
      if (reached) {
        arrive = cand.dir;
        return true;
      }

      pts.forEach((q) => visited.add(keyOf(q)));
      if (dfs(pts[pts.length - 1], cand.dir, used + cand.len)) return true;
      pts.forEach((q) => visited.delete(keyOf(q)));
      points.length -= pts.length;
      runs.pop();
    }
    return false;
  };

  return dfs(startPos, c.inward, 0) ? { runs, points, arrive } : null;
}

type Tier = Pick<SearchOptions, "clearance" | "othersClearance" | "crossAnywhere" | "margin" | "wander"> & {
  tries: number;
  slack: (rand: () => number) => number;
};

/**
 * Route styles from snakiest to calmest. A layer that doesn't fit is retried
 * at calmer tiers. No tier lets a path cross itself or share a stretch with
 * another path; later tiers let paths run right alongside (themselves or
 * each other) and drop the border margin, and the last may cross another
 * path at its bends.
 */
const TIERS: Tier[] = [
  { tries: 4, clearance: true, othersClearance: true, margin: MARGIN, wander: 1.5, slack: (r) => 2 + Math.floor(r() * 4) },
  { tries: 3, clearance: true, othersClearance: true, margin: MARGIN, wander: 0.3, slack: (r) => Math.floor(r() * 3) },
  { tries: 3, clearance: true, othersClearance: false, margin: MARGIN, wander: 0.5, slack: (r) => 1 + Math.floor(r() * 4) },
  { tries: 2, clearance: false, othersClearance: false, margin: MARGIN, wander: 0.3, slack: () => 6 },
  { tries: 2, clearance: false, othersClearance: false, margin: 0, wander: 0, slack: () => 10 },
  { tries: 3, clearance: false, othersClearance: false, crossAnywhere: true, margin: 0, wander: 0.5, slack: () => 10 },
];

/** [tier, prefer the centre as hub?] for each attempt at a whole layer. */
const LAYER_ATTEMPTS: [number, boolean][] = [
  [0, false], [0, false], [0, false], [0, true],
  [1, false], [1, false], [1, true],
  [2, false], [2, false], [2, true],
  [3, false], [3, true],
  [4, true], [4, true], [4, true], [4, false], [4, false], [4, false],
  [5, true], [5, false], [5, false],
];

/** Calmer attempts first — straighter routes, less scribble. */
const LAYER_ATTEMPTS_CALM: [number, boolean][] = [
  [1, true], [1, true], [1, false],
  [2, true], [2, false],
  [3, true], [3, false],
  [4, true], [4, false],
  [0, true], [0, false],
  [5, true], [5, false],
];

type RouteStyle = "default" | "calm" | "ridge";

interface LayerAttempt {
  tierIndex: number;
  preferCentre: boolean;
  maxRun: number;
  slackBonus: number;
  wanderBonus: number;
  shortBias: number;
}

/** Zigzag first, then calmer retries if the offset hub cannot be reached. */
const LAYER_ATTEMPTS_RIDGE: LayerAttempt[] = [
  { tierIndex: 0, preferCentre: false, maxRun: 2, slackBonus: 2, wanderBonus: 0.7, shortBias: 0.35 },
  { tierIndex: 0, preferCentre: false, maxRun: 2, slackBonus: 3, wanderBonus: 1.0, shortBias: 0.2 },
  { tierIndex: 0, preferCentre: false, maxRun: 3, slackBonus: 2, wanderBonus: 0.6, shortBias: 0.15 },
  { tierIndex: 2, preferCentre: false, maxRun: 3, slackBonus: 2, wanderBonus: 0.4, shortBias: 0 },
  { tierIndex: 1, preferCentre: false, maxRun: MAX_RUN, slackBonus: 1, wanderBonus: 0.2, shortBias: 0 },
  { tierIndex: 3, preferCentre: false, maxRun: MAX_RUN, slackBonus: 0, wanderBonus: 0, shortBias: 0 },
  { tierIndex: 4, preferCentre: false, maxRun: MAX_RUN, slackBonus: 0, wanderBonus: 0, shortBias: 0 },
  { tierIndex: 5, preferCentre: false, maxRun: MAX_RUN, slackBonus: 0, wanderBonus: 0, shortBias: 0 },
];

function attemptsFor(style: RouteStyle): LayerAttempt[] {
  if (style === "ridge") return LAYER_ATTEMPTS_RIDGE;
  const source = style === "calm" ? LAYER_ATTEMPTS_CALM : LAYER_ATTEMPTS;
  return source.map(([tierIndex, preferCentre]) => ({
    tierIndex,
    preferCentre,
    maxRun: MAX_RUN,
    slackBonus: 0,
    wanderBonus: 0,
    shortBias: 0,
  }));
}

/**
 * Last resort: a fixed route that keeps to this edge's own lane and runs
 * straight into the centre. Never crosses itself and every bend is obtuse,
 * but it ignores other paths.
 */
function spokeRoute(c: Crossing): Run[] {
  const k = c.edge;
  const d = (n: number) => mod6(k + n);
  const rest = STEPS_TO_EDGE - 3;
  if (c.offset === 1) return [{ dir: d(3), len: 2 }, { dir: d(4), len: 2 }, { dir: d(3), len: rest }];
  if (c.offset === -1) return [{ dir: d(3), len: 2 }, { dir: d(2), len: 2 }, { dir: d(3), len: rest }];
  if (c.tilt === 1) return [{ dir: d(4), len: 1 }, { dir: d(3), len: 1 }, { dir: d(2), len: 1 }, { dir: d(3), len: STEPS_TO_EDGE - 2 }];
  if (c.tilt === -1) return [{ dir: d(2), len: 1 }, { dir: d(3), len: 1 }, { dir: d(4), len: 1 }, { dir: d(3), len: STEPS_TO_EDGE - 2 }];
  return [{ dir: d(3), len: STEPS_TO_EDGE }];
}

/** Every point a route visits after its edge point, with the direction it arrived in. */
function walkRuns(start: Ax, runs: Run[]): { p: Ax; dir: number }[] {
  const out: { p: Ax; dir: number }[] = [];
  let p = start;
  for (const run of runs) {
    for (let s = 0; s < run.len; s++) {
      p = add(p, DIRS[run.dir]);
      out.push({ p, dir: run.dir });
    }
  }
  return out;
}

/** Turns runs into concrete pieces: straights, with a hinge at every bend. */
function layoutRuns(runs: Run[], start: Point): Piece[] {
  const pieces: Piece[] = [];
  let { x, y } = start;

  runs.forEach((run, i) => {
    if (i > 0) pieces.push({ kind: "hinge", x, y });

    const v = directionVector(run.dir);
    const angle = run.dir * 60;
    let left = run.len;

    // Runs longer than "long" become consecutive straights with no bend.
    while (left > 0) {
      const size = Math.min(3, left) as StraightSize;
      pieces.push({ kind: "straight", size, x, y, angle });
      x += v.x * STRAIGHT_LENGTH[size];
      y += v.y * STRAIGHT_LENGTH[size];
      left -= size;
    }
  });

  return pieces;
}

/** The edge point and first step in of a crossing, kept clear for it. */
function doorway(c: Crossing): Ax[] {
  return [c.point, add(c.point, DIRS[c.inward])];
}

/** Every layer's doorways, so no path blocks another's way in. */
interface Reservation {
  layer: number;
  crossing: number;
  points: Ax[];
}

/** `occ` plus every doorway except the one being routed. */
function withDoorways(occ: Occupancy, reservations: Reservation[], layer: number, crossing: number) {
  const out: Occupancy = new Map(occ);
  for (const res of reservations) {
    if (res.layer === layer && res.crossing === crossing) continue;
    for (const p of res.points) {
      if (!out.has(keyOf(p))) out.set(keyOf(p), { line: null, layer: -2 });
    }
  }
  return out;
}

/** Routes one layer around everything in `occ`, then adds it to `occ`. */
function routeLayer(
  layer: number,
  seedKey: string,
  crossings: Crossing[],
  hexIndex: string | undefined,
  occ: Occupancy,
  reservations: Reservation[],
  style: RouteStyle = "default"
): { runs: Run[][]; hub: Ax } {
  const rand = mulberry32(hashString(`${hexIndex ?? ""}:${seedKey}`));
  const attempts = attemptsFor(style);

  // No edges: just a hub near the middle, for spurs to grow from.
  if (crossings.length === 0) {
    const taken = withDoorways(occ, reservations, -1, -1);
    const hub = pickCentralHub(
      rand,
      (p) => !taken.has(keyOf(p)) && DIRS.every((d) => !taken.has(keyOf(add(p, d)))),
      (p) => !taken.has(keyOf(p))
    );
    occupy(occ, hub, null, layer);
    return { runs: [], hub };
  }

  // With exactly two edges, both routes are halves of one path.
  const linked = crossings.length === 2;

  for (let attempt = 0; attempt < attempts.length; attempt++) {
    const { tierIndex, preferCentre, maxRun, slackBonus, wanderBonus, shortBias } = attempts[attempt];
    const tier = TIERS[tierIndex];

    const taken = withDoorways(occ, reservations, -1, -1);
    const free = (p: Ax) => {
      if (taken.has(keyOf(p))) return false;
      return !tier.othersClearance || DIRS.every((d) => !taken.has(keyOf(add(p, d))));
    };
    const hub =
      style === "ridge" && linked
        ? pickRidgeHub(crossings, rand, free)
        : preferCentre && free(CENTRE)
          ? CENTRE
          : pickHub(crossings, rand, free);

    // Route in a different order each attempt; whoever goes first has the most room.
    const order = crossings.map((_, i) => i);
    if (attempt > 0) {
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
    }

    const others: Occupancy = new Map(occ);
    const avoid = new Set<string>(linked ? crossings.flatMap((c) => doorway(c).map(keyOf)) : []);
    const runs: Run[][] = [];
    let firstArrive = 0;
    let ok = true;

    for (let n = 0; n < order.length; n++) {
      const i = order[n];
      if (linked) doorway(crossings[i]).forEach((p) => avoid.delete(keyOf(p)));

      // The hub of a two-edge layer is a bend in one continuous path, so the
      // second half must arrive at an angle that keeps it obtuse.
      const arriveDirs = linked && n === 1 ? [3, 2, 4].map((t) => mod6(firstArrive + t)) : undefined;

      let found: RouteResult | null = null;
      for (let t = 0; t < tier.tries && !found; t++) {
        found = searchRoute(crossings[i], hub, rand, {
          ...tier,
          wander: tier.wander + wanderBonus,
          slack: tier.slack(rand) + slackBonus,
          maxRun,
          shortBias,
          avoid,
          others: withDoorways(others, linked ? reservations.filter((res) => res.layer !== layer) : reservations, layer, i),
          layer,
          arriveDirs,
        });
      }
      if (!found) {
        ok = false;
        break;
      }

      if (n === 0) firstArrive = found.arrive;
      if (linked) {
        doorway(crossings[i]).forEach((p) => avoid.add(keyOf(p)));
        found.points.forEach((p) => {
          if (!same(p, hub)) avoid.add(keyOf(p));
        });
      } else {
        // Junction branches are separate paths: later ones route around earlier ones.
        markRoute(others, crossings[i].point, found.runs, layer);
      }
      runs[i] = found.runs;
    }

    if (ok) {
      crossings.forEach((c, i) => markRoute(occ, c.point, runs[i], layer));
      occupy(occ, hub, null, layer);
      return { runs, hub };
    }
  }

  const runs = crossings.map(spokeRoute);
  crossings.forEach((c, i) => markRoute(occ, c.point, runs[i], layer));
  return { runs, hub: CENTRE };
}

/* ---------- spurs ---------- */

interface Spur {
  start: Ax;
  runs: Run[];
}

/**
 * Dead-end branches off the hub and off bends. They end inside the hex, never
 * cross anything, keep a one-step gap from every other stroke, and turn 60° at
 * each bend like everything else. Off a bend the spur leaves in the direction
 * that makes three 120° angles.
 *
 * Default: a layer with edges gets 0–3 spurs; a layer with none gets 1–3 so it
 * always draws something. `"ridge"` grows more, straighter hub-only stubs so
 * the mountain spine reads as one path with clean side branches.
 */
function growSpurs(
  layer: number,
  rand: () => number,
  crossings: Crossing[],
  runs: Run[][],
  hub: Ax,
  occ: Occupancy,
  reservations: Reservation[],
  style: true | "ridge" = true
): Spur[] {
  const standalone = crossings.length === 0;
  const ridge = style === "ridge";
  const count = weightedCount(
    ridge
      ? standalone
        ? [0, 0.25, 0.45, 0.3] // isolated: short internal ridge, often 2–3 arms
        : [0.15, 0.35, 0.35, 0.15] // on the spine: usually 1–2 straight spurs
      : standalone
        ? [0, 0.3, 0.45, 0.25]
        : [0.2, 0.35, 0.3, 0.15],
    rand
  );
  if (count === 0) return [];

  // Ridge spurs leave from the hub only, as a single straight run (no bends).
  const starts: { at: Ax; dir: number }[] = DIRS.map((_, dir) => ({ at: hub, dir }));
  if (!ridge) {
    crossings.forEach((c, i) => {
      let p = c.point;
      runs[i].forEach((run, j) => {
        p = add(p, DIRS[run.dir], run.len);
        const next = runs[i][j + 1];
        if (next) starts.push({ at: p, dir: mod6(2 * run.dir - next.dir) });
      });
    });
  }

  // Prefer spur directions away from the main through-route when there is one.
  const arriveDirs = new Set<number>();
  if (ridge && crossings.length > 0) {
    crossings.forEach((c, i) => {
      const route = runs[i];
      if (!route?.length) return;
      arriveDirs.add(route[route.length - 1].dir);
      arriveDirs.add(mod6(route[route.length - 1].dir + 3));
    });
  }

  const limit = STEPS_TO_EDGE - MARGIN;
  const spurs: Spur[] = [];
  const orderedStarts = ridge
    ? [
        ...shuffled(
          starts.filter((s) => !arriveDirs.has(s.dir) && !arriveDirs.has(mod6(s.dir + 3))),
          rand
        ),
        ...shuffled(starts, rand),
      ]
    : shuffled(starts, rand);

  for (const { at, dir } of orderedStarts) {
    if (spurs.length >= count) break;
    // Skip bends that are also a crossing with another layer.
    if (occ.get(keyOf(at))?.layer !== layer) continue;

    const taken = withDoorways(occ, reservations, -1, -1);
    const own = new Set<string>();

    const clear = (q: Ax, prev: Ax) => {
      if (reach(q) > limit || taken.has(keyOf(q)) || own.has(keyOf(q))) return false;
      return DIRS.every((d) => {
        const n = add(q, d);
        const k = keyOf(n);
        return same(n, prev) || !(taken.has(k) || own.has(k));
      });
    };

    if (ridge) {
      // One straight run, a bit longer — no turns, so spurs don't tangle.
      let placed: Ax[] | null = null;
      for (let len = 4; len >= 2 && !placed; len--) {
        const pts = Array.from({ length: len }, (_, s) => add(at, DIRS[dir], s + 1));
        if (pts.every((q, s) => clear(q, s === 0 ? at : pts[s - 1]))) placed = pts;
      }
      if (!placed) continue;
      const out = [{ dir, len: placed.length }];
      placed.forEach((q) => own.add(keyOf(q)));
      spurs.push({ start: at, runs: out });
      markRoute(occ, at, out, layer);
      continue;
    }

    const out: Run[] = [];
    const wantRuns = (standalone ? 2 : 1) + Math.floor(rand() * 2);
    let pos = at;
    let heading = dir;

    for (let n = 0; n < wantRuns; n++) {
      const headings = n === 0 ? [dir] : shuffled([mod6(heading - 1), mod6(heading + 1)], rand);
      let placed: { heading: number; pts: Ax[] } | null = null;

      for (const h of headings) {
        for (let len = 1 + Math.floor(rand() * 3); len >= 1 && !placed; len--) {
          const pts = Array.from({ length: len }, (_, s) => add(pos, DIRS[h], s + 1));
          if (pts.every((q, s) => clear(q, s === 0 ? pos : pts[s - 1]))) placed = { heading: h, pts };
        }
        if (placed) break;
      }
      if (!placed) break;

      out.push({ dir: placed.heading, len: placed.pts.length });
      placed.pts.forEach((q) => own.add(keyOf(q)));
      pos = placed.pts[placed.pts.length - 1];
      heading = placed.heading;
    }

    if (out.reduce((sum, r) => sum + r.len, 0) < 2) continue;
    spurs.push({ start: at, runs: out });
    markRoute(occ, at, out, layer);
  }

  return spurs;
}

/**
 * Builds every path in one hex. Groups are drawn in the order given, so later
 * groups sit on top where paths cross; each layer routes around the earlier ones.
 *
 * @param edgeKeys one key per edge (0–5), identical in both hexes sharing that edge.
 */
export function buildHexPaths<T extends string>(
  groups: PathGroup<T>[],
  hexIndex?: string,
  edgeKeys?: (string | undefined)[]
): Record<T, Layer[]> {
  const specs = groups.flatMap((group, groupIndex) => {
    const found = KINDS.map((kind) => ({
      groupIndex,
      kind,
      seedKey: `${group.type}:${kind}`,
      edges: (group.facings ?? []).flatMap((p, i) => (Number(p) === kind ? [i] : [])),
    })).filter((spec) => spec.edges.length > 0);

    // A group that wants spurs but touches no edge still gets one layer.
    if (found.length === 0 && group.spurs) {
      const kind = KINDS[0];
      return [{ groupIndex, kind, seedKey: `${group.type}:${kind}`, edges: [] as number[] }];
    }
    return found;
  });

  // Layers sharing an edge each get their own lane across it.
  const onEdge: number[][] = [[], [], [], [], [], []];
  specs.forEach((spec, s) => spec.edges.forEach((e) => onEdge[e].push(s)));
  const slotFor = (s: number, edge: number) => {
    const sharing = onEdge[edge];
    if (sharing.length < 2) return undefined;
    const slots = sharing.length === 2 ? [-1, 1] : [-1, 0, 1];
    return slots[Math.min(sharing.indexOf(s), slots.length - 1)];
  };

  const result = Object.fromEntries(groups.map((g) => [g.type, [] as Layer[]])) as Record<T, Layer[]>;
  const occ: Occupancy = new Map();
  /** Points covered by bridged groups' paths so far. */
  const bridgedPoints = new Set<string>();

  const allCrossings = specs.map((spec, s) =>
    spec.edges.map((e) => crossingFor(e, spec.seedKey, edgeKeys?.[e], slotFor(s, e)))
  );
  const reservations: Reservation[] = allCrossings.flatMap((crossings, layer) =>
    crossings.map((c, crossing) => ({ layer, crossing, points: doorway(c) }))
  );

  specs.forEach((spec, s) => {
    const crossings = allCrossings[s];
    const group = groups[spec.groupIndex];
    const { runs, hub } = routeLayer(
      s,
      spec.seedKey,
      crossings,
      hexIndex,
      occ,
      reservations,
      group.ridge ? "ridge" : group.calm ? "calm" : "default"
    );
    const visited = runs.flatMap((r, i) => walkRuns(crossings[i].point, r));

    // Own RNG, so turning spurs on never changes where the main routes go.
    const spurs = group.spurs
      ? growSpurs(
          s,
          mulberry32(hashString(`${hexIndex ?? ""}:${spec.seedKey}:spurs`)),
          crossings,
          runs,
          hub,
          occ,
          reservations,
          group.spurs === "ridge" ? "ridge" : true
        )
      : [];
    const spurVisited = spurs.flatMap((sp) => walkRuns(sp.start, sp.runs));

    // A bridge wherever this layer passes over an earlier bridged path.
    const bridges = new Map<string, BridgeSpot>();
    if (!group.bridged) {
      for (const { p, dir } of [...visited, ...spurVisited]) {
        if (bridgedPoints.has(keyOf(p))) bridges.set(keyOf(p), { ...toPx(p), angle: dir * 60 });
      }
    } else {
      crossings.forEach((c) => bridgedPoints.add(keyOf(c.point)));
      [...visited, ...spurVisited].forEach(({ p }) => bridgedPoints.add(keyOf(p)));
      bridgedPoints.add(keyOf(hub));
    }

    result[group.type].push({
      kind: spec.kind,
      edges: spec.edges,
      routes: runs.map((r, i) => layoutRuns(r, toPx(crossings[i].point))),
      spurs: spurs.map((sp) => layoutRuns(sp.runs, toPx(sp.start))),
      hub: toPx(hub),
      hubIsJunction: spec.edges.length + spurs.filter((sp) => same(sp.start, hub)).length >= 3,
      bridges: [...bridges.values()],
    });
  });

  return result;
}
