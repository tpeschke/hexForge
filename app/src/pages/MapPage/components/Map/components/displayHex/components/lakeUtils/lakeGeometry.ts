import HexInfo from "@hexforge/common/interfaces/hex";
import {
    DEFAULT_COASTLINE,
    resolveFacingRoughness,
    type CoastlineRoughness,
} from "@hexforge/common/interfaces/hexInnards/coastline";
import { STRAIGHT_LENGTH, type Layer } from "@hexforge/common/interfaces/render/pathTypes";
import { hexEdgeNeighborIndices } from "@hexforge/common/utilities/hexGrid";
import {
    islandCoastParams,
    lakeCoastParams,
    resolveCoastline,
} from "@hexforge/common/utilities/coastlineParams";
import {
    buildLakes as buildLakeLoops,
    center as lakeAxialCenter,
    toPath,
    type CoastState,
} from "./lake";

// Flat-top hex: corners at (±HEX_W, 0) and (±HEX_W/2, ±HEX_H)
export const HEX_W = 36;
export const HEX_H = 31;

type Pt = [number, number];
type Edge = { a: Pt; b: Pt };
/**
 * Shore segment with painter-controlled roughness (1–10).
 * `outwardRoom` / `waterReach` let high-roughness coasts spill past the hex
 * edge and stretch fjords toward nearby water.
 */
export type ShoreEdge = Edge & {
    roughness: CoastlineRoughness;
    /** How far water may spill past this edge into neighbouring hexes (px). */
    outwardRoom: number;
    /** 0–1: more nearby water → longer fjords. */
    waterReach: number;
};

export interface CenterOffset {
    dx: number;
    dy: number;
}

/** Single-hex island carved inside a water hex. */
export interface LakeIsland {
    center: Pt;
    roughness: CoastlineRoughness;
}

/** One path-linked island-chain component, filled as a solid landmass. */
export interface IslandMass {
    /** Hex centers (lake-relative), used for satellites. */
    centers: Pt[];
    /** Per-hex island coastline roughness, parallel to `centers`. */
    roughness: CoastlineRoughness[];
    /** Hex polygons in this mass (lake-relative). */
    polys: Pt[][];
    /**
     * Outer edges that don't face another linked hex in this mass.
     * Land insets from these so water remains around the blob; unlinked
     * neighbouring masses keep a gap.
     */
    shoreEdges: ShoreEdge[];
    /**
     * Shore edges that face another island-chain hex not in this mass.
     * Kept as a hard water corridor so warp/blur can't fuse adjacent strokes.
     */
    gapEdges: Edge[];
    /**
     * Shore edges that face land (or map void) — not another lake hex.
     * Need a hard water ring so the island doesn't fuse into neighbouring land.
     */
    landEdges: Edge[];
}

export interface Lake {
    id: number;
    hexIds: number[];
    x: number; y: number;
    w: number; h: number;
    polys: Pt[][];
    marshPolys: Pt[][];
    /** Single-hex islands carved inside water hexes. */
    islands: LakeIsland[];
    /** Path-linked island-chain components (solid filled landmasses). */
    islandMasses: IslandMass[];
    /**
     * Path-linked archipelago strokes: same linking as Large Island, but
     * carved as 3 or 5 distinct islets per hex (may cross linked hex borders).
     */
    archipelagos: IslandMass[];
    shoreEdges: ShoreEdge[]; // edges that touch land
    openEdges: Edge[];     // edges on the map boundary: water continues past these
    spines: Edge[];
    /** Axial water, coast states, and the shift from outline pixels into this lake box. */
    outline: LakeOutline;
}

export interface LakeOutline {
    water: [number, number][];
    /** Coast state for each land-facing edge, keyed `q,r,edge`. */
    coast: Record<string, CoastState>;
    /** River polylines in the outline algorithm's pixel space. */
    rivers: [number, number][][];
    /** lake-local = outline pixel + shift. */
    shiftX: number;
    shiftY: number;
}

function islandRoughnessOf(hex: HexInfo | undefined): CoastlineRoughness {
    return resolveCoastline(hex?.groundCover.islandCoastline);
}

function facingRoughnessOf(
    hex: HexInfo | undefined,
    facing: number
): CoastlineRoughness {
    const facings = hex?.groundCover.coastlineFacings;
    if (!facings) return DEFAULT_COASTLINE;
    return resolveFacingRoughness(facings[facing]);
}

// Where DisplayHex places a hex (same math as DisplayHexBlur)
export function hexOrigin(index: number, hexesPerRow: number): Pt {
    const row = Math.floor(index / hexesPerRow);
    const isOddRow = Math.ceil((index + 1) / hexesPerRow) % 2;
    const left = (index % hexesPerRow) * 108 + (!isOddRow ? 13 : -41);
    const top = row * 31 - 35;
    return [left, top];
}

/**
 * Flat-top hex corners clockwise from east (right).
 * Poly edge `e` (corner e → e+1) faces neighbour direction `(e + 2) % 6`
 * in the 0=up clockwise neighbour order used by `hexEdgeNeighborIndices`.
 */
function corners([cx, cy]: Pt): Pt[] {
    return [
        [cx + HEX_W, cy],
        [cx + HEX_W / 2, cy + HEX_H],
        [cx - HEX_W / 2, cy + HEX_H],
        [cx - HEX_W, cy],
        [cx - HEX_W / 2, cy - HEX_H],
        [cx + HEX_W / 2, cy - HEX_H],
    ];
}

/** Neighbour direction for poly edge `e` (see `corners` above). */
const polyEdgeNeighbor = (e: number) => (e + 2) % 6;

/**
 * Offset row/col → axial. Odd rows are shifted right.
 * Matches flat-top centres: +1 col on a row is axial (+2, -1).
 */
export function hexAxial(index: number, hexesPerRow: number): [number, number] {
    const row = Math.floor(index / hexesPerRow);
    const col = index % hexesPerRow;
    return [2 * col + (row & 1), Math.floor(row / 2) - col];
}

/** Painted roughness 1 / 5 / 10 → the outline states the shore algorithm expects. */
export function coastStateOf(roughness: number): CoastState {
    if (roughness <= 1) return "smooth";
    if (roughness >= 10) return "jagged";
    return "mid";
}

function riverLinesInOutlineSpace(
    allHexes: HexInfo[],
    hexesPerRow: number,
    offset: CenterOffset,
    lakeX: number,
    lakeY: number,
    shiftX: number,
    shiftY: number,
    pad: number,
    boxW: number,
    boxH: number,
): [number, number][][] {
    const lines: [number, number][][] = [];
    for (const hex of allHexes) {
        const layers = (hex as HexInfo & { paths?: { rivers?: Layer[] } }).paths?.rivers;
        if (!layers?.length) continue;
        const [ox, oy] = hexOrigin(hex.index, hexesPerRow);
        const cx = ox + offset.dx, cy = oy + offset.dy;
        for (const layer of layers) {
            for (const route of [...layer.routes, ...(layer.spurs ?? [])]) {
                const pts: [number, number][] = [];
                for (const piece of route) {
                    if (piece.kind !== "straight") continue;
                    const rad = (piece.angle * Math.PI) / 180;
                    const dir = { x: Math.sin(rad), y: -Math.cos(rad) };
                    if (pts.length === 0) {
                        pts.push([
                            piece.x - dir.x * 0 + cx - lakeX - shiftX,
                            piece.y - dir.y * 0 + cy - lakeY - shiftY,
                        ]);
                    }
                    const length = STRAIGHT_LENGTH[piece.size];
                    pts.push([
                        piece.x + dir.x * length + cx - lakeX - shiftX,
                        piece.y + dir.y * length + cy - lakeY - shiftY,
                    ]);
                }
                if (pts.length < 2) continue;
                const near = pts.some(([x, y]) =>
                    x >= -pad && y >= -pad && x <= boxW + pad && y <= boxH + pad
                );
                if (near) lines.push(pts);
            }
        }
    }
    return lines;
}

const edgeKey = (a: Pt, b: Pt) => `${Math.round(a[0] + b[0])},${Math.round(a[1] + b[1])}`;

const outlineCache = new WeakMap<Lake, { seed: number; loops: Pt[][]; path: string; grid: Float32Array; gw: number; gh: number }>();

