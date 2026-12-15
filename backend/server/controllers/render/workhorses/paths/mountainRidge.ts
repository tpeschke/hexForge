/**
 * Plan mountain ridges across the whole map.
 *
 * Goal: one main spine through each mountain cluster, with rare small breaks,
 * and spur branches off that spine — not a dense mesh of every adjacency.
 */
import HexInfo from "@hexforge/common/interfaces/hex";
import { MOUNTAINS } from "@hexforge/common/interfaces/hexInnards/terrain";
import { hexEdgeNeighborIndices } from "./hexEdgeKeys";

type HexGround = Pick<HexInfo, "groundCover">;

interface RidgeEdge {
  a: number;
  b: number;
  edgeA: number;
  edgeB: number;
}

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

function shuffled<T>(items: readonly T[], rand: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function edgeId(e: RidgeEdge): string {
  return e.a < e.b ? `${e.a}|${e.b}` : `${e.b}|${e.a}`;
}

function applyEdge(facings: number[][], e: RidgeEdge) {
  facings[e.a][e.edgeA] = 1;
  facings[e.b][e.edgeB] = 1;
}

/** Two BFS passes to get the diameter path of an undirected tree. */
function treeDiameter(
  nodes: number[],
  adj: Map<number, { to: number; edge: RidgeEdge }[]>
): RidgeEdge[] {
  if (nodes.length <= 1) return [];

  const farthest = (start: number) => {
    const prev = new Map<number, { node: number; edge: RidgeEdge } | null>();
    const q = [start];
    prev.set(start, null);
    let last = start;
    for (let i = 0; i < q.length; i++) {
      const cur = q[i];
      last = cur;
      for (const next of adj.get(cur) ?? []) {
        if (prev.has(next.to)) continue;
        prev.set(next.to, { node: cur, edge: next.edge });
        q.push(next.to);
      }
    }
    return { last, prev };
  };

  const { last: endA } = farthest(nodes[0]);
  const { last: endB, prev } = farthest(endA);

  const path: RidgeEdge[] = [];
  let cur: number | null = endB;
  while (cur !== null) {
    const step = prev.get(cur);
    if (!step) break;
    path.push(step.edge);
    cur = step.node;
  }
  return path;
}

function planComponent(
  nodes: number[],
  edges: RidgeEdge[],
  rand: () => number,
  facings: number[][]
) {
  if (nodes.length <= 1 || edges.length === 0) return;

  const byNode = new Map<number, RidgeEdge[]>();
  for (const n of nodes) byNode.set(n, []);
  for (const e of edges) {
    byNode.get(e.a)!.push(e);
    byNode.get(e.b)!.push(e);
  }

  // DFS spanning tree — path-like spine with side branches as spurs.
  const start = nodes[Math.floor(rand() * nodes.length)];
  const tree: RidgeEdge[] = [];
  const visited = new Set<number>([start]);
  const dfs = (u: number) => {
    for (const e of shuffled(byNode.get(u) ?? [], rand)) {
      const v = e.a === u ? e.b : e.a;
      if (visited.has(v)) continue;
      visited.add(v);
      tree.push(e);
      dfs(v);
    }
  };
  dfs(start);

  const adj = new Map<number, { to: number; edge: RidgeEdge }[]>();
  for (const n of nodes) adj.set(n, []);
  for (const e of tree) {
    adj.get(e.a)!.push({ to: e.b, edge: e });
    adj.get(e.b)!.push({ to: e.a, edge: e });
  }

  const spine = treeDiameter(
    nodes.filter((n) => visited.has(n)),
    adj
  );
  const spineIds = new Set(spine.map(edgeId));

  // At most one small break: drop a single mid-spine edge on long ridges.
  // Never break short spines, and never cut more than once (keeps gaps tiny).
  let breakId: string | null = null;
  if (spine.length >= 6 && rand() < 0.55) {
    const lo = Math.max(1, Math.floor(spine.length * 0.3));
    const hi = Math.min(spine.length - 2, Math.ceil(spine.length * 0.7));
    const pick = lo + Math.floor(rand() * Math.max(1, hi - lo + 1));
    breakId = edgeId(spine[Math.min(pick, spine.length - 1)]);
  }

  for (const e of tree) {
    if (breakId && edgeId(e) === breakId) continue;
    applyEdge(facings, e);
  }

  // Extra spur stubs: spine hexes that still have an unused mountain neighbour
  // get a short side branch (one hop). Caps keep the ridge from turning into a mesh.
  const spineNodes = new Set<number>();
  for (const e of spine) {
    spineNodes.add(e.a);
    spineNodes.add(e.b);
  }
  if (spineNodes.size === 0 && tree.length === 1) {
    spineNodes.add(tree[0].a);
    spineNodes.add(tree[0].b);
  }

  const degree = (i: number) => facings[i].reduce((n, v) => n + (v ? 1 : 0), 0);
  const spurBudget = new Map<number, number>();

  for (const e of shuffled(edges, rand)) {
    const aOn = spineNodes.has(e.a);
    const bOn = spineNodes.has(e.b);
    if (aOn === bOn) continue; // need exactly one end on the spine
    if (spineIds.has(edgeId(e))) continue;
    if (facings[e.a][e.edgeA] || facings[e.b][e.edgeB]) continue;

    const spineNode = aOn ? e.a : e.b;
    const spurTip = aOn ? e.b : e.a;
    // Spur tip should be a dead-end (or nearly), not another busy junction.
    if (degree(spurTip) > 1) continue;
    if (degree(spineNode) >= 3) continue;

    const used = spurBudget.get(spineNode) ?? 0;
    if (used >= 2) continue;
    if (rand() < 0.35) continue;

    spurBudget.set(spineNode, used + 1);
    applyEdge(facings, e);
  }
}

/**
 * Facings for every hex: mountains get a sparse ridge spine; other hexes stay
 * all zeros. Safe to call once per render and index by hex index.
 */
export function planMountainRidges(
  hexes: readonly HexGround[],
  hexesPerRow: number,
  seed: string | number
): number[][] {
  const facings = hexes.map(() => [0, 0, 0, 0, 0, 0]);
  const mountains: number[] = [];
  for (let i = 0; i < hexes.length; i++) {
    if (hexes[i].groundCover.background === MOUNTAINS) mountains.push(i);
  }
  if (mountains.length === 0) return facings;

  const mountainSet = new Set(mountains);
  const edges: RidgeEdge[] = [];

  for (const i of mountains) {
    const neighbours = hexEdgeNeighborIndices(i, hexesPerRow, hexes.length);
    neighbours.forEach((n, edgeA) => {
      if (n === null || n < i || !mountainSet.has(n)) return;
      const back = hexEdgeNeighborIndices(n, hexesPerRow, hexes.length);
      const edgeB = back.indexOf(i);
      if (edgeB < 0) return;
      edges.push({ a: i, b: n, edgeA, edgeB });
    });
  }

  const adj = new Map<number, number[]>();
  for (const i of mountains) adj.set(i, []);
  for (const e of edges) {
    adj.get(e.a)!.push(e.b);
    adj.get(e.b)!.push(e.a);
  }

  const seen = new Set<number>();
  for (const start of mountains) {
    if (seen.has(start)) continue;
    const component: number[] = [];
    const stack = [start];
    seen.add(start);
    while (stack.length) {
      const cur = stack.pop()!;
      component.push(cur);
      for (const n of adj.get(cur) ?? []) {
        if (seen.has(n)) continue;
        seen.add(n);
        stack.push(n);
      }
    }

    const componentSet = new Set(component);
    const componentEdges = edges.filter((e) => componentSet.has(e.a) && componentSet.has(e.b));
    const rand = mulberry32(hashString(`${seed}:ridge:${Math.min(...component)}`));
    planComponent(component, componentEdges, rand, facings);
  }

  return facings;
}
