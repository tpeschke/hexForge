/**
 * Geometry for snaking hex paths.
 *
 * Paths are drawn on a triangular lattice whose six directions match the hex's
 * six edge directions (0 = up, then clockwise in 60° steps). Every bend is
 * therefore a 60° or 120° turn, and every straight is a whole number of steps.
 *
 * Every bend turns by exactly one direction (60°), so every hinge is an
 * obtuse 120° angle. That includes the hub when exactly two edges meet there.
 *
 * Each kind of path (river, road) in a hex has one hub somewhere near the
 * middle, not necessarily the centre. Every edge that kind touches is routed
 * to that hub:
 *   1 edge  → a dead end that stops at the hub
 *   2 edges → a single path that bends through the hub
 *   3+      → the hub is a junction
 *
 * A path never crosses or crowds itself. Separate paths (junction branches,
 * or rivers vs roads) are free to cross.
 *
 * Where a path crosses an edge (how far along it, and at what angle) is seeded
 * from a key both neighbouring hexes share, so the two halves always meet.
 */

/** Distance from the hex centre to an edge midpoint, in px. */
export const HEX_APOTHEM = 35;

/** Lattice steps from the centre to an edge midpoint. */
export const STEPS_TO_EDGE = 6;

/** Length of one lattice step in px. */
export const UNIT = HEX_APOTHEM / STEPS_TO_EDGE;

/** How far (in steps) bends must stay inside the hex border. */
const MARGIN = 0.6;

/** How far (in steps) from the centre a hub may sit. */
const HUB_REACH = 3;

const SQRT3 = Math.sqrt(3);

/** Longest stretch between bends, in steps. Longer than 3 is drawn as several straights. */
const MAX_RUN = 5;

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