/** Even-odd scanline fill of the outline loops. */
function fillLoops(loops: Pt[][], gw: number, gh: number) {
    const inside = new Uint8Array(gw * gh);
    const xs: number[] = [];
    for (let j = 0; j < gh; j++) {
        const y = j + 0.5;
        xs.length = 0;
        for (const loop of loops) {
            for (let i = 0, k = loop.length - 1; i < loop.length; k = i++) {
                const [x1, y1] = loop[k], [x2, y2] = loop[i];
                if ((y1 > y) === (y2 > y)) continue;
                xs.push(x1 + (y - y1) * (x2 - x1) / (y2 - y1));
            }
        }
        xs.sort((a, b) => a - b);
        for (let n = 0; n + 1 < xs.length; n += 2) {
            const x0 = Math.max(0, Math.ceil(xs[n] - 0.5));
            const x1 = Math.min(gw - 1, Math.floor(xs[n + 1] - 0.5));
            for (let i = x0; i <= x1; i++) inside[j * gw + i] = 1;
        }
    }
    return inside;
}

/** Chamfer distance to the shore, in pixels. */
function shoreDistance(inside: Uint8Array, gw: number, gh: number) {
    const dist = new Float32Array(gw * gh);
    const far = gw + gh;
    for (let k = 0; k < dist.length; k++) dist[k] = far;
    for (let j = 0; j < gh; j++) {
        for (let i = 0; i < gw; i++) {
            const k = j * gw + i;
            const wet = inside[k];
            const edge =
                (i > 0 && inside[k - 1] !== wet) ||
                (i + 1 < gw && inside[k + 1] !== wet) ||
                (j > 0 && inside[k - gw] !== wet) ||
                (j + 1 < gh && inside[k + gw] !== wet) ||
                i === 0 || j === 0 || i === gw - 1 || j === gh - 1;
            if (edge) dist[k] = 0.5;
        }
    }
    const step = (k: number, nk: number, cost: number) => {
        const v = dist[nk] + cost;
        if (v < dist[k]) dist[k] = v;
    };
    for (let j = 0; j < gh; j++) {
        for (let i = 0; i < gw; i++) {
            const k = j * gw + i;
            if (i > 0) step(k, k - 1, 1);
            if (j > 0) step(k, k - gw, 1);
            if (i > 0 && j > 0) step(k, k - gw - 1, Math.SQRT2);
            if (i + 1 < gw && j > 0) step(k, k - gw + 1, Math.SQRT2);
        }
    }
    for (let j = gh - 1; j >= 0; j--) {
        for (let i = gw - 1; i >= 0; i--) {
            const k = j * gw + i;
            if (i + 1 < gw) step(k, k + 1, 1);
            if (j + 1 < gh) step(k, k + gw, 1);
            if (i + 1 < gw && j + 1 < gh) step(k, k + gw + 1, Math.SQRT2);
            if (i > 0 && j + 1 < gh) step(k, k + gw - 1, Math.SQRT2);
        }
    }
    return dist;
}

/** Outline loops in lake-local pixels, cached until the lake object or seed changes. */
export function lakeOutline(lake: Lake, seed: number) {
    const hit = outlineCache.get(lake);
    if (hit && hit.seed === seed) return hit;
    const src = lake.outline ?? { water: [], coast: {}, rivers: [], shiftX: 0, shiftY: 0 };
    const loops = (src.water.length
        ? buildLakeLoops(
            src.water,
            (q, r, edge) => src.coast[`${q},${r},${edge}`] ?? "mid",
            { R: HEX_W, seed, rivers: src.rivers },
        )
        : []
    ).map(loop => loop.map(([x, y]) => [x + src.shiftX, y + src.shiftY] as Pt));
    const path = toPath(loops);
    const gw = Math.ceil(lake.w) + 1, gh = Math.ceil(lake.h) + 1;
    const grid = new Float32Array(gw * gh);
    if (loops.length > 0) {
        const inside = fillLoops(loops, gw, gh);
        const dist = shoreDistance(inside, gw, gh);
        for (let k = 0; k < grid.length; k++) grid[k] = inside[k] ? dist[k] : -dist[k];
    } else {
        grid.fill(-1e6);
    }
    const built = { seed, loops, path, grid, gw, gh };
    outlineCache.set(lake, built);
    return built;
}

/**
 * Longer fjords when a shore sits near other water (lateral arms / wrap-around).
 * `waterReach` scales cut length; `outwardRoom` caps spill into neighbouring hexes.
 */
function shoreWaterMetrics(
    edge: Edge,
    waterCenters: Pt[],
    roughness: CoastlineRoughness
): { outwardRoom: number; waterReach: number } {
    const local = lakeCoastParams(roughness);
    const mid: Pt = [(edge.a[0] + edge.b[0]) / 2, (edge.a[1] + edge.b[1]) / 2];
    let near = 0;
    let closestOther = Infinity;
    for (const c of waterCenters) {
        const dist = Math.hypot(c[0] - mid[0], c[1] - mid[1]);
        if (dist < HEX_W * 2.2) near++;
        // Skip the owning hex (center sits ~HEX_H from the edge midpoint).
        if (dist > HEX_H * 0.55) closestOther = Math.min(closestOther, dist);
    }
    const waterReach = Math.min(
        1,
        0.35 +
            (near >= 2 ? 0.45 : near >= 1 ? 0.2 : 0) +
            (Number.isFinite(closestOther) && closestOther < HEX_W * 2.5
                ? 0.35 * (1 - closestOther / (HEX_W * 2.5))
                : 0)
    );
    const outwardRoom = local.creepOut * (0.75 + 0.9 * waterReach);
    return { outwardRoom, waterReach };
}

/**
 * `waterHexes` holds every water AND marsh hex (marsh is detected from the background).
 * `allHexes` is every hex in the map, used to find which edges sit on the map boundary.
 */
