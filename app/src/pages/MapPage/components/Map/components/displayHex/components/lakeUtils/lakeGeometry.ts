import HexInfo from "@hexforge/common/interfaces/hex";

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
    id: number;
    hexIds: number[];
    x: number; y: number;
    w: number; h: number;
    polys: Pt[][];
    swampPolys: Pt[][];
    /** Centers of island water hexes, relative to the lake bounding box. */
    islands: Pt[];
    shoreEdges: Edge[];    // edges that touch land
    openEdges: Edge[];     // edges on the map boundary: water continues past these
    spines: Edge[];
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

/**
 * `waterHexes` holds every water AND swamp hex (swamp is detected from the background).
 * `allHexes` is every hex in the map, used to find which edges sit on the map boundary.
 */
export function buildLakes(
    waterHexes: HexInfo[],
    hexesPerRow: number,
    offset: CenterOffset,
    allHexes: HexInfo[]
): Lake[] {
    const swampIds = new Set(
        waterHexes.filter(h => h.groundCover.background === ("swamp" as any)).map(h => h.index)
    );
    const islandIds = new Set(
        waterHexes
            .filter(h => h.groundCover.background === "water" && h.groundCover.subtype === "island")
            .map(h => h.index)
    );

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
        const x = Math.floor(Math.min(...allPts.map(p => p[0])));
        const y = Math.floor(Math.min(...allPts.map(p => p[1])));
        const w = Math.ceil(Math.max(...allPts.map(p => p[0]))) - x;
        const h = Math.ceil(Math.max(...allPts.map(p => p[1]))) - y;
        const rel = (p: Pt): Pt => [p[0] - x, p[1] - y];

        const edgeCount = new Map<string, { e: Edge; n: number; open: boolean }>();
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
                    edgeCount.set(key, { e: { a, b }, n: 1, open: !hexExistsAt(nx, ny) });
                }
            }
        }

        const spines: Edge[] = links
            .filter(([a, b]) => idSet.has(a) && idSet.has(b))
            .map(([a, b]) => ({ a: rel(centers.get(a)!), b: rel(centers.get(b)!) }));

        const boundary = [...edgeCount.values()].filter(v => v.n === 1);

        return {
            id: Math.min(...ids),
            hexIds: ids,
            x, y, w, h,
            polys: ids.map(i => polys.get(i)!.map(rel)),
            swampPolys: ids.filter(i => swampIds.has(i)).map(i => polys.get(i)!.map(rel)),
            islands: ids.filter(i => islandIds.has(i)).map(i => rel(centers.get(i)!)),
            shoreEdges: boundary.filter(v => !v.open).map(v => v.e),
            openEdges: boundary.filter(v => v.open).map(v => v.e),
            spines,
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
    islandRadius?: number;  // base radius of in-hex islands (keep well under HEX_W)
    islandWobble?: number;  // how irregular the island shoreline is
}

