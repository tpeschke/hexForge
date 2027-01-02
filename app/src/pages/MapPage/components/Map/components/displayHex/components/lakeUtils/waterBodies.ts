import type { RenderedHex } from "@hexforge/common/interfaces/hex";
import {
    EVERGREEN,
    FOREST,
    HILLS,
    MIXED,
    MOUNTAINS,
    WATER,
    effectiveLandCover,
    isWaterIslandSubtype,
} from "@hexforge/common/interfaces/hexInnards/terrain";
import { hexEdgeNeighborIndices } from "@hexforge/common/utilities/hexGrid";
import {
    straightLength,
    type Layer,
    type Piece,
} from "@hexforge/common/interfaces/render/pathTypes";
import { HEX_H, HEX_W, hexOrigin, type CenterOffset, type Lake } from "./lakeGeometry";
import { landmarkLakeAsLake, type LandmarkLake } from "./landmarkLake";
import { WATER_U } from "./inkedWater";
import {
    buildRiverChains,
    riverChainBounds,
    RIVER_W,
    type RiverChain,
    type RiverEndContext,
} from "./riverChains";

type Pt = { x: number; y: number };

export const RIVER_WIDTH = RIVER_W;
const BODY_PAD = Math.ceil(2.2 * WATER_U + RIVER_WIDTH * 6.2);

export interface RiverGeom {
    lines: Pt[][];
    chains: RiverChain[];
    junctions: { x: number; y: number; r: number }[];
}

export interface LakeSource {
    kind: "lake" | "pond";
    id: number;
    x: number;
    y: number;
    w: number;
    h: number;
    lake: Lake;
    pond?: LandmarkLake;
    marshOnly: boolean;
}

export interface WaterBody {
    id: string;
    x: number;
    y: number;
    w: number;
    h: number;
    lakes: LakeSource[];
    rivers: RiverGeom;
    marshOnly: boolean;
    /** River-end tests in map coordinates. */
    ends: RiverEndContext;
}

function dirFromAngle(angle: number): Pt {
    const rad = (angle * Math.PI) / 180;
    return { x: Math.sin(rad), y: -Math.cos(rad) };
}

function routePoints(route: Piece[], extendStart: number): Pt[] {
    const points: Pt[] = [];
    for (const piece of route) {
        if (piece.kind !== "straight") continue;
        const dir = dirFromAngle(piece.angle);
        if (points.length === 0) {
            points.push({
                x: piece.x - dir.x * extendStart,
                y: piece.y - dir.y * extendStart,
            });
        }
        const length = straightLength(piece);
        points.push({
            x: piece.x + dir.x * length,
            y: piece.y + dir.y * length,
        });
    }
    return points;
}

function collectHexRivers(layers: Layer[] | undefined, cx: number, cy: number): RiverGeom {
    const lines: Pt[][] = [];
    const junctions: { x: number; y: number; r: number }[] = [];
    if (!layers) return { lines, chains: [], junctions };

    for (const layer of layers) {
        for (const route of layer.routes) {
            // Guide only: neighbouring hexes already meet at the shared edge crossing.
            const pts = routePoints(route, 0).map(p => ({ x: p.x + cx, y: p.y + cy }));
            if (pts.length >= 2) lines.push(pts);
        }
        for (const route of layer.spurs ?? []) {
            const pts = routePoints(route, 0).map(p => ({ x: p.x + cx, y: p.y + cy }));
            if (pts.length >= 2) lines.push(pts);
        }
        if (layer.hubIsJunction) {
            junctions.push({
                x: layer.hub.x + cx,
                y: layer.hub.y + cy,
                r: RIVER_WIDTH * 0.9,
            });
        }
        if (layer.edges.length === 0) {
            junctions.push({
                x: layer.hub.x + cx,
                y: layer.hub.y + cy,
                r: RIVER_WIDTH / 2,
            });
        }
    }
    return { lines, chains: [], junctions };
}

function segmentDistance(a0: Pt, a1: Pt, b0: Pt, b1: Pt) {
    const orient = (p: Pt, q: Pt, r: Pt) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
    const crosses = orient(a0, a1, b0) * orient(a0, a1, b1) < 0 && orient(b0, b1, a0) * orient(b0, b1, a1) < 0;
    if (crosses) return 0;
    const overlap = (p: Pt, q0: Pt, q1: Pt) => {
        const dx = q1.x - q0.x, dy = q1.y - q0.y;
        const len2 = dx * dx + dy * dy || 1;
        const t = clamp01(((p.x - q0.x) * dx + (p.y - q0.y) * dy) / len2);
        return Math.hypot(p.x - (q0.x + dx * t), p.y - (q0.y + dy * t));
    };
    return Math.min(
        overlap(a0, b0, b1),
        overlap(a1, b0, b1),
        overlap(b0, a0, a1),
        overlap(b1, a0, a1),
    );
}