export function buildLakes(
    waterHexes: HexInfo[],
    hexesPerRow: number,
    offset: CenterOffset,
    allHexes: HexInfo[]
): Lake[] {
    const marshIds = new Set(
        waterHexes.filter(h => h.groundCover.background === ("marsh" as any)).map(h => h.index)
    );
    const islandIds = new Set(
        waterHexes
            .filter(h => h.groundCover.background === "water" && h.groundCover.subtype === "island")
            .map(h => h.index)
    );
    const islandChainIds = new Set(
        waterHexes
            .filter(h => h.groundCover.background === "water" && h.groundCover.subtype === "islands")
            .map(h => h.index)
    );
    const archipelagoIds = new Set(
        waterHexes
            .filter(h => h.groundCover.background === "water" && h.groundCover.subtype === "archipelago")
            .map(h => h.index)
    );
    // Any path-linked land-in-water hex — used so Large Island vs Archipelago
    // strokes keep a water corridor when they sit next to each other.
    const linkedLandIds = new Set([...islandChainIds, ...archipelagoIds]);
    const hexByIndex = new Map(allHexes.map(h => [h.index, h]));

    const centerOf = (i: number): Pt => {
        const [ox, oy] = hexOrigin(i, hexesPerRow);
        return [ox + offset.dx, oy + offset.dy];
    };

    // Every hex center on the map, bucketed so "is there a hex at (x, y)?" is cheap
    const BUCKET = 20;
    const buckets = new Map<string, Pt[]>();
    for (const h of allHexes) {
        const c = centerOf(h.index);
        const key = `${Math.floor(c[0] / BUCKET)},${Math.floor(c[1] / BUCKET)}`;
        const list = buckets.get(key);
        if (list) list.push(c);
        else buckets.set(key, [c]);
    }
    const hexExistsAt = (x: number, y: number) => {
        const bx = Math.floor(x / BUCKET), by = Math.floor(y / BUCKET);
        for (let i = -1; i <= 1; i++) {
            for (let j = -1; j <= 1; j++) {
                const list = buckets.get(`${bx + i},${by + j}`);
                if (list && list.some(c => Math.hypot(c[0] - x, c[1] - y) < 8)) return true;
            }
        }
        return false;
    };

    // 1. Union-find: hexes that share an edge belong to the same lake
    const parent = new Map<number, number>();
    const find = (i: number): number => {
        while (parent.get(i) !== i) {
            parent.set(i, parent.get(parent.get(i)!)!);
            i = parent.get(i)!;
        }
        return i;
    };
    waterHexes.forEach(h => parent.set(h.index, h.index));

    const polys = new Map<number, Pt[]>();
    const centers = new Map<number, Pt>();
    const links: [number, number][] = [];
    const owners = new Map<string, number>();
    for (const hex of waterHexes) {
        const center = centerOf(hex.index);
        const poly = corners(center);
        polys.set(hex.index, poly);
        centers.set(hex.index, center);
        for (let i = 0; i < 6; i++) {
            const key = edgeKey(poly[i], poly[(i + 1) % 6]);
            const other = owners.get(key);
            if (other === undefined) owners.set(key, hex.index);
            else {
                parent.set(find(hex.index), find(other));
                links.push([other, hex.index]);
            }
        }
    }

    // 2. Collect each lake's hexes
    const groups = new Map<number, number[]>();
    for (const hex of waterHexes) {
        const root = find(hex.index);
        groups.set(root, [...(groups.get(root) ?? []), hex.index]);
    }

    // 3. Per lake: bounding box + shoreline + open (map boundary) edges + spines
    return [...groups.values()].map((ids) => {
        const idSet = new Set(ids);
        const allPts = ids.flatMap(i => polys.get(i)!);
        // Pad so fjords and bays can reach into surrounding land hexes.
        const creepPad = Math.ceil(HEX_W * 2.2);
        const x = Math.floor(Math.min(...allPts.map(p => p[0]))) - creepPad;
        const y = Math.floor(Math.min(...allPts.map(p => p[1]))) - creepPad;
        const w = Math.ceil(Math.max(...allPts.map(p => p[0]))) + creepPad - x;
        const h = Math.ceil(Math.max(...allPts.map(p => p[1]))) + creepPad - y;
        const rel = (p: Pt): Pt => [p[0] - x, p[1] - y];

        // Isolated ponds (no neighbouring water) should stay a centred inset blob.
        // Open edges drag water to the map void — correct for multi-hex lakes that
        // meet the border, but it stretches a lone border hex into a long smear.
        const isolated = ids.length === 1;

        const edgeCount = new Map<string, {
            e: Edge;
            n: number;
            open: boolean;
            hexIndex: number;
            facing: number;
        }>();
        for (const i of ids) {
            const poly = polys.get(i)!;
            const c = centers.get(i)!;
            for (let k = 0; k < 6; k++) {
                const pa = poly[k], pb = poly[(k + 1) % 6];
                const a = rel(pa), b = rel(pb);
                const key = edgeKey(a, b);
                const found = edgeCount.get(key);
                if (found) found.n++;
                else {
                    // The neighbor across this edge is centered at the mirror of our center
                    const nx = pa[0] + pb[0] - c[0];
                    const ny = pa[1] + pb[1] - c[1];
                    const open = !isolated && !hexExistsAt(nx, ny);
                    edgeCount.set(key, {
                        e: { a, b },
                        n: 1,
                        open,
                        hexIndex: i,
                        facing: polyEdgeNeighbor(k),
                    });
                }
            }
        }

        const spines: Edge[] = links
            .filter(([a, b]) => idSet.has(a) && idSet.has(b))
            .map(([a, b]) => ({ a: rel(centers.get(a)!), b: rel(centers.get(b)!) }));

        /**
         * Collect path-linked components for a subtype set (`islands` or
         * `archipelago`). Only join across painted edge facings.
         */
        const collectLinkedMasses = (memberIds: Set<number>): IslandMass[] => {
            const inLake = ids.filter(i => memberIds.has(i));
            const linked = new Map<number, Set<number>>();
            for (const i of inLake) linked.set(i, new Set());
            for (const i of inLake) {
                const facings = hexByIndex.get(i)?.groundCover.paths?.islands ?? [];
                const neighbours = hexEdgeNeighborIndices(i, hexesPerRow, allHexes.length);
                neighbours.forEach((n, edge) => {
                    if (n === null || !memberIds.has(n) || !idSet.has(n)) return;
                    if (!facings[edge]) return;
                    const back = hexEdgeNeighborIndices(n, hexesPerRow, allHexes.length).indexOf(i);
                    const otherFacings = hexByIndex.get(n)?.groundCover.paths?.islands ?? [];
                    if (back < 0 || !otherFacings[back]) return;
                    linked.get(i)!.add(n);
                    linked.get(n)!.add(i);
                });
            }

            const masses: IslandMass[] = [];
            const seen = new Set<number>();
            for (const start of inLake) {
                if (seen.has(start)) continue;
                const component: number[] = [];
                const stack = [start];
                seen.add(start);
                while (stack.length) {
                    const cur = stack.pop()!;
                    component.push(cur);
                    for (const n of linked.get(cur) ?? []) {
                        if (seen.has(n)) continue;
                        seen.add(n);
                        stack.push(n);
                    }
                }

                const componentSet = new Set(component);
                const shore: ShoreEdge[] = [];
                const gaps: Edge[] = [];
                const landFacing: Edge[] = [];
                for (const i of component) {
                    const poly = polys.get(i)!;
                    const neighbours = hexEdgeNeighborIndices(i, hexesPerRow, allHexes.length);
                    const hexRough = islandRoughnessOf(hexByIndex.get(i));
                    for (let e = 0; e < 6; e++) {
                        const n = neighbours[polyEdgeNeighbor(e)];
                        // Shared edge with a linked sibling is interior.
                        if (n !== null && componentSet.has(n) && linked.get(i)!.has(n)) continue;
                        const edge = {
                            a: rel(poly[e]),
                            b: rel(poly[(e + 1) % 6]),
                        };
                        shore.push({
                            ...edge,
                            roughness: hexRough,
                            outwardRoom: 0,
                            waterReach: 0.5,
                        });
                        // Facing another path-linked land stroke that isn't this
                        // component → keep a water corridor (incl. Large Island
                        // vs Archipelago).
                        if (n !== null && linkedLandIds.has(n) && !componentSet.has(n)) {
                            gaps.push(edge);
                        }
                        // Not in this lake at all (true land / map void).
                        if (n === null || !idSet.has(n)) {
                            landFacing.push(edge);
                        }
                    }
                }

                masses.push({
                    centers: component.map(i => rel(centers.get(i)!)),
                    roughness: component.map(i => islandRoughnessOf(hexByIndex.get(i))),
                    polys: component.map(i => polys.get(i)!.map(rel)),
                    shoreEdges: shore,
                    gapEdges: gaps,
                    landEdges: landFacing,
                });
            }
            return masses;
        };

        // Large Island: fill each component as a solid landmass.
        const islandMasses = collectLinkedMasses(islandChainIds);
        // Archipelago: same linking; carved as random multi-islands (may cross hexes).
        const archipelagos = collectLinkedMasses(archipelagoIds);

        const boundary = [...edgeCount.values()].filter(v => v.n === 1);
        const anchor = Math.min(...ids);
        const [aq, ar] = hexAxial(anchor, hexesPerRow);
        const anchorCenter = centers.get(anchor)!;
        const [codeX, codeY] = lakeAxialCenter(aq, ar, HEX_W);
        const shiftX = anchorCenter[0] - x - codeX;
        const shiftY = anchorCenter[1] - y - codeY;
        const waterAxial = ids.map(i => hexAxial(i, hexesPerRow));
        const coast: Record<string, CoastState> = {};
        for (const i of ids) {
            const [q, r] = hexAxial(i, hexesPerRow);
            const neighbours = hexEdgeNeighborIndices(i, hexesPerRow, allHexes.length);
            for (let edge = 0; edge < 6; edge++) {
                const facing = polyEdgeNeighbor(edge);
                const n = neighbours[facing];
                if (n !== null && idSet.has(n)) continue;
                coast[`${q},${r},${edge}`] = coastStateOf(
                    facingRoughnessOf(hexByIndex.get(i), facing)
                );
            }
        }

        return {
            id: anchor,
            hexIds: ids,
            x, y, w, h,
            polys: ids.map(i => polys.get(i)!.map(rel)),
            marshPolys: ids.filter(i => marshIds.has(i)).map(i => polys.get(i)!.map(rel)),
            islands: ids.filter(i => islandIds.has(i)).map(i => ({
                center: rel(centers.get(i)!),
                roughness: islandRoughnessOf(hexByIndex.get(i)),
            })),
            islandMasses,
            archipelagos,
            shoreEdges: (() => {
                const waterCenters = ids.map(i => rel(centers.get(i)!));
                return boundary.filter(v => !v.open).map(v => {
                    const roughness = facingRoughnessOf(
                        hexByIndex.get(v.hexIndex),
                        v.facing
                    );
                    const { outwardRoom, waterReach } = shoreWaterMetrics(
                        v.e,
                        waterCenters,
                        roughness
                    );
                    return {
                        ...v.e,
                        roughness,
                        outwardRoom,
                        waterReach,
                    };
                });
            })(),
            openEdges: boundary.filter(v => v.open).map(v => v.e),
            spines,
            outline: {
                water: waterAxial,
                coast,
                rivers: riverLinesInOutlineSpace(
                    allHexes, hexesPerRow, offset, x, y, shiftX, shiftY, creepPad, w, h
                ),
                shiftX,
                shiftY,
            },
        };
    });
}

// ---------- seeded noise (same seed = same lake every render) ----------
export function hash(x: number, y: number, seed: number) {
    let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function valueNoise(x: number, y: number, seed: number) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi, seed), b = hash(xi + 1, yi, seed);
    const c = hash(xi, yi + 1, seed), d = hash(xi + 1, yi + 1, seed);
    const top = a + (b - a) * u, bot = c + (d - c) * u;
    return top + (bot - top) * v;
}