// Smooth maximum: like Math.max, but rounds off the crease where two shapes meet
function smax(a: number, b: number, k: number) {
    const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (a - b)) / k));
    return a * h + b * (1 - h) + k * h * (1 - h);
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
export function makeLakeField(lake: Lake, opts: LakeShapeOptions = {}) {
    const inset = opts.inset ?? 9;
    const wobble = opts.wobble ?? 16;
    const scale = opts.noiseScale ?? 1 / 26;
    const channel = opts.channelRadius ?? 13;
    const channelWobble = opts.channelWobble ?? 3;
    const blend = opts.blend ?? 10;
    const smoothRadius = Math.round(opts.smoothRadius ?? 5);
    const smoothChance = opts.smoothChance ?? 0.45;
    const islandRadius = opts.islandRadius ?? 10.5;
    const islandWobble = opts.islandWobble ?? 3.2;
    const seed = (opts.seed ?? 0) * 7919 + lake.id + 1;

    const carveIslands = (x: number, y: number, field: number) => {
        if (lake.islands.length === 0) return field;
        let out = field;
        for (let i = 0; i < lake.islands.length; i++) {
            const [cx0, cy0] = lake.islands[i];
            // Nudge each island off dead-center so they don't look stamped.
            const cx = cx0 + fbm(cx0 * 0.08, cy0 * 0.08, seed + 17 + i * 13) * 3.5;
            const cy = cy0 + fbm(cx0 * 0.08, cy0 * 0.08, seed + 19 + i * 13) * 3.5;
            const dist = Math.hypot((x - cx) * 1.05, (y - cy) * 0.95);
            const edge =
                islandRadius -
                dist +
                fbm(x / 14, y / 14, seed + 77 + i * 31) * islandWobble;
            // Positive `edge` is land: fold it into the water field as a hole.
            out = Math.min(out, -edge);
        }
        return out;
    };

    const raw = (x: number, y: number) => {
        let d = Infinity;
        for (const e of lake.shoreEdges) d = Math.min(d, distToSeg(x, y, e));
        d = Math.min(d, 60);   // a lake with no shore at all is still finite

        if (!lake.polys.some(p => inPoly(x, y, p))) {
            // Past a map-boundary edge the water just keeps going, so the blur
            // doesn't pull the lake away from the edge of the map.
            let o = Infinity;
            for (const e of lake.openEdges) o = Math.min(o, distToSeg(x, y, e));
            return o < d ? d - inset : -inset - d;
        }

        const fade = Math.min(1, d / inset);   // noise fades out near land
        let base = d - inset + fbm(x * scale, y * scale, seed) * wobble * fade;
        if (lake.spines.length === 0) return base;

        let s = Infinity;
        for (const e of lake.spines) s = Math.min(s, distToSeg(x, y, e));
        const radius = channel + fbm(x * scale * 1.5, y * scale * 1.5, seed + 4242) * channelWobble;
        return smax(base, radius - s, blend);
    };

    // Evaluate once on a 1px grid, blur a copy, then mix the two with a noise
    // mask so only some stretches of shoreline are smoothed.
    const gw = Math.ceil(lake.w) + 1, gh = Math.ceil(lake.h) + 1;
    const grid = new Float32Array(gw * gh);
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) grid[j * gw + i] = raw(i, j);

    let blurred = grid;
    if (smoothRadius > 0 && smoothChance > 0) {
        blurred = boxBlur(boxBlur(grid, gw, gh, smoothRadius), gw, gh, smoothRadius);
        const threshold = (0.5 - smoothChance) * 0.6;
        for (let j = 0; j < gh; j++) {
            for (let i = 0; i < gw; i++) {
                const m = Math.max(0, Math.min(1, (fbm(i / 45, j / 45, seed + 999) - threshold) / 0.2));
                const k = j * gw + i;
                blurred[k] = grid[k] + (blurred[k] - grid[k]) * m;
            }
        }
    }

    // Carve islands after shoreline smoothing so the blur doesn't swallow them.
    return (x: number, y: number) => {
        if (!lake.polys.some(p => inPoly(x, y, p))) return -Infinity;
        return carveIslands(x, y, sampleGrid(blurred, gw, gh, x, y));
    };
}

/**
 * 0 = pure water, 1 = pure swamp, smooth in between.
 * Built by blurring a swamp/water map, normalized so hexes outside the lake
 * don't pull the value around. `radius` sets how wide the transition is.
 */
export function makeSwampMask(lake: Lake, radius = 12) {
    if (lake.swampPolys.length === 0) return (_x: number, _y: number) => 0;
    if (lake.swampPolys.length === lake.polys.length) return (_x: number, _y: number) => 1;

    const gw = Math.ceil(lake.w) + 1, gh = Math.ceil(lake.h) + 1;
    const ind = new Float32Array(gw * gh);
    const wgt = new Float32Array(gw * gh);
    for (let j = 0; j < gh; j++) {
        for (let i = 0; i < gw; i++) {
            const k = j * gw + i;
            if (lake.swampPolys.some(p => inPoly(i, j, p))) { ind[k] = 1; wgt[k] = 1; }
            else if (lake.polys.some(p => inPoly(i, j, p))) { wgt[k] = 1; }
        }
    }
    const r = Math.max(1, Math.round(radius));
    const num = boxBlur(boxBlur(ind, gw, gh, r), gw, gh, r);
    const den = boxBlur(boxBlur(wgt, gw, gh, r), gw, gh, r);
    const ratio = new Float32Array(gw * gh);
    for (let k = 0; k < ratio.length; k++) ratio[k] = den[k] > 1e-4 ? num[k] / den[k] : 0;

    return (x: number, y: number) => Math.max(0, Math.min(1, sampleGrid(ratio, gw, gh, x, y)));
}