/** Rivers join a body only when their drawn lines actually meet. */
function riversMeet(a: RiverGeom, b: RiverGeom) {
    const reach = RIVER_WIDTH * 0.85;
    for (const lineA of a.lines) {
        for (let i = 1; i < lineA.length; i++) {
            for (const lineB of b.lines) {
                for (let j = 1; j < lineB.length; j++) {
                    if (segmentDistance(lineA[i - 1], lineA[i], lineB[j - 1], lineB[j]) <= reach) return true;
                }
            }
        }
    }
    for (const ja of a.junctions) {
        for (const lineB of b.lines) {
            for (const p of lineB) if (Math.hypot(p.x - ja.x, p.y - ja.y) <= ja.r + reach) return true;
        }
    }
    for (const jb of b.junctions) {
        for (const lineA of a.lines) {
            for (const p of lineA) if (Math.hypot(p.x - jb.x, p.y - jb.y) <= jb.r + reach) return true;
        }
    }
    return false;
}

function riverBounds(geom: RiverGeom) {
    if (geom.chains.length) return riverChainBounds(geom.chains);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const consider = (x: number, y: number, pad: number) => {
        minX = Math.min(minX, x - pad);
        minY = Math.min(minY, y - pad);
        maxX = Math.max(maxX, x + pad);
        maxY = Math.max(maxY, y + pad);
    };
    for (const line of geom.lines) {
        for (const p of line) consider(p.x, p.y, RIVER_WIDTH);
    }
    for (const j of geom.junctions) consider(j.x, j.y, j.r);
    if (!Number.isFinite(minX)) return null;
    return { minX, minY, maxX, maxY };
}

function mergeGeom(parts: RiverGeom[]): RiverGeom {
    return {
        lines: parts.flatMap(p => p.lines),
        chains: [],
        junctions: parts.flatMap(p => p.junctions),
    };
}

function hitsLake(geom: RiverGeom, lake: LakeSource, sample: (x: number, y: number) => number) {
    const reach = RIVER_WIDTH;
    const test = (x: number, y: number) => {
        if (x < lake.x - reach || y < lake.y - reach || x > lake.x + lake.w + reach || y > lake.y + lake.h + reach) {
            return false;
        }
        return sample(x - lake.x, y - lake.y) > -reach;
    };
    const lines = geom.chains.length ? geom.chains.map(c => c.pts) : geom.lines;
    for (const line of lines) {
        for (const p of line) if (test(p.x, p.y)) return true;
        for (let i = 1; i < line.length; i++) {
            const mx = (line[i - 1].x + line[i].x) / 2;
            const my = (line[i - 1].y + line[i].y) / 2;
            if (test(mx, my)) return true;
        }
    }
    for (const j of geom.junctions) if (test(j.x, j.y)) return true;
    return false;
}

class UnionFind {
    parent = new Map<string, string>();
    find(id: string): string {
        const p = this.parent.get(id) ?? id;
        if (p !== id) {
            const r = this.find(p);
            this.parent.set(id, r);
            return r;
        }
        this.parent.set(id, id);
        return id;
    }
    union(a: string, b: string) {
        const ra = this.find(a), rb = this.find(b);
        if (ra !== rb) this.parent.set(ra, rb);
    }
}