export function fbm(x: number, y: number, seed: number) {
    let sum = 0, amp = 0.5, freq = 1;
    for (let i = 0; i < 4; i++) {
        sum += amp * (valueNoise(x * freq, y * freq, seed + i * 101) * 2 - 1);
        amp *= 0.5; freq *= 2;
    }
    return sum;
}

function inPoly(px: number, py: number, poly: Pt[]) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, yi] = poly[i], [xj, yj] = poly[j];
        if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
}

function distToSeg(px: number, py: number, { a, b }: Edge) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(px - (a[0] + t * dx), py - (a[1] + t * dy));
}

export interface LakeShapeOptions {
    inset?: number;         // minimum gap between the water and the land
    wobble?: number;        // how irregular the shore is
    noiseScale?: number;    // bigger = smaller, busier bays
    channelRadius?: number; // half-width of the channel between connected hexes
    channelWobble?: number; // how much that width varies along its length
    blend?: number;         // how softly the channel merges into the blobs
    smoothRadius?: number;  // how much sticking-out parts are rounded off (px)
    smoothChance?: number;  // 0..1: how much of the shoreline gets smoothed
    seed?: number;          // changes the shape; same seed = same lake
    islandRadius?: number;  // base radius of the main in-hex island (keep under HEX_W)
    islandWobble?: number;  // shoreline noise on island edges
    /** Base water margin from an island-mass exterior edge (warped heavily). */
    islandMassInset?: number;
    /** Domain-warp strength for large-island coastlines (px). */
    islandMassWarp?: number;
    /** Blur radius used to kill leftover hex-edge look on large islands. */
    islandMassBlur?: number;
    /** Hard water corridor width on edges facing another unlinked island stroke. */
    islandMassGap?: number;
    /**
     * Hard water margin on edges facing land / map void. Keeps Large Islands
     * bordered by water when they aren't surrounded by water hexes.
     */
    islandMassLandMargin?: number;
}

/** One land blob used to carve an island (or a satellite) out of water. */
interface IslandBlob {
    cx: number;
    cy: number;
    r0: number;       // mean radius
    sx: number;       // elliptical stretch on x (after rotation)
    sy: number;       // elliptical stretch on y
    angle: number;    // rotation of the ellipse
    a1: number;       // 1st harmonic amplitude (lobes / bias)
    a2: number;       // 2nd harmonic
    a3: number;       // 3rd harmonic
    p1: number;
    p2: number;
    p3: number;
    noiseAmp: number; // extra angular noise
    shore: number;    // along-shore wobble in px
    seed: number;
}


// One box-blur pass in each direction (edges clamp)
function boxBlur(src: Float32Array, w: number, h: number, r: number) {
    const tmp = new Float32Array(src.length);
    const out = new Float32Array(src.length);
    const n = 2 * r + 1;
    for (let j = 0; j < h; j++) {
        for (let i = 0; i < w; i++) {
            let s = 0;
            for (let k = -r; k <= r; k++) s += src[j * w + Math.min(w - 1, Math.max(0, i + k))];
            tmp[j * w + i] = s / n;
        }
    }
    for (let j = 0; j < h; j++) {
        for (let i = 0; i < w; i++) {
            let s = 0;
            for (let k = -r; k <= r; k++) s += tmp[Math.min(h - 1, Math.max(0, j + k)) * w + i];
            out[j * w + i] = s / n;
        }
    }
    return out;
}

// Bilinear sample of a w*h grid
function sampleGrid(grid: Float32Array, gw: number, gh: number, x: number, y: number) {
    const fx = Math.min(gw - 1.001, Math.max(0, x));
    const fy = Math.min(gh - 1.001, Math.max(0, y));
    const i = Math.floor(fx), j = Math.floor(fy);
    const u = fx - i, v = fy - j;
    const a = grid[j * gw + i], b = grid[j * gw + i + 1];
    const c = grid[(j + 1) * gw + i], d = grid[(j + 1) * gw + i + 1];
    return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
}