export interface Layer {
  routes: Piece[][];
  hub: Point;
  hubIsJunction: boolean;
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

const mod6 = (n: number) => ((n % 6) + 6) % 6;
const add = (a: Ax, b: Ax, k = 1): Ax => ({ q: a.q + b.q * k, r: a.r + b.r * k });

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

/* ---------- edge crossings ---------- */

/**
 * Where a path crosses `edge` and which way it is heading.
 *
 * Both hexes sharing an edge must pass the same `edgeKey`. The offset along
 * the edge is mirrored for edges 3–5 because the neighbour sees the same edge
 * from the other side; the tilt reads the same from both sides.
 * Without a key, the path crosses the midpoint head-on, which always matches.
 */
function crossingFor(edge: number, kind: number, edgeKey?: string): Crossing {
  let offset = 0;
  let tilt = 0;

  if (edgeKey !== undefined) {
    // Off-centre OR angled, never both: an angled line through an off-centre
    // point always aims at a corner on one side. If the neighbouring edge's
    // half of the same path aims at that corner too, it would have to cross itself.
    const rand = mulberry32(hashString(`${edgeKey}:${kind}`));
    const style = rand();
    if (style < 0.35) offset = pick([-1, 1], rand);
    else if (style < 0.7) tilt = pick([-1, 1], rand);
    if (edge >= 3) offset = -offset;
  }

  // Lattice vector running along the edge (perpendicular to its direction).
  const along = add(DIRS[mod6(edge + 1)], DIRS[mod6(edge + 2)]);
  const point = add(add({ q: 0, r: 0 }, DIRS[edge], STEPS_TO_EDGE), along, offset);

  return { edge, point, inward: mod6(edge + tilt + 3), offset, tilt };
}

/* ---------- hub + routing ---------- */

function pickHub(crossings: Crossing[], rand: () => number): Ax {
  const pts = crossings.map((c) => toUnits(c.point));
  const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
  const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;

  for (let i = 0; i < 12; i++) {
    // Pull toward the edges in use, so a path between two adjacent edges
    // cuts across the corner instead of detouring through the middle.
    const s = crossings.length === 1 ? 0.35 + rand() * 0.3 : 0.2 + rand() * 0.4;
    let hub = fromUnits({ x: cx * s, y: cy * s });
    if (rand() < 0.5) hub = add(hub, pick(DIRS, rand));
    if (reach(hub) <= HUB_REACH) return hub;
  }
  return { q: 0, r: 0 };
}

const keyOf = (p: Ax) => `${p.q},${p.r}`;
const same = (a: Ax, b: Ax) => a.q === b.q && a.r === b.r;

/** Lattice steps between two points. */
function dist(a: Ax, b: Ax): number {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

interface SearchOptions {
  /** Points already used by this kind's other routes. */
  avoid: Set<string>;
  /**
   * Keep a one-step gap from everything except the previous point. Without
   * it, strokes on neighbouring lattice lines overlap and read as a crossing.
   */
  clearance: boolean;
  /** How far (in steps) bends must stay inside the hex border. */
  margin: number;
  /** Extra steps allowed beyond the shortest possible route. */
  slack: number;
  /** How strongly the route ignores the direct line (bigger = snakier). */
  wander: number;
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
  // Enter along the crossing direction so the neighbour's half lines up.
  const lead = rand() < 0.35 ? 2 : 1;

  const runs: Run[] = [{ dir: c.inward, len: lead }];
  const points: Ax[] = [];
  const visited = new Set<string>([keyOf(c.point)]);

  /** True if stepping from `prev` to `q` would cross or crowd a path. */
  const blocked = (q: Ax, prev: Ax): boolean => {
    const k = keyOf(q);
    if (visited.has(k) || opts.avoid.has(k)) return true;
    if (!opts.clearance) return false;
    // Branches may bunch up right at a junction.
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

  let p = c.point;
  for (let s = 0; s < lead; s++) {
    const q = add(p, DIRS[c.inward]);
    if (same(q, hub) || blocked(q, p)) return null;
    visited.add(keyOf(q));
    points.push(q);
    p = q;
  }

  const budget = dist(p, hub) + opts.slack;
  const limit = STEPS_TO_EDGE - opts.margin;
  let expansions = 0;
  let arrive = c.inward;

  const dfs = (pos: Ax, dir: number, used: number): boolean => {
    if (++expansions > 1500) return false;
    if (dist(pos, hub) > budget - used) return false;

    const candidates: { dir: number; len: number; score: number }[] = [];
    for (const turn of [-1, 1]) {
      const nd = mod6(dir + turn);
      for (let len = 1; len <= MAX_RUN; len++) {
        const end = add(pos, DIRS[nd], len);
        candidates.push({ dir: nd, len, score: dist(end, hub) + rand() * opts.wander });
      }
    }
    candidates.sort((a, b) => a.score - b.score);

    for (const cand of candidates) {
      const stepped: Ax[] = [];
      let ok = true;
      let reached = false;

      for (let s = 1; s <= cand.len; s++) {
        const prev = s === 1 ? pos : stepped[stepped.length - 1];
        const q = add(pos, DIRS[cand.dir], s);
        if (same(q, hub)) {
          reached =
            s === cand.len &&
            (!opts.arriveDirs || opts.arriveDirs.includes(cand.dir)) &&
            !blocked(q, prev);
          ok = reached;
          if (ok) stepped.push(q);
          break;
        }
        if (reach(q) > limit || blocked(q, prev)) {
          ok = false;
          break;
        }
        stepped.push(q);
      }
      if (!ok) continue;

      runs.push({ dir: cand.dir, len: cand.len });
      points.push(...stepped);
      if (reached) {
        arrive = cand.dir;
        return true;
      }

      stepped.forEach((q) => visited.add(keyOf(q)));
      if (dfs(stepped[stepped.length - 1], cand.dir, used + cand.len)) return true;
      stepped.forEach((q) => visited.delete(keyOf(q)));
      points.length -= stepped.length;
      runs.pop();
    }
    return false;
  };

  return dfs(p, c.inward, 0) ? { runs, points, arrive } : null;
}

type Tier = Omit<SearchOptions, "avoid" | "arriveDirs" | "slack"> & {
  tries: number;
  slack: (rand: () => number) => number;
};

/**
 * Route styles from snakiest to calmest. A layer that doesn't fit is retried
 * at calmer tiers. No tier lets a path cross itself; only the last two let it
 * run alongside itself, and only the last drops the border margin.
 */
const TIERS: Tier[] = [
  { tries: 4, clearance: true, margin: MARGIN, wander: 1.5, slack: (r) => 2 + Math.floor(r() * 4) },
  { tries: 3, clearance: true, margin: MARGIN, wander: 0.3, slack: (r) => Math.floor(r() * 3) },
  { tries: 2, clearance: false, margin: MARGIN, wander: 0.3, slack: () => 4 },
  { tries: 2, clearance: false, margin: 0, wander: 0, slack: () => 10 },
];

/** [tier, use the centre as hub?] for each attempt at a whole layer. */
const LAYER_ATTEMPTS: [number, boolean][] = [
  [0, false], [0, false], [0, false], [0, true],
  [1, false], [1, false], [1, true],
  [2, false], [2, true],
  [3, true], [3, true], [3, true], [3, true], [3, true], [3, true], [3, false], [3, false],
];

function routeToHub(
  c: Crossing,
  hub: Ax,
  rand: () => number,
  avoid: Set<string>,
  tier: Tier,
  arriveDirs?: number[]
): RouteResult | null {
  for (let t = 0; t < tier.tries; t++) {
    const found = searchRoute(c, hub, rand, { ...tier, avoid, arriveDirs, slack: tier.slack(rand) });
    if (found) return found;
  }
  return null;
}

/**
 * Last resort: a fixed route that keeps to this edge's own lane and runs
 * straight into the centre. Lanes never cross and every bend is obtuse.
 */
function spokeRoute(c: Crossing): Run[] {
  const k = c.edge;
  const d = (n: number) => mod6(k + n);
  if (c.offset === 1) return [{ dir: d(3), len: 2 }, { dir: d(4), len: 2 }, { dir: d(3), len: 3 }];
  if (c.offset === -1) return [{ dir: d(3), len: 2 }, { dir: d(2), len: 2 }, { dir: d(3), len: 3 }];
  if (c.tilt === 1) return [{ dir: d(4), len: 1 }, { dir: d(3), len: 1 }, { dir: d(2), len: 1 }, { dir: d(3), len: 4 }];
  if (c.tilt === -1) return [{ dir: d(2), len: 1 }, { dir: d(3), len: 1 }, { dir: d(4), len: 1 }, { dir: d(3), len: 4 }];
  return [{ dir: d(3), len: STEPS_TO_EDGE }];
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

/**
 * Builds every route for one kind of path in one hex.
 * @param edgeKeys one key per edge (0–5), identical in both hexes sharing that edge.
 */
export function buildLayer(
  kind: number,
  edges: number[],
  hexIndex: string | undefined,
  edgeKeys?: (string | undefined)[]
): Layer {
  const rand = mulberry32(hashString(`${hexIndex ?? ""}:${kind}`));
  const crossings = edges.map((e) => crossingFor(e, kind, edgeKeys?.[e]));
  const centre = { q: 0, r: 0 };

  for (let attempt = 0; attempt < LAYER_ATTEMPTS.length; attempt++) {
    const [tierIndex, useCentre] = LAYER_ATTEMPTS[attempt];
    const tier = TIERS[tierIndex];
    const hub = useCentre ? centre : pickHub(crossings, rand);

    // Route in a different order each attempt; whoever goes first has the most room.
    const order = crossings.map((_, i) => i);
    if (attempt > 0) {
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
    }

    // With exactly two edges, both routes are halves of one path, so they
    // keep clear of each other. Otherwise each branch is its own path and
    // branches are free to cross.
    const linked = crossings.length === 2;
    const avoid = new Set<string>(linked ? crossings.map((c) => keyOf(c.point)) : []);
    const routes: Run[][] = [];
    let firstArrive = 0;
    let ok = true;

    for (let n = 0; n < order.length; n++) {
      const i = order[n];
      if (linked) avoid.delete(keyOf(crossings[i].point));

      // With exactly two edges the hub is itself a bend in one continuous
      // path, so the second route must arrive at an angle that keeps it obtuse.
      const arriveDirs =
        crossings.length === 2 && n === 1
          ? [3, 2, 4].map((t) => mod6(firstArrive + t))
          : undefined;

      const found = routeToHub(crossings[i], hub, rand, avoid, tier, arriveDirs);
      if (!found) {
        ok = false;
        break;
      }

      if (n === 0) firstArrive = found.arrive;
      if (linked) {
        avoid.add(keyOf(crossings[i].point));
        found.points.forEach((p) => {
          if (!same(p, hub)) avoid.add(keyOf(p));
        });
      }
      routes[i] = found.runs;
    }

    if (ok) {
      return {
        routes: routes.map((runs, i) => layoutRuns(runs, toPx(crossings[i].point))),
        hub: toPx(hub),
        hubIsJunction: edges.length >= 3,
      };
    }
  }

  return {
    routes: crossings.map((c) => layoutRuns(spokeRoute(c), toPx(c.point))),
    hub: toPx(centre),
    hubIsJunction: edges.length >= 3,
  };
}