function finishBodies(
    lakes: LakeSource[],
    riverParts: { id: string; geom: RiverGeom }[],
    uf: UnionFind,
    seed: number,
    ends: RiverEndContext
): WaterBody[] {
    const groups = new Map<string, { lakes: LakeSource[]; rivers: RiverGeom[] }>();
    const bucket = (id: string) => {
        const root = uf.find(id);
        let g = groups.get(root);
        if (!g) {
            g = { lakes: [], rivers: [] };
            groups.set(root, g);
        }
        return g;
    };
    for (const lake of lakes) bucket(`l${lake.kind}${lake.id}`).lakes.push(lake);
    for (const part of riverParts) bucket(part.id).rivers.push(part.geom);

    const bodies: WaterBody[] = [];
    for (const [root, g] of groups) {
        const rivers = mergeGeom(g.rivers);
        rivers.chains = buildRiverChains(rivers.lines, seed + hashRoot(root), ends);
        const rb = riverBounds(rivers);
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (const lake of g.lakes) {
            minX = Math.min(minX, lake.x);
            minY = Math.min(minY, lake.y);
            maxX = Math.max(maxX, lake.x + lake.w);
            maxY = Math.max(maxY, lake.y + lake.h);
        }
        if (rb) {
            minX = Math.min(minX, rb.minX);
            minY = Math.min(minY, rb.minY);
            maxX = Math.max(maxX, rb.maxX);
            maxY = Math.max(maxY, rb.maxY);
        }
        if (!Number.isFinite(minX)) continue;
        const x = Math.floor(minX) - BODY_PAD;
        const y = Math.floor(minY) - BODY_PAD;
        const w = Math.ceil(maxX) + BODY_PAD - x;
        const h = Math.ceil(maxY) + BODY_PAD - y;
        const marshOnly = g.lakes.length > 0 && g.lakes.every(l => l.marshOnly) && rivers.lines.length === 0;
        bodies.push({
            id: root,
            x, y, w, h,
            lakes: g.lakes,
            rivers: {
                lines: rivers.lines.map(line => line.map(p => ({ x: p.x - x, y: p.y - y }))),
                chains: rivers.chains.map(chain => ({
                    deltaStart: chain.deltaStart,
                    deltaEnd: chain.deltaEnd,
                    pts: chain.pts.map(p => ({
                        x: p.x - x,
                        y: p.y - y,
                        width: p.width,
                        left: p.left,
                        right: p.right,
                        outline: p.outline,
                        fade: p.fade,
                    })),
                })),
                junctions: rivers.junctions.map(j => ({ ...j, x: j.x - x, y: j.y - y })),
            },
            marshOnly,
            ends,
        });
    }
    return bodies;
}

export function lakeSourcesFrom(
    lakes: Lake[],
    ponds: LandmarkLake[],
    marshIds: Set<number>
): LakeSource[] {
    const out: LakeSource[] = lakes.map(lake => ({
        kind: "lake" as const,
        id: lake.id,
        x: lake.x,
        y: lake.y,
        w: lake.w,
        h: lake.h,
        lake,
        marshOnly: lake.hexIds.length > 0 && lake.hexIds.every(id => marshIds.has(id)),
    }));
    for (const pond of ponds) {
        out.push({
            kind: "pond",
            id: pond.id,
            x: pond.x,
            y: pond.y,
            w: pond.w,
            h: pond.h,
            lake: landmarkLakeAsLake(pond),
            pond,
            marshOnly: false,
        });
    }
    return out;
}

export function groupWaterBodies(
    lakes: LakeSource[],
    hexes: RenderedHex[],
    hexesPerRow: number,
    offset: CenterOffset,
    sampleLake: (lake: LakeSource, x: number, y: number) => number,
    seed = 0
): WaterBody[] {
    const riverParts: { id: string; geom: RiverGeom }[] = [];
    for (const hex of hexes) {
        const rivers = hex.paths?.rivers;
        if (!rivers?.length) continue;
        const [ox, oy] = hexOrigin(hex.index, hexesPerRow);
        const geom = collectHexRivers(rivers, ox + offset.dx, oy + offset.dy);
        if (geom.lines.length === 0 && geom.junctions.length === 0) continue;
        riverParts.push({ id: `r${hex.index}`, geom });
    }

    const uf = new UnionFind();
    for (const lake of lakes) uf.find(`l${lake.kind}${lake.id}`);
    for (const part of riverParts) uf.find(part.id);

    for (let i = 0; i < riverParts.length; i++) {
        const a = riverBounds(riverParts[i].geom);
        if (!a) continue;
        for (let j = i + 1; j < riverParts.length; j++) {
            const b = riverBounds(riverParts[j].geom);
            if (!b) continue;
            if (a.maxX < b.minX || b.maxX < a.minX || a.maxY < b.minY || b.maxY < a.minY) continue;
            if (!riversMeet(riverParts[i].geom, riverParts[j].geom)) continue;
            uf.union(riverParts[i].id, riverParts[j].id);
        }
    }

    for (const part of riverParts) {
        for (const lake of lakes) {
            if (hitsLake(part.geom, lake, (x, y) => sampleLake(lake, x, y))) {
                uf.union(part.id, `l${lake.kind}${lake.id}`);
            }
        }
    }

    const ends = riverEndContext(hexes, hexesPerRow, offset, lakes, sampleLake);
    return finishBodies(lakes, riverParts, uf, seed, ends);
}

function hexCenter(index: number, hexesPerRow: number, offset: CenterOffset): Pt {
    const [ox, oy] = hexOrigin(index, hexesPerRow);
    return { x: ox + offset.dx, y: oy + offset.dy };
}