/** > 0 means water. Coordinates are relative to the lake's bounding box. */
/** > 0 means water. Coordinates are relative to the lake's bounding box. */
export function makeLakeField(lake: Lake, opts: LakeShapeOptions = {}) {
    const islandRadius = opts.islandRadius ?? 10.5;
    // Water margin from the (warped) exterior. Soft overhang + deep fjords
    // break the hex silhouette; the gap corridor still keeps strokes apart.
    const islandMassInset = opts.islandMassInset ?? 6.5;
    // Hard corridor on edges facing another unlinked island-chain stroke.
    // Must survive blur so adjacent masses don't fuse into an isthmus.
    const islandMassGap = opts.islandMassGap ?? 8;
    // Water ring inside land-facing hex edges (must clear lake shore inset ~9
    // and survive islandMassBlur so land doesn't fuse into neighbouring terrain).
    const islandMassLandMargin = opts.islandMassLandMargin ?? 15;
    const seed = (opts.seed ?? 0) * 7919 + lake.id + 1;
    const outlineSeed = opts.seed ?? 0;
    const outline = lakeOutline(lake, outlineSeed);
    const gw = outline.gw, gh = outline.gh;

    const pushIslandBlob = (
        cx0: number,
        cy0: number,
        s: number,
        baseRadius: number,
        withSatellites: boolean,
        roughness: CoastlineRoughness
    ) => {
        const coast = islandCoastParams(opts.islandWobble != null
            ? resolveCoastline(1 + (9 * (opts.islandWobble ?? 3.2)) / 7)
            : roughness);
        const harm = coast.harmonicScale;
        const n = (k: number) => fbm(cx0 * 0.07 + k, cy0 * 0.07, s + k);
        // Smooth coasts stay centred; rough coasts wander more.
        const wander = 0.35 + 2.85 * Math.min(1, harm);
        const cx = cx0 + n(1) * wander;
        const cy = cy0 + n(2) * wander;
        const r0 = baseRadius * (0.85 + 0.25 * (n(3) * 0.5 + 0.5));
        const stretchAmt = harm < 0.05 ? 1 : 0.72 + 0.45 * (n(4) * 0.5 + 0.5);
        const stretch = 1 + (stretchAmt - 1) * Math.min(1, harm);
        const angle = (n(5) * 0.5 + 0.5) * Math.PI;

        islandBlobs.push({
            cx, cy, r0,
            sx: stretch,
            sy: 1 / stretch,
            angle,
            a1: (0.12 + 0.18 * (n(6) * 0.5 + 0.5)) * harm,
            a2: (0.08 + 0.16 * (n(7) * 0.5 + 0.5)) * harm,
            a3: (0.04 + 0.10 * (n(8) * 0.5 + 0.5)) * harm,
            p1: n(9) * Math.PI,
            p2: n(10) * Math.PI,
            p3: n(11) * Math.PI,
            noiseAmp: (0.08 + 0.10 * (n(12) * 0.5 + 0.5)) * coast.noiseAmpScale,
            shore: coast.islandWobble * (0.7 + 0.5 * (n(13) * 0.5 + 0.5)),
            seed: s + 77,
        });

        if (!withSatellites || harm < 0.15) return;

        // Chance of 0–2 smaller valence / satellite islets around the main mass.
        const satRoll = n(20) * 0.5 + 0.5;
        const satCount = satRoll < 0.35 ? 0 : satRoll < 0.72 ? 1 : 2;
        for (let k = 0; k < satCount; k++) {
            const sk = s + 500 + k * 97;
            const sn = (t: number) => fbm(cx * 0.1 + t, cy * 0.1, sk + t);
            const bearing = (sn(1) * 0.5 + 0.5) * Math.PI * 2 + k * 2.1;
            const dist = r0 * (1.4 + 0.55 * (sn(2) * 0.5 + 0.5));
            const scx = cx + Math.cos(bearing) * dist;
            const scy = cy + Math.sin(bearing) * dist;
            const sr0 = r0 * (0.28 + 0.22 * (sn(3) * 0.5 + 0.5));
            const sStretch = 0.75 + 0.4 * (sn(4) * 0.5 + 0.5);
            islandBlobs.push({
                cx: scx,
                cy: scy,
                r0: sr0,
                sx: sStretch,
                sy: 1 / sStretch,
                angle: (sn(5) * 0.5 + 0.5) * Math.PI,
                a1: (0.10 + 0.14 * (sn(6) * 0.5 + 0.5)) * harm,
                a2: (0.06 + 0.12 * (sn(7) * 0.5 + 0.5)) * harm,
                a3: (0.03 + 0.08 * (sn(8) * 0.5 + 0.5)) * harm,
                p1: sn(9) * Math.PI,
                p2: sn(10) * Math.PI,
                p3: sn(11) * Math.PI,
                noiseAmp: (0.06 + 0.08 * (sn(12) * 0.5 + 0.5)) * coast.noiseAmpScale,
                shore: coast.islandWobble * 0.55,
                seed: sk + 33,
            });
        }
    };

    // Single-hex islands: irregular main mass + optional satellites.
    const islandBlobs: IslandBlob[] = [];
    for (let i = 0; i < lake.islands.length; i++) {
        const island = lake.islands[i];
        const [cx0, cy0] = island.center;
        pushIslandBlob(
            cx0,
            cy0,
            seed + 1009 * (i + 1),
            islandRadius,
            true,
            island.roughness
        );
    }

    /**
     * Archipelago: 3 or 5 distinct islets per hex (never 4). Kept in a separate
     * blob list so they get a light blur — the shared islandMassBlur (r≈5×2)
     * was fusing near-Island-sized blobs packed at the hex centre into one mass.
     * A 3-islet hex may roll one larger island; a 5-islet hex stays even.
     */
    const archipelagoBlobs: IslandBlob[] = [];
    const archipelagos = lake.archipelagos ?? [];
    for (let a = 0; a < archipelagos.length; a++) {
        const mass = archipelagos[a];
        const pts = mass.centers;
        if (pts.length === 0) continue;

        const s = seed + 5501 * (a + 1);
        const multiHex = pts.length >= 2;
        const landLocked = (mass.landEdges?.length ?? 0) > 0;
        const sizeScale = landLocked ? 0.92 : 1;

        const pushIsland = (
            cx: number,
            cy: number,
            r0: number,
            blobSeed: number,
            roughness: CoastlineRoughness
        ) => {
            const coast = islandCoastParams(roughness);
            const harm = coast.harmonicScale;
            const n = (k: number) => fbm(cx * 0.1 + k, cy * 0.1, blobSeed + k);
            const stretchAmt = harm < 0.05 ? 1 : 0.72 + 0.42 * (n(1) * 0.5 + 0.5);
            const stretch = 1 + (stretchAmt - 1) * Math.min(1, harm);
            archipelagoBlobs.push({
                cx,
                cy,
                r0: r0 * sizeScale,
                sx: stretch,
                sy: 1 / stretch,
                angle: (n(2) * 0.5 + 0.5) * Math.PI,
                a1: (0.10 + 0.16 * (n(3) * 0.5 + 0.5)) * harm,
                a2: (0.07 + 0.12 * (n(4) * 0.5 + 0.5)) * harm,
                a3: (0.03 + 0.08 * (n(5) * 0.5 + 0.5)) * harm,
                p1: n(6) * Math.PI,
                p2: n(7) * Math.PI,
                p3: n(8) * Math.PI,
                noiseAmp: (0.07 + 0.09 * (n(9) * 0.5 + 0.5)) * coast.noiseAmpScale,
                shore: coast.islandWobble * (0.55 + 0.4 * (n(10) * 0.5 + 0.5)),
                seed: blobSeed + 77,
            });
        };

        for (let h = 0; h < pts.length; h++) {
            const [hx, hy] = pts[h];
            const hexRough = mass.roughness[h] ?? DEFAULT_COASTLINE;
            const hs = s + 211 * (h + 1);
            const hn = (k: number) => fbm(hx * 0.08 + k, hy * 0.08, hs + k);

            // Only 3 or 5 — roughly even odds.
            const perHex = (hn(0) * 0.5 + 0.5) < 0.5 ? 3 : 5;
            const trio = perHex === 3;

            // Even ring for both counts — chord gaps stay open after light blur.
            // Trio may roll one larger island (~half the time); five stays even.
            const ringBase = HEX_W * (landLocked
                ? (trio ? 0.36 : 0.34)
                : (trio ? 0.40 : 0.38));
            const ringJitter = HEX_W * 0.035;
            const baseAngle = (hn(1) * 0.5 + 0.5) * Math.PI * 2;
            const boostLarge = trio && (hn(4) * 0.5 + 0.5) < 0.5;
            const largeSlot = boostLarge
                ? Math.floor(perHex * (0.3 + 0.4 * (hn(2) * 0.5 + 0.5))) % perHex
                : -1;

            const placed: { cx: number; cy: number; r: number }[] = [];
            const minWater = 5.5;

            for (let i = 0; i < perHex; i++) {
                const is = hs + 47 * (i + 1);
                const n = (k: number) => fbm(hx * 0.11 + i * 1.7 + k, hy * 0.11, is + k);
                const roll = n(3) * 0.5 + 0.5;
                const isLarge = i === largeSlot;

                // Trio (optional boost): one larger island (~8–10px) + companions.
                // Otherwise / five: even compact islets.
                let sizeMul: number;
                if (isLarge) {
                    sizeMul = 0.78 + 0.14 * (n(5) * 0.5 + 0.5);
                } else if (trio) {
                    sizeMul = roll < 0.5
                        ? 0.44 + 0.08 * (n(5) * 0.5 + 0.5)
                        : 0.52 + 0.08 * (n(5) * 0.5 + 0.5);
                } else if (roll < 0.35) {
                    sizeMul = 0.38 + 0.08 * (n(5) * 0.5 + 0.5);
                } else if (roll < 0.75) {
                    sizeMul = 0.44 + 0.08 * (n(5) * 0.5 + 0.5);
                } else {
                    sizeMul = 0.50 + 0.06 * (n(5) * 0.5 + 0.5);
                }

                let r0 = islandRadius * sizeMul;
                const bearing =
                    baseAngle + (i / perHex) * Math.PI * 2 + n(2) * 0.05;
                const scatter = ringBase + ringJitter * (n(1) * 0.5);
                let cx = hx + Math.cos(bearing) * scatter;
                let cy = hy + Math.sin(bearing) * scatter;

                // Enforce a water corridor between neighbouring islets.
                for (const prev of placed) {
                    const dx = cx - prev.cx;
                    const dy = cy - prev.cy;
                    const dist = Math.hypot(dx, dy);
                    const need = prev.r + r0 + minWater;
                    if (dist > 1e-3 && dist < need) {
                        const push = (need - dist) / dist;
                        cx += dx * push;
                        cy += dy * push;
                    }
                }

                // Clamp toward centre so separation doesn't shove into plains.
                const maxFromCenter = HEX_H * (landLocked ? 0.52 : 0.60);
                const fromC = Math.hypot(cx - hx, cy - hy);
                if (fromC > maxFromCenter) {
                    const t = maxFromCenter / fromC;
                    cx = hx + (cx - hx) * t;
                    cy = hy + (cy - hy) * t;
                }

                // If clamp undid the gap, shrink this islet rather than fuse —
                // but never drop it (keeps the 3-or-5 count honest).
                for (const prev of placed) {
                    const dist = Math.hypot(cx - prev.cx, cy - prev.cy);
                    const room = dist - prev.r - minWater;
                    if (room < r0) {
                        r0 = Math.max(islandRadius * 0.36, room * 0.95);
                    }
                }

                pushIsland(cx, cy, r0, is, hexRough);
                placed.push({ cx, cy, r: r0 * sizeScale });
            }

            // Border-crossing islet toward the nearest neighbouring arch hex.
            if (multiHex && hn(20) > -0.05) {
                let best: Pt | null = null;
                let bestDist = Infinity;
                for (let o = 0; o < pts.length; o++) {
                    if (o === h) continue;
                    const d = Math.hypot(pts[o][0] - hx, pts[o][1] - hy);
                    if (d < bestDist) {
                        bestDist = d;
                        best = pts[o];
                    }
                }
                const otherIdx = best ? pts.findIndex((p) => p === best) : -1;
                if (best && otherIdx >= 0 && bestDist < HEX_W * 2.2 && h < otherIdx) {
                    const bs = hs + 901;
                    const bn = (k: number) => fbm(hx * 0.09 + k, hy * 0.09, bs + k);
                    const mid = 0.42 + 0.16 * (bn(1) * 0.5 + 0.5);
                    const jx = (bn(2) * 0.5) * HEX_W * 0.10;
                    const jy = (bn(3) * 0.5) * HEX_H * 0.10;
                    pushIsland(
                        hx + (best[0] - hx) * mid + jx,
                        hy + (best[1] - hy) * mid + jy,
                        islandRadius * (0.50 + 0.18 * (bn(4) * 0.5 + 0.5)),
                        bs,
                        hexRough
                    );
                }
            }
        }
    }

    // Multi-hex masses: wild bulges at each hex + satellites so the silhouette
    // isn't a hex outline.
    const islandMasses = lake.islandMasses ?? [];
    const massMeta = islandMasses.map((mass, m) => {
        const [cx0, cy0] = mass.centers[0] ?? [0, 0];
        const s = seed + 3001 * (m + 1);
        const n = (k: number) => fbm(cx0 * 0.07 + k, cy0 * 0.07, s + k);
        let mx = 0, my = 0;
        for (const [cx, cy] of mass.centers) { mx += cx; my += cy; }
        mx /= Math.max(1, mass.centers.length);
        my /= Math.max(1, mass.centers.length);

        const meanRough = resolveCoastline(
            mass.roughness.reduce((a, b) => a + b, 0) / Math.max(1, mass.roughness.length)
        );
        const coast = islandCoastParams(meanRough);
        const harm = coast.harmonicScale;

        // When any edge faces land, keep the mass smaller so a water ring remains.
        const landLocked = (mass.landEdges?.length ?? 0) > 0;
        const bulgeScale = landLocked ? 0.72 : 1;
        const coreScale = landLocked ? 0.78 : 1;

        // Extreme stretch + multi-harmonic lobes so the silhouette isn't a hex union.
        // Smooth coasts stay nearly circular; rough coasts stretch hard.
        const stretchAmt = 0.38 + 1.05 * (n(16) * 0.5 + 0.5);
        const stretch = 1 + (stretchAmt - 1) * Math.min(1, harm);
        const lobes = {
            a1: (0.38 + 0.48 * (n(6) * 0.5 + 0.5)) * harm,
            a2: (0.26 + 0.42 * (n(7) * 0.5 + 0.5)) * harm,
            a3: (0.18 + 0.34 * (n(8) * 0.5 + 0.5)) * harm,
            a4: (0.12 + 0.26 * (n(14) * 0.5 + 0.5)) * harm,
            a5: (0.08 + 0.18 * (n(21) * 0.5 + 0.5)) * harm,
            p1: n(9) * Math.PI,
            p2: n(10) * Math.PI,
            p3: n(11) * Math.PI,
            p4: n(15) * Math.PI,
            p5: n(22) * Math.PI,
            sx: stretch,
            sy: 1 / stretch,
            angle: (n(17) * 0.5 + 0.5) * Math.PI,
            cx: mx + n(18) * (landLocked ? 5 : 10) * Math.min(1, harm),
            cy: my + n(19) * (landLocked ? 5 : 10) * Math.min(1, harm),
            seed: s,
            // Soft spill past the hex edge on fat lobes (px). Never spill toward land.
            overhang: landLocked
                ? 0
                : (10 + 14 * (n(23) * 0.5 + 0.5)) * coast.overhangScale,
            coreScale,
            landLocked,
            coast,
        };

        // Interior bulges — keep radius under ~apothem so unlinked neighbours
        // don't fuse; warp/lobes on the mass shoreline provide the weirdness.
        for (let i = 0; i < mass.centers.length; i++) {
            const [hx, hy] = mass.centers[i];
            const hexCoast = islandCoastParams(mass.roughness[i] ?? meanRough);
            const hs = s + 111 * (i + 1);
            const hn = (k: number) => fbm(hx * 0.08 + k, hy * 0.08, hs + k);
            const bStretchAmt = 0.42 + 0.9 * (hn(4) * 0.5 + 0.5);
            const bStretch = 1 + (bStretchAmt - 1) * Math.min(1, hexCoast.harmonicScale);
            const wander = (landLocked ? 3.2 : 5.5) * Math.min(1, hexCoast.harmonicScale);
            islandBlobs.push({
                cx: hx + hn(1) * wander,
                cy: hy + hn(2) * wander,
                r0: (HEX_H * 0.58 * bulgeScale) * (0.75 + 0.45 * (hn(3) * 0.5 + 0.5)),
                sx: bStretch,
                sy: 1 / bStretch,
                angle: (hn(5) * 0.5 + 0.5) * Math.PI,
                a1: (0.22 + 0.32 * (hn(6) * 0.5 + 0.5)) * hexCoast.harmonicScale,
                a2: (0.14 + 0.26 * (hn(7) * 0.5 + 0.5)) * hexCoast.harmonicScale,
                a3: (0.08 + 0.18 * (hn(8) * 0.5 + 0.5)) * hexCoast.harmonicScale,
                p1: hn(9) * Math.PI,
                p2: hn(10) * Math.PI,
                p3: hn(11) * Math.PI,
                noiseAmp: (0.16 + 0.18 * (hn(12) * 0.5 + 0.5)) * hexCoast.noiseAmpScale,
                shore: hexCoast.islandWobble * (1.1 + 0.8 * (hn(13) * 0.5 + 0.5)),
                seed: hs + 77,
            });
        }

        // Coastal bites: negative blobs that carve deep irregular bays.
        const biteScale = coast.biteScale;
        const biteCount = biteScale < 0.12
            ? 0
            : Math.round((2 + Math.floor((n(24) * 0.5 + 0.5) * 3)) * Math.min(1.4, biteScale));
        const bites: { cx: number; cy: number; r: number; seed: number }[] = [];
        for (let k = 0; k < biteCount; k++) {
            const bk = s + 900 + k * 131;
            const bn = (t: number) => fbm(mx * 0.09 + t, my * 0.09, bk + t);
            const hub = mass.centers[Math.floor((bn(0) * 0.5 + 0.5) * mass.centers.length) % mass.centers.length]
                ?? [mx, my];
            const bearing = (bn(1) * 0.5 + 0.5) * Math.PI * 2 + k * 1.7;
            const dist = HEX_W * (0.55 + 0.55 * (bn(2) * 0.5 + 0.5));
            bites.push({
                cx: hub[0] + Math.cos(bearing) * dist,
                cy: hub[1] + Math.sin(bearing) * dist,
                r: HEX_H * (0.28 + 0.38 * (bn(3) * 0.5 + 0.5)) * Math.min(1.3, biteScale),
                seed: bk,
            });
        }

        const satRoll = n(20) * 0.5 + 0.5;
        // Fewer / closer satellites when land-locked so they don't eat the water ring.
        // Smooth coasts skip satellites so the mass stays a clean silhouette.
        const satCount = harm < 0.2
            ? 0
            : landLocked
                ? (satRoll < 0.35 ? 0 : satRoll < 0.75 ? 1 : 2)
                : (satRoll < 0.12 ? 0 : satRoll < 0.45 ? 1 : satRoll < 0.78 ? 2 : 3);
        for (let k = 0; k < satCount; k++) {
            const sk = s + 500 + k * 97;
            const sn = (t: number) => fbm(cx0 * 0.1 + t, cy0 * 0.1, sk + t);
            const hub = mass.centers[Math.floor((sn(0) * 0.5 + 0.5) * mass.centers.length) % mass.centers.length]
                ?? [cx0, cy0];
            const bearing = (sn(1) * 0.5 + 0.5) * Math.PI * 2 + k * 2.1;
            // Sit near the coast, not out toward a neighbouring unlinked mass / land.
            const dist = HEX_W * (landLocked
                ? 0.22 + 0.22 * (sn(2) * 0.5 + 0.5)
                : 0.4 + 0.4 * (sn(2) * 0.5 + 0.5));
            const scx = hub[0] + Math.cos(bearing) * dist;
            const scy = hub[1] + Math.sin(bearing) * dist;
            const sr0 = islandRadius * (landLocked
                ? 0.22 + 0.22 * (sn(3) * 0.5 + 0.5)
                : 0.35 + 0.4 * (sn(3) * 0.5 + 0.5));
            const sStretchAmt = 0.5 + 0.85 * (sn(4) * 0.5 + 0.5);
            const sStretch = 1 + (sStretchAmt - 1) * Math.min(1, harm);
            islandBlobs.push({
                cx: scx,
                cy: scy,
                r0: sr0,
                sx: sStretch,
                sy: 1 / sStretch,
                angle: (sn(5) * 0.5 + 0.5) * Math.PI,
                a1: (0.16 + 0.24 * (sn(6) * 0.5 + 0.5)) * harm,
                a2: (0.10 + 0.20 * (sn(7) * 0.5 + 0.5)) * harm,
                a3: (0.06 + 0.16 * (sn(8) * 0.5 + 0.5)) * harm,
                p1: sn(9) * Math.PI,
                p2: sn(10) * Math.PI,
                p3: sn(11) * Math.PI,
                noiseAmp: (0.12 + 0.16 * (sn(12) * 0.5 + 0.5)) * coast.noiseAmpScale,
                shore: coast.islandWobble * 0.9,
                seed: sk + 33,
            });
        }

        return { ...lobes, bites };
    });

    const meanIslandMassBlur = (() => {
        if (massMeta.length === 0) {
            return Math.round(opts.islandMassBlur ?? islandCoastParams().islandMassBlur);
        }
        let sum = 0;
        for (const m of massMeta) sum += m.coast.islandMassBlur;
        return Math.max(1, Math.round(sum / massMeta.length));
    })();
    const islandMassBlur = Math.round(opts.islandMassBlur ?? meanIslandMassBlur);

    /** Positive inside the land blob (used to punch holes in water). */
    const blobEdge = (x: number, y: number, b: IslandBlob) => {
        const dx = x - b.cx;
        const dy = y - b.cy;
        const c = Math.cos(b.angle);
        const s = Math.sin(b.angle);
        const warp = b.r0 * (0.16 + b.noiseAmp);
        const wx = fbm(x / 18, y / 18, b.seed + 3) * warp;
        const wy = fbm(x / 18, y / 18, b.seed + 5) * warp;
        const lx = (dx + wx) * c + (dy + wy) * s;
        const ly = -(dx + wx) * s + (dy + wy) * c;
        const ang = Math.atan2(ly * b.sy, lx * b.sx);
        const radial =
            1 +
            b.a1 * Math.cos(ang + b.p1) +
            b.a2 * Math.cos(2 * ang + b.p2) +
            b.a3 * Math.cos(3 * ang + b.p3) +
            fbm(Math.cos(ang) * 1.7, Math.sin(ang) * 1.7, b.seed + 9) * b.noiseAmp;
        const dist = Math.hypot(lx * b.sx, ly * b.sy);
        return (
            b.r0 * radial -
            dist +
            fbm(x / 11, y / 11, b.seed + 15) * b.shore
        );
    };

    /**
     * Solid fill for a path-linked island mass. Heavy domain-warp, multi-lobe
     * stretch, soft overhang past hex edges, deep fjords, and coastal bites
     * break the hex silhouette. Gap edges stay water.
     */
    const massLand = (
        x: number,
        y: number,
        mass: IslandMass,
        lobes: (typeof massMeta)[number],
        massSeed: number
    ) => {
        // Unwarped gap / land-edge checks first — must not fuse into neighbours.
        let gapDist = Infinity;
        for (const e of mass.gapEdges) gapDist = Math.min(gapDist, distToSeg(x, y, e));
        if (gapDist < islandMassGap) {
            return -islandMassGap + gapDist - 1.5;
        }
        let landDist = Infinity;
        for (const e of mass.landEdges ?? []) {
            landDist = Math.min(landDist, distToSeg(x, y, e));
        }
        if (landDist < islandMassLandMargin) {
            return -islandMassLandMargin + landDist - 1.5;
        }

        // Prefer the nearest painted shore edge's roughness for local warp.
        let edgeRough: CoastlineRoughness = DEFAULT_COASTLINE;
        let edgeDist = Infinity;
        for (const e of mass.shoreEdges) {
            const ed = distToSeg(x, y, e);
            if (ed < edgeDist) {
                edgeDist = ed;
                edgeRough = e.roughness;
            }
        }
        const localCoast = islandCoastParams(edgeRough);
        const warp = opts.islandMassWarp ?? localCoast.islandMassWarp;

        // Two-scale domain warp so the coast wanders at bay and headland scales.
        const warpLo =
            warp *
            (0.9 + 0.45 * (fbm(x / 48, y / 48, massSeed + 2) * 0.5 + 0.5));
        const warpHi = warp * 0.35;
        const qx =
            x +
            fbm(x / 22, y / 22, massSeed + 1) * warpLo +
            fbm(x / 9, y / 9, massSeed + 41) * warpHi;
        const qy =
            y +
            fbm(x / 22, y / 22, massSeed + 3) * warpLo +
            fbm(x / 9, y / 9, massSeed + 43) * warpHi;

        let d = Infinity;
        for (const e of mass.shoreEdges) d = Math.min(d, distToSeg(qx, qy, e));
        const inside = mass.polys.some(p => inPoly(qx, qy, p));

        // Stretch the lobe frame so bays/headlands aren't hex-aligned.
        const c = Math.cos(lobes.angle);
        const s = Math.sin(lobes.angle);
        const lx = (qx - lobes.cx) * c + (qy - lobes.cy) * s;
        const ly = -(qx - lobes.cx) * s + (qy - lobes.cy) * c;
        const ang = Math.atan2(ly * lobes.sy, lx * lobes.sx);
        const radial =
            1 +
            lobes.a1 * Math.cos(ang + lobes.p1) +
            lobes.a2 * Math.cos(2 * ang + lobes.p2) +
            lobes.a3 * Math.cos(3 * ang + lobes.p3) +
            lobes.a4 * Math.cos(4 * ang + lobes.p4) +
            lobes.a5 * Math.cos(5 * ang + lobes.p5) +
            fbm(Math.cos(ang) * 1.6, Math.sin(ang) * 1.6, massSeed + 31) *
                0.22 *
                Math.min(1, localCoast.harmonicScale);

        if (!inside) {
            // Soft overhang: fat lobes can spill past the hex edge.
            const spill = lobes.overhang * Math.max(0, radial - 0.85);
            if (d > spill) return -islandMassInset - d;
            d = spill - d; // treat as inside by the overhang amount
        }

        // Deep fjords / fat headlands — inset swings hard with the lobes.
        // Smooth coasts keep a nearly constant inset.
        const fjord = localCoast.fjordScale;
        const localInset =
            islandMassInset *
            (fjord < 0.08
                ? 1
                : (0.15 + 1.55 * (0.5 + 0.5 * fbm(Math.cos(ang) * 2.8, Math.sin(ang) * 2.8, massSeed + 8))) /
                    Math.max(0.32, radial));

        // Coastal bites punch irregular bays — strongest near the shore so
        // they don't sever a thin stroke into disconnected pieces.
        let biteCut = 0;
        const biteMul = 1.05 * Math.max(0.35, localCoast.biteScale);
        for (const bite of lobes.bites) {
            const bd = Math.hypot(x - bite.cx, y - bite.cy);
            const br =
                bite.r *
                (0.85 + 0.35 * fbm(x / 14, y / 14, bite.seed + 2)) *
                Math.max(0.55, localCoast.biteScale);
            if (bd < br * 1.6) {
                const shoreFade = Math.min(1, Math.max(0, d / (HEX_H * 0.55)));
                biteCut = Math.max(biteCut, (br - bd) * biteMul * shoreFade);
            }
        }

        // Soft core along hex centers keeps one stroke path-connected even
        // when fjords/bites dig deep into the silhouette.
        let core = -Infinity;
        const coreR = HEX_H * 0.32 * (lobes.coreScale ?? 1);
        for (const [cx, cy] of mass.centers) {
            core = Math.max(core, coreR - Math.hypot(x - cx, y - cy));
        }

        // Seal deep interior of the unwarped hex union so domain-warp / fjords
        // can't leave water triangles at closed vertices inside a filled mass.
        // Only applies past the coastal band — shore weirdness stays intact.
        let sealed = -Infinity;
        let unwarpedD = Infinity;
        for (const e of mass.shoreEdges) {
            unwarpedD = Math.min(unwarpedD, distToSeg(x, y, e));
        }
        if (mass.polys.some(p => inPoly(x, y, p))) {
            const sealDepth = islandMassInset + HEX_H * 0.35;
            if (unwarpedD > sealDepth) {
                sealed = unwarpedD - islandMassInset;
            }
        }

        // Near a neighbour mass or land edge, keep the corridor even after warp.
        const gapBoost = gapDist < islandMassGap * 2.4
            ? (islandMassGap * 2.4 - gapDist) * 0.95
            : 0;
        const landBoost = landDist < islandMassLandMargin * 2.2
            ? (islandMassLandMargin * 2.2 - landDist) * 1.05
            : 0;

        // Land-locked masses need a steadier inset so the water ring doesn't vanish.
        const insetFloor = lobes.landLocked ? islandMassLandMargin * 0.85 : 0;
        const effectiveInset = Math.max(localInset, insetFloor);

        const fade = Math.min(1, Math.max(0, d / (effectiveInset + 8)));
        const shoreNoise = localCoast.islandWobble;
        const detail = Math.min(1, localCoast.harmonicScale);
        const coast =
            d -
            effectiveInset -
            biteCut -
            gapBoost -
            landBoost +
            fbm(x * 0.04, y * 0.04, massSeed) * shoreNoise * 3.4 * fade +
            fbm(x / 10, y / 10, massSeed + 19) * 7.5 * detail +
            fbm(x / 5, y / 5, massSeed + 23) * 3.6 * detail +
            fbm(x / 3.5, y / 3.5, massSeed + 29) * 1.8 * detail;
        return Math.max(coast, core, sealed);
    };

    /** Large Island / single-Island land (heavy blur). Archipelago is separate. */
    const rawIslandLand = (x: number, y: number) => {
        let land = -Infinity;
        for (const blob of islandBlobs) {
            land = Math.max(land, blobEdge(x, y, blob));
        }
        for (let m = 0; m < islandMasses.length; m++) {
            land = Math.max(
                land,
                massLand(x, y, islandMasses[m], massMeta[m], seed + 4400 * (m + 1))
            );
        }
        let gapDist = Infinity;
        let landDist = Infinity;
        for (const mass of islandMasses) {
            for (const e of mass.gapEdges) {
                gapDist = Math.min(gapDist, distToSeg(x, y, e));
            }
            for (const e of mass.landEdges ?? []) {
                landDist = Math.min(landDist, distToSeg(x, y, e));
            }
        }
        // Archipelago gap edges also keep Large Island from fusing across.
        for (const mass of archipelagos) {
            for (const e of mass.gapEdges) {
                gapDist = Math.min(gapDist, distToSeg(x, y, e));
            }
        }
        if (gapDist < islandMassGap) {
            land = Math.min(land, -islandMassGap + gapDist - 1.5);
        }
        if (landDist < islandMassLandMargin) {
            land = Math.min(land, -islandMassLandMargin + landDist - 1.5);
        }
        return land;
    };

    /** Archipelago islets only — thinner land margin, light blur later. */
    const archipelagoLandMargin = 6.5;
    const rawArchipelagoLand = (x: number, y: number) => {
        let land = -Infinity;
        for (const blob of archipelagoBlobs) {
            land = Math.max(land, blobEdge(x, y, blob));
        }
        if (!Number.isFinite(land)) return land;

        let gapDist = Infinity;
        let archLandDist = Infinity;
        for (const mass of archipelagos) {
            for (const e of mass.gapEdges) {
                gapDist = Math.min(gapDist, distToSeg(x, y, e));
            }
            for (const e of mass.landEdges ?? []) {
                archLandDist = Math.min(archLandDist, distToSeg(x, y, e));
            }
        }
        for (const mass of islandMasses) {
            for (const e of mass.gapEdges) {
                gapDist = Math.min(gapDist, distToSeg(x, y, e));
            }
        }
        if (gapDist < islandMassGap) {
            land = Math.min(land, -islandMassGap + gapDist - 1.5);
        }
        if (archLandDist < archipelagoLandMargin) {
            land = Math.min(land, -archipelagoLandMargin + archLandDist - 1);
        }
        return land;
    };



    // Island land field on its own grid, then blurred so coasts aren't hex-edged.
    // Archipelago uses a very light blur so 3/5 islets stay separate
    // (especially trio hexes with one larger island).
    const archipelagoBlur = Math.min(1, islandMassBlur);
    const hasMainIslands = islandBlobs.length > 0 || islandMasses.length > 0;
    const hasArchipelago = archipelagoBlobs.length > 0;
    let islandLandGrid: Float32Array | null = null;
    if (hasMainIslands || hasArchipelago) {
        islandLandGrid = new Float32Array(gw * gh);
        islandLandGrid.fill(-Infinity);

        if (hasMainIslands) {
            const rawLand = new Float32Array(gw * gh);
            for (let j = 0; j < gh; j++) {
                for (let i = 0; i < gw; i++) {
                    rawLand[j * gw + i] = rawIslandLand(i, j);
                }
            }
            const blurredMain =
                islandMassBlur > 0
                    ? boxBlur(boxBlur(rawLand, gw, gh, islandMassBlur), gw, gh, islandMassBlur)
                    : rawLand;
            for (let k = 0; k < islandLandGrid.length; k++) {
                islandLandGrid[k] = blurredMain[k];
            }
        }

        if (hasArchipelago) {
            const rawArch = new Float32Array(gw * gh);
            for (let j = 0; j < gh; j++) {
                for (let i = 0; i < gw; i++) {
                    rawArch[j * gw + i] = rawArchipelagoLand(i, j);
                }
            }
            const blurredArch =
                archipelagoBlur > 0
                    ? boxBlur(boxBlur(rawArch, gw, gh, archipelagoBlur), gw, gh, archipelagoBlur)
                    : rawArch;
            for (let k = 0; k < islandLandGrid.length; k++) {
                const v = blurredArch[k];
                if (v > islandLandGrid[k]) islandLandGrid[k] = v;
            }
        }

        // Re-carve neighbour / land corridors after blur so soft edges can't fuse.
        const needsCorridor =
            islandMasses.some(m => m.gapEdges.length > 0 || (m.landEdges?.length ?? 0) > 0) ||
            archipelagos.some(m => m.gapEdges.length > 0 || (m.landEdges?.length ?? 0) > 0);
        if (needsCorridor) {
            for (let j = 0; j < gh; j++) {
                for (let i = 0; i < gw; i++) {
                    let gapDist = Infinity;
                    let landDist = Infinity;
                    let archLandDist = Infinity;
                    for (const mass of islandMasses) {
                        for (const e of mass.gapEdges) {
                            gapDist = Math.min(gapDist, distToSeg(i, j, e));
                        }
                        for (const e of mass.landEdges ?? []) {
                            landDist = Math.min(landDist, distToSeg(i, j, e));
                        }
                    }
                    for (const mass of archipelagos) {
                        for (const e of mass.gapEdges) {
                            gapDist = Math.min(gapDist, distToSeg(i, j, e));
                        }
                        for (const e of mass.landEdges ?? []) {
                            archLandDist = Math.min(archLandDist, distToSeg(i, j, e));
                        }
                    }
                    const k = j * gw + i;
                    if (gapDist < islandMassGap) {
                        islandLandGrid[k] = Math.min(
                            islandLandGrid[k],
                            -islandMassGap + gapDist - 1.5
                        );
                    }
                    if (landDist < islandMassLandMargin) {
                        islandLandGrid[k] = Math.min(
                            islandLandGrid[k],
                            -islandMassLandMargin + landDist - 1.5
                        );
                    }
                    if (archLandDist < archipelagoLandMargin) {
                        islandLandGrid[k] = Math.min(
                            islandLandGrid[k],
                            -archipelagoLandMargin + archLandDist - 1
                        );
                    }
                }
            }
        }
    }

    // Carve islands out of the lake outline. Outside land, -land is the
    // distance to the island coast, so Math.min punches holes in the water.
    return (x: number, y: number) => {
        let water = sampleGrid(outline.grid, gw, gh, x, y);
        if (!islandLandGrid) return water;
        const land = sampleGrid(islandLandGrid, gw, gh, x, y);
        if (!Number.isFinite(land)) return water;
        // Keep a narrow water ring so a carved island stays off the outer shore.
        if (land <= 0 && -land < 5) water = Math.max(water, 5 + land);
        return Math.min(water, -land);
    };
}

