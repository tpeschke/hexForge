import type { RenderedHex } from "@hexforge/common/interfaces/hex";
import {
    STRAIGHT_LENGTH,
    type Layer,
    type Piece,
} from "@hexforge/common/interfaces/render/pathTypes";
import { PATH_STROKE_WIDTH } from "@hexforge/common/utilities/path/pathScene";
import { hexOrigin, type CenterOffset, type Lake } from "./lakeGeometry";
import { landmarkLakeAsLake, type LandmarkLake } from "./landmarkLake";
import { WATER_U } from "./inkedWater";

type Pt = { x: number; y: number };

export const RIVER_WIDTH = PATH_STROKE_WIDTH.rivers;
const BORDER_OVERLAP = 3;
const BODY_PAD = Math.ceil(2.2 * WATER_U + RIVER_WIDTH);

export interface RiverGeom {
    lines: Pt[][];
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
        const length = STRAIGHT_LENGTH[piece.size];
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
    if (!layers) return { lines, junctions };

    for (const layer of layers) {
        for (const route of layer.routes) {
            const pts = routePoints(route, BORDER_OVERLAP).map(p => ({ x: p.x + cx, y: p.y + cy }));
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
    return { lines, junctions };
}

function distToSeg(px: number, py: number, a: Pt, b: Pt) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 < 1e-8 ? 0 : Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / len2));
    return Math.hypot(px - (a.x + dx * t), py - (a.y + dy * t));
}

export function riverFieldAt(geom: RiverGeom, x: number, y: number) {
    let best = -Infinity;
    const half = RIVER_WIDTH / 2;
    for (const line of geom.lines) {
        for (let i = 1; i < line.length; i++) {
            best = Math.max(best, half - distToSeg(x, y, line[i - 1], line[i]));
        }
    }
    for (const j of geom.junctions) {
        best = Math.max(best, j.r - Math.hypot(x - j.x, y - j.y));
    }
    return best;
}

function riverBounds(geom: RiverGeom) {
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
    for (const line of geom.lines) {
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
    uf: UnionFind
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
                junctions: rivers.junctions.map(j => ({ ...j, x: j.x - x, y: j.y - y })),
            },
            marshOnly,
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
    sampleLake: (lake: LakeSource, x: number, y: number) => number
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

    return finishBodies(lakes, riverParts, uf);
}
