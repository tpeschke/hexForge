import type HexInfo from "../../../../../../interfaces/HexInfo";

// Flat-top hex: corners at (±HEX_W, 0) and (±HEX_W/2, ±HEX_H)
export const HEX_W = 36;
export const HEX_H = 31;

type Pt = [number, number];
type Edge = { a: Pt; b: Pt };

export interface CenterOffset {
    dx: number;
    dy: number;
}

export interface Lake {
    id: number;            // lowest hex index in the lake, so it is stable
    hexIds: number[];
    x: number; y: number;  // bounding box in map pixels
    w: number; h: number;
    polys: Pt[][];         // hex outlines, relative to the bounding box
    shoreEdges: Edge[];    // edges that touch land, relative to the bounding box
    spines: Edge[];        // center-to-center lines between connected hexes
}

// Where DisplayHex places a hex (same math as DisplayHexBlur)
export function hexOrigin(index: number, hexesPerRow: number): Pt {
    const row = Math.floor(index / hexesPerRow);
    const isOddRow = Math.ceil((index + 1) / hexesPerRow) % 2;
    const left = (index % hexesPerRow) * 108 + (!isOddRow ? 13 : -41);
    const top = row * 31 - 35;
    return [left, top];
}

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

const edgeKey = (a: Pt, b: Pt) => `${Math.round(a[0] + b[0])},${Math.round(a[1] + b[1])}`;

export function buildLakes(
    waterHexes: HexInfo[],
    hexesPerRow: number,
    offset: CenterOffset
): Lake[] {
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
    const links: [number, number][] = [];   // pairs of hexes that share an edge
    const owners = new Map<string, number>();
    for (const hex of waterHexes) {
        const [ox, oy] = hexOrigin(hex.index, hexesPerRow);
        const center: Pt = [ox + offset.dx, oy + offset.dy];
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

    // 3. Per lake: bounding box + shoreline (edges used by exactly one hex) + spines
    return [...groups.values()].map((ids) => {
        const idSet = new Set(ids);
        const allPts = ids.flatMap(i => polys.get(i)!);
        const x = Math.floor(Math.min(...allPts.map(p => p[0])));
        const y = Math.floor(Math.min(...allPts.map(p => p[1])));
        const w = Math.ceil(Math.max(...allPts.map(p => p[0]))) - x;
        const h = Math.ceil(Math.max(...allPts.map(p => p[1]))) - y;
        const rel = (p: Pt): Pt => [p[0] - x, p[1] - y];

        const edgeCount = new Map<string, { e: Edge; n: number }>();
        for (const i of ids) {
            const poly = polys.get(i)!;
            for (let k = 0; k < 6; k++) {
                const a = rel(poly[k]), b = rel(poly[(k + 1) % 6]);
                const key = edgeKey(a, b);
                const found = edgeCount.get(key);
                if (found) found.n++;
                else edgeCount.set(key, { e: { a, b }, n: 1 });
            }
        }

        const spines: Edge[] = links
            .filter(([a, b]) => idSet.has(a) && idSet.has(b))
            .map(([a, b]) => ({ a: rel(centers.get(a)!), b: rel(centers.get(b)!) }));

        return {
            id: Math.min(...ids),
            hexIds: ids,
            x, y, w, h,
            polys: ids.map(i => polys.get(i)!.map(rel)),
            shoreEdges: [...edgeCount.values()].filter(v => v.n === 1).map(v => v.e),
            spines,
        };
    });
}

// ---------- seeded noise (same seed = same lake every render) ----------
function hash(x: number, y: number, seed: number) {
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

function fbm(x: number, y: number, seed: number) {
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
    inset?: number;       // minimum gap between the water and the land
    wobble?: number;      // how irregular the shore is
    noiseScale?: number;  // bigger = smaller, busier bays
    channelRadius?: number; // half-width of the guaranteed channel between hexes
    seed?: number;        // changes the shape; same seed = same lake
}

/** > 0 means water. Coordinates are relative to the lake's bounding box. */
export function makeLakeField(lake: Lake, opts: LakeShapeOptions = {}) {
    const inset = opts.inset ?? 9;
    const wobble = opts.wobble ?? 16;
    const scale = opts.noiseScale ?? 1 / 26;
    const channel = opts.channelRadius ?? 8;
    const seed = (opts.seed ?? 0) * 7919 + lake.id + 1;

    return (x: number, y: number) => {
        if (!lake.polys.some(p => inPoly(x, y, p))) return -Infinity;

        let d = Infinity;
        for (const e of lake.shoreEdges) d = Math.min(d, distToSeg(x, y, e));
        const fade = Math.min(1, d / inset);   // noise fades out near land
        const base = d - inset + fbm(x * scale, y * scale, seed) * wobble * fade;

        // Guaranteed channel: the lake can't get narrower than 2 * channelRadius
        // along the line between connected hex centers.
        let s = Infinity;
        for (const e of lake.spines) s = Math.min(s, distToSeg(x, y, e));
        return Math.max(base, channel - s);
    };
}