import HexInfo from "@hexforge/common/interfaces/hex";
import { hexEdgeNeighborIndices } from "@hexforge/common/utilities/hexGrid";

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
    /** Centers of single-hex island water hexes, relative to the lake bounding box. */
    islands: Pt[];
    /** Centers of multi-hex island-chain hexes (path-linked landmasses). */
    islandChains: Pt[];
    /**
     * Land bridges between island-chain hexes that share a painted edge facing.
     * Adjacent chains without a facing stay separate.
     */
    islandChainSpines: Edge[];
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
    const islandChainIds = new Set(
        waterHexes
            .filter(h => h.groundCover.background === "water" && h.groundCover.subtype === "islands")
            .map(h => h.index)
    );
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

        // Island-chain spines: only when both hexes paint the shared edge (path-style).
        const islandChainSpines: Edge[] = [];
        const seenChainLink = new Set<string>();
        for (const i of ids) {
            if (!islandChainIds.has(i)) continue;
            const facings = hexByIndex.get(i)?.groundCover.paths?.islands ?? [];
            const neighbours = hexEdgeNeighborIndices(i, hexesPerRow, allHexes.length);
            neighbours.forEach((n, edge) => {
                if (n === null || n < i || !idSet.has(n) || !islandChainIds.has(n)) return;
                if (!facings[edge]) return;
                const back = hexEdgeNeighborIndices(n, hexesPerRow, allHexes.length).indexOf(i);
                const otherFacings = hexByIndex.get(n)?.groundCover.paths?.islands ?? [];
                if (back < 0 || !otherFacings[back]) return;
                const key = `${i}|${n}`;
                if (seenChainLink.has(key)) return;
                seenChainLink.add(key);
                islandChainSpines.push({
                    a: rel(centers.get(i)!),
                    b: rel(centers.get(n)!),
                });
            });
        }

        const boundary = [...edgeCount.values()].filter(v => v.n === 1);

        return {
            id: Math.min(...ids),
            hexIds: ids,
            x, y, w, h,
            polys: ids.map(i => polys.get(i)!.map(rel)),
            swampPolys: ids.filter(i => swampIds.has(i)).map(i => polys.get(i)!.map(rel)),
            islands: ids.filter(i => islandIds.has(i)).map(i => rel(centers.get(i)!)),
            islandChains: ids.filter(i => islandChainIds.has(i)).map(i => rel(centers.get(i)!)),
            islandChainSpines,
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
    islandRadius?: number;  // base radius of the main in-hex island (keep under HEX_W)
    islandWobble?: number;  // shoreline noise on island edges
    /** Base radius for multi-hex island-chain masses (larger than single islands). */
    islandChainRadius?: number;
    /** Half-width of the land bridge along an island-chain spine. */
    islandChainChannel?: number;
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
    // Keep under hex apothem (~31) so unlinked neighbouring chains leave a water gap.
    const islandChainRadius = opts.islandChainRadius ?? 16.5;
    // Land bridges match the main mass radius so links read as wide as the circles.
    const islandChainChannel = opts.islandChainChannel ?? islandChainRadius;
    const seed = (opts.seed ?? 0) * 7919 + lake.id + 1;

    const pushIslandBlob = (
        cx0: number,
        cy0: number,
        s: number,
        baseRadius: number,
        withSatellites: boolean,
        /** Chain masses get stronger stretch / lobes / warp than single islands. */
        wild = false
    ) => {
        const n = (k: number) => fbm(cx0 * 0.07 + k, cy0 * 0.07, s + k);
        const jitter = wild ? 3.6 : withSatellites ? 3.2 : 2.4;
        const cx = cx0 + n(1) * jitter;
        const cy = cy0 + n(2) * jitter;
        const r0 = baseRadius * (wild
            ? 0.78 + 0.35 * (n(3) * 0.5 + 0.5)
            : 0.85 + 0.25 * (n(3) * 0.5 + 0.5));
        // Irregular, but not so elongated that unlinked neighbours fuse.
        const stretch = wild
            ? 0.62 + 0.55 * (n(4) * 0.5 + 0.5)
            : 0.72 + 0.45 * (n(4) * 0.5 + 0.5);
        const angle = (n(5) * 0.5 + 0.5) * Math.PI;

        islandBlobs.push({
            cx, cy, r0,
            sx: stretch,
            sy: 1 / stretch,
            angle,
            a1: (wild ? 0.16 : 0.12) + (wild ? 0.22 : 0.18) * (n(6) * 0.5 + 0.5),
            a2: (wild ? 0.10 : 0.08) + (wild ? 0.20 : 0.16) * (n(7) * 0.5 + 0.5),
            a3: (wild ? 0.06 : 0.04) + (wild ? 0.14 : 0.10) * (n(8) * 0.5 + 0.5),
            p1: n(9) * Math.PI,
            p2: n(10) * Math.PI,
            p3: n(11) * Math.PI,
            noiseAmp: (wild ? 0.10 : 0.08) + (wild ? 0.14 : 0.10) * (n(12) * 0.5 + 0.5),
            shore: islandWobble * (wild
                ? 0.85 + 0.55 * (n(13) * 0.5 + 0.5)
                : 0.7 + 0.5 * (n(13) * 0.5 + 0.5)),
            seed: s + 77,
        });

        if (!withSatellites) return;

        // Chance of 0–2 smaller valence / satellite islets around the main mass.
        // Chain hexes lean a bit toward at least one satellite.
        const satRoll = n(20) * 0.5 + 0.5;
        const satCount = wild
            ? (satRoll < 0.22 ? 0 : satRoll < 0.62 ? 1 : 2)
            : (satRoll < 0.35 ? 0 : satRoll < 0.72 ? 1 : 2);
        for (let k = 0; k < satCount; k++) {
            const sk = s + 500 + k * 97;
            const sn = (t: number) => fbm(cx * 0.1 + t, cy * 0.1, sk + t);
            const bearing = (sn(1) * 0.5 + 0.5) * Math.PI * 2 + k * 2.1;
            // Sit clear of the main shore; chain sats stay a bit closer so they
            // don't bridge into a neighbouring unlinked chain.
            const dist = r0 * (wild
                ? 1.25 + 0.35 * (sn(2) * 0.5 + 0.5)
                : 1.4 + 0.55 * (sn(2) * 0.5 + 0.5));
            const scx = cx + Math.cos(bearing) * dist;
            const scy = cy + Math.sin(bearing) * dist;
            const sr0 = r0 * (wild
                ? 0.22 + 0.16 * (sn(3) * 0.5 + 0.5)
                : 0.28 + 0.22 * (sn(3) * 0.5 + 0.5));
            const sStretch = 0.75 + 0.4 * (sn(4) * 0.5 + 0.5);
            islandBlobs.push({
                cx: scx,
                cy: scy,
                r0: sr0,
                sx: sStretch,
                sy: 1 / sStretch,
                angle: (sn(5) * 0.5 + 0.5) * Math.PI,
                a1: 0.10 + 0.14 * (sn(6) * 0.5 + 0.5),
                a2: 0.06 + 0.12 * (sn(7) * 0.5 + 0.5),
                a3: 0.03 + 0.08 * (sn(8) * 0.5 + 0.5),
                p1: sn(9) * Math.PI,
                p2: sn(10) * Math.PI,
                p3: sn(11) * Math.PI,
                noiseAmp: 0.06 + 0.08 * (sn(12) * 0.5 + 0.5),
                shore: islandWobble * 0.55,
                seed: sk + 33,
            });
        }
    };

    // Build each hex's island once: irregular main mass + optional satellite islets.
    const islandBlobs: IslandBlob[] = [];
    for (let i = 0; i < lake.islands.length; i++) {
        const [cx0, cy0] = lake.islands[i];
        pushIslandBlob(cx0, cy0, seed + 1009 * (i + 1), islandRadius, true);
    }
    const chainCenters = lake.islandChains ?? [];
    const chainSpines = lake.islandChainSpines ?? [];
    for (let i = 0; i < chainCenters.length; i++) {
        const [cx0, cy0] = chainCenters[i];
        // Wilder silhouettes + the same satellite chance as single islands.
        pushIslandBlob(cx0, cy0, seed + 3001 * (i + 1), islandChainRadius, true, true);
    }

    /** Positive inside the land blob (used to punch holes in water). */
    const blobEdge = (x: number, y: number, b: IslandBlob) => {
        const dx = x - b.cx;
        const dy = y - b.cy;
        const c = Math.cos(b.angle);
        const s = Math.sin(b.angle);
        // Domain warp scales with noiseAmp so wilder chain masses get lumpier edges.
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

    const carveIslands = (x: number, y: number, field: number) => {
        if (islandBlobs.length === 0 && chainSpines.length === 0) return field;

        // Positive inside land (blobs + optional chain bridges).
        let land = -Infinity;
        for (const blob of islandBlobs) {
            land = Math.max(land, blobEdge(x, y, blob));
        }
        if (chainSpines.length > 0) {
            let s = Infinity;
            for (const e of chainSpines) s = Math.min(s, distToSeg(x, y, e));
            // Wobble the bridge the same way shores wobble so links aren't perfect capsules.
            const radius =
                islandChainChannel *
                    (0.92 + 0.16 * (fbm(x * scale * 1.1, y * scale * 1.1, seed + 5555) * 0.5 + 0.5)) +
                fbm(x * scale * 1.4, y * scale * 1.4, seed + 7777) * islandWobble * 1.15;
            land = smax(land, radius - s, blend * 1.2);
        }

        if (land === -Infinity) return field;
        // Positive land => punch a hole in the water field.
        return Math.min(field, -land);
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