/**
 * 0 = pure water, 1 = pure marsh, smooth in between.
 * Built by blurring a marsh/water map, normalized so hexes outside the lake
 * don't pull the value around. `radius` sets how wide the transition is.
 */
export function makeMarshMask(lake: Lake, radius = 12) {
    if (lake.marshPolys.length === 0) return (_x: number, _y: number) => 0;

    const gw = Math.ceil(lake.w) + 1, gh = Math.ceil(lake.h) + 1;
    const ind = new Float32Array(gw * gh);
    const wgt = new Float32Array(gw * gh);
    for (let j = 0; j < gh; j++) {
        for (let i = 0; i < gw; i++) {
            const k = j * gw + i;
            if (lake.marshPolys.some(p => inPoly(i, j, p))) { ind[k] = 1; wgt[k] = 1; }
            else if (lake.polys.some(p => inPoly(i, j, p))) { wgt[k] = 1; }
        }
    }
    const r = Math.max(1, Math.round(radius));
    const num = boxBlur(boxBlur(ind, gw, gh, r), gw, gh, r);
    const den = boxBlur(boxBlur(wgt, gw, gh, r), gw, gh, r);
    const ratio = new Float32Array(gw * gh);
    // A marsh-only lake has no open water to pull the ratio down, so the
    // blurred marsh weight would otherwise stay 1 far outside the wetland.
    for (let k = 0; k < ratio.length; k++) {
        ratio[k] = den[k] > 1e-4 ? (num[k] / den[k]) * Math.min(1, den[k]) : 0;
    }

    return (x: number, y: number) => Math.max(0, Math.min(1, sampleGrid(ratio, gw, gh, x, y)));
}