function riverEndContext(
    hexes: RenderedHex[],
    hexesPerRow: number,
    offset: CenterOffset,
    lakes: LakeSource[],
    sampleLake: (lake: LakeSource, x: number, y: number) => number
): RiverEndContext {
    const centers = hexes.map(hex => hexCenter(hex.index, hexesPerRow, offset));
    const hexLand = hexes.map((hex, i) => {
        const cover = effectiveLandCover(hex.groundCover);
        return {
            x: centers[i].x,
            y: centers[i].y,
            background: cover.background,
            waterTile: hex.groundCover.background === WATER && !isWaterIslandSubtype(hex.groundCover.subtype),
        };
    });
    const mountains = hexLand
        .filter(hex => hex.background === MOUNTAINS)
        .map(hex => ({ x: hex.x, y: hex.y }));
    const nearestLand = (x: number, y: number) => {
        let best: (typeof hexLand)[number] | null = null;
        let bestD = Infinity;
        for (const cell of hexLand) {
            const d = Math.hypot(x - cell.x, y - cell.y);
            if (d < bestD) {
                bestD = d;
                best = cell;
            }
        }
        return bestD <= HEX_W + 2 ? best : null;
    };
    const tapersOn = (background: string) =>
        background === FOREST
        || background === EVERGREEN
        || background === MIXED
        || background === HILLS
        || background === MOUNTAINS;
    const outer: { a: Pt; b: Pt }[] = [];
    const outlines: Pt[][] = [];
    const sideVertices: Pt[] = [];
    for (const hex of hexes) {
        const c = hexCenter(hex.index, hexesPerRow, offset);
        const corners: Pt[] = [
            { x: c.x + HEX_W, y: c.y },
            { x: c.x + HEX_W / 2, y: c.y + HEX_H },
            { x: c.x - HEX_W / 2, y: c.y + HEX_H },
            { x: c.x - HEX_W, y: c.y },
            { x: c.x - HEX_W / 2, y: c.y - HEX_H },
            { x: c.x + HEX_W / 2, y: c.y - HEX_H },
        ];
        outlines.push(corners);
        const neighbors = hexEdgeNeighborIndices(hex.index, hexesPerRow, hexes.length);
        for (let e = 0; e < 6; e++) {
            if (neighbors[e] != null) continue;
            // Poly edge e faces neighbour direction (e + 2) % 6.
            const edge = (e + 4) % 6;
            outer.push({ a: corners[edge], b: corners[(edge + 1) % 6] });
        }
        const col = hex.index % hexesPerRow;
        // Indented side hexes leave through the outer vertex, which is not an open edge.
        if (col === 0 && neighbors[4] != null && neighbors[5] != null) sideVertices.push(corners[3]);
        if (col === hexesPerRow - 1 && neighbors[1] != null && neighbors[2] != null) sideVertices.push(corners[0]);
    }
    const nearSeg = (x: number, y: number, a: Pt, b: Pt) => {
        const dx = b.x - a.x, dy = b.y - a.y;
        const len2 = dx * dx + dy * dy || 1;
        const t = clamp01(((x - a.x) * dx + (y - a.y) * dy) / len2);
        return Math.hypot(x - (a.x + dx * t), y - (a.y + dy * t));
    };
    const insideHex = (x: number, y: number) => outlines.some(poly => pointInOutline(x, y, poly));
    return {
        reachesLake: (x, y) => lakes.some(lake => {
            if (x < lake.x - RIVER_W || y < lake.y - RIVER_W || x > lake.x + lake.w + RIVER_W || y > lake.y + lake.h + RIVER_W) {
                return false;
            }
            // Lake fields are sampled in the lake's own box, same as hitsLake.
            return sampleLake(lake, x - lake.x, y - lake.y) > -RIVER_W;
        }),
        reachesMapEdge: (x, y) => {
            if (outer.some(seg => nearSeg(x, y, seg.a, seg.b) < RIVER_W * 0.85)) return true;
            if (sideVertices.some(p => Math.hypot(x - p.x, y - p.y) < RIVER_W * 0.85)) return true;
            // Extended exits finish outside the hexes, past the edge the map clip cuts.
            const nearMap = centers.some(c => Math.hypot(x - c.x, y - c.y) < HEX_W + 120);
            return nearMap && !insideHex(x, y);
        },
        reachesMountains: (x, y) => mountains.some(c => Math.hypot(x - c.x, y - c.y) < HEX_W + 2)
            || centers.length === 0,
        tapersAt: (x, y) => {
            const cell = nearestLand(x, y);
            return !!cell && tapersOn(cell.background);
        },
        onWaterTile: (x, y) => nearestLand(x, y)?.waterTile === true,
    };
}

function clamp01(v: number) {
    return Math.max(0, Math.min(1, v));
}

function pointInOutline(x: number, y: number, poly: Pt[]) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const xi = poly[i].x, yi = poly[i].y;
        const xj = poly[j].x, yj = poly[j].y;
        if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
}

function hashRoot(id: string) {
    let h = 2166136261;
    for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
    return h >>> 0;
}
