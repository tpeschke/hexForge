import { hash, HEX_H, HEX_W, hexOrigin, type CenterOffset } from "./lakeGeometry";
import { RIVER_W } from "./riverChains";
import type { RenderedHex } from "@hexforge/common/interfaces/hex";

type WaterField = (x: number, y: number) => number;

/** W in the lake-surface spec: the base river width. */
const W = RIVER_W;
const SHORE: RGB = [0x42, 0x5f, 0x73];
const CENTER: RGB = [0x2c, 0x43, 0x54];
const MAX_D = 10 * W;
/** Large enough that the shore-distance wobble only hides rings. */
const NOISE_SCALE = 10 * W;
const NOISE_WOBBLE = 0.5 * W;
const SURFACE_REV = "shore-425f73";

type RGB = [number, number, number];

export interface LakeTextureImages {
    blurs: HTMLImageElement[];
    textures: HTMLImageElement[];
}

export interface LakeSurfaceRequest {
    w: number;
    h: number;
    RES: number;
    seed: number;
    originX: number;
    originY: number;
    lakeField: WaterField;
    riverField: WaterField;
    insideMap: (mapX: number, mapY: number) => boolean;
    images: LakeTextureImages;
}

interface LakeSurface {
    width: number;
    height: number;
    /** Straight RGB, 3 bytes per canvas pixel. Alpha is left to the water fill. */
    rgb: Uint8ClampedArray;
    cover: Uint8Array;
}

const cache = new Map<string, LakeSurface>();
const CACHE_LIMIT = 12;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

function finite(v: number) {
    return Number.isFinite(v) ? v : -1e6;
}

/** One smooth octave, returned in about -1..1. */
function smoothNoise(x: number, y: number, seed: number) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi, seed), b = hash(xi + 1, yi, seed);
    const c = hash(xi, yi + 1, seed), d = hash(xi + 1, yi + 1, seed);
    const top = a + (b - a) * u, bot = c + (d - c) * u;
    return (top + (bot - top) * v) * 2 - 1;
}

function smoothstep(edge0: number, edge1: number, v: number) {
    const t = clamp01((v - edge0) / (edge1 - edge0 || 1));
    return t * t * (3 - 2 * t);
}

function mix(a: RGB, b: RGB, t: number): RGB {
    return [
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t,
    ];
}

function rgbToHsl([r, g, b]: RGB): RGB {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const l = (max + min) / 2;
    if (max === min) return [0, 0, l];
    const d = max - min;
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    let h = 0;
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    return [h / 6, s, l];
}

function hue(p: number, q: number, t: number) {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
}

function hslToRgb([h, s, l]: RGB): RGB {
    if (s === 0) {
        const v = Math.round(l * 255);
        return [v, v, v];
    }
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    return [
        Math.round(hue(p, q, h + 1 / 3) * 255),
        Math.round(hue(p, q, h) * 255),
        Math.round(hue(p, q, h - 1 / 3) * 255),
    ];
}

/** Shift HSL lightness by a fraction of its current value. */
function varyLightness(rgb: RGB, amount: number): RGB {
    const hsl = rgbToHsl(rgb);
    hsl[2] = clamp01(hsl[2] * (1 + amount));
    return hslToRgb(hsl);
}

function hexCorners(cx: number, cy: number): [number, number][] {
    return [
        [cx + HEX_W, cy],
        [cx + HEX_W / 2, cy + HEX_H],
        [cx - HEX_W / 2, cy + HEX_H],
        [cx - HEX_W, cy],
        [cx - HEX_W / 2, cy - HEX_H],
        [cx + HEX_W / 2, cy - HEX_H],
    ];
}

function pointInPoly(x: number, y: number, poly: [number, number][]) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, yi] = poly[i], [xj, yj] = poly[j];
        if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
}

/** True inside the drawn hex map. The map edge itself is not treated as a shore. */
export function makeInsideMap(
    hexes: RenderedHex[],
    hexesPerRow: number,
    offset: CenterOffset
) {
    const bucket = Math.max(HEX_W, HEX_H);
    const cells = new Map<string, [number, number][][]>();
    for (const hex of hexes) {
        const [ox, oy] = hexOrigin(hex.index, hexesPerRow);
        const cx = ox + offset.dx, cy = oy + offset.dy;
        const poly = hexCorners(cx, cy);
        const key = `${Math.floor(cx / bucket)}:${Math.floor(cy / bucket)}`;
        const list = cells.get(key);
        if (list) list.push(poly);
        else cells.set(key, [poly]);
    }
    const exact = (mapX: number, mapY: number) => {
        const gx = Math.floor(mapX / bucket), gy = Math.floor(mapY / bucket);
        for (let y = gy - 1; y <= gy + 1; y++) {
            for (let x = gx - 1; x <= gx + 1; x++) {
                const list = cells.get(`${x}:${y}`);
                if (!list) continue;
                for (const poly of list) if (pointInPoly(mapX, mapY, poly)) return true;
            }
        }
        return false;
    };

    // One node mask for the whole map. Interior queries reuse it; boundary
    // queries fall back to the hex test so the map edge stays exact.
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const hex of hexes) {
        const [ox, oy] = hexOrigin(hex.index, hexesPerRow);
        const cx = ox + offset.dx, cy = oy + offset.dy;
        minX = Math.min(minX, cx - HEX_W);
        maxX = Math.max(maxX, cx + HEX_W);
        minY = Math.min(minY, cy - HEX_H);
        maxY = Math.max(maxY, cy + HEX_H);
    }
    const x0 = Math.floor(minX) - 2;
    const y0 = Math.floor(minY) - 2;
    const gw = Math.ceil(maxX) - x0 + 4;
    const gh = Math.ceil(maxY) - y0 + 4;
    const mask = new Uint8Array(Math.max(1, gw) * Math.max(1, gh));
    if (hexes.length > 0 && Number.isFinite(minX)) {
        for (let j = 0; j < gh; j++) {
            for (let i = 0; i < gw; i++) {
                mask[j * gw + i] = exact(x0 + i, y0 + j) ? 1 : 0;
            }
        }
    }

    return (mapX: number, mapY: number) => {
        const fx = mapX - x0, fy = mapY - y0;
        const i = Math.floor(fx), j = Math.floor(fy);
        if (i < 1 || j < 1 || i >= gw - 2 || j >= gh - 2) return exact(mapX, mapY);
        const v = mask[j * gw + i];
        for (let dj = -1; dj <= 1; dj++) {
            for (let di = -1; di <= 1; di++) {
                if (mask[(j + dj) * gw + (i + di)] !== v) return exact(mapX, mapY);
            }
        }
        return v === 1;
    };
}

function fingerprint(req: LakeSurfaceRequest) {
    let h = 2166136261;
    const mixHash = (v: number) => {
        h ^= Math.round(v * 16) | 0;
        h = Math.imul(h, 16777619);
    };
    const steps = 18;
    for (let j = 0; j <= steps; j++) {
        for (let i = 0; i <= steps; i++) {
            const x = (req.w * i) / steps;
            const y = (req.h * j) / steps;
            mixHash(finite(req.lakeField(x, y)));
            mixHash(finite(req.riverField(x, y)));
        }
    }
    return [
        SURFACE_REV,
        req.seed,
        req.w,
        req.h,
        req.RES,
        req.originX.toFixed(2),
        req.originY.toFixed(2),
        req.images.blurs.length,
        req.images.textures.length,
        h >>> 0,
    ].join("|");
}

function remember(key: string, surface: LakeSurface) {
    cache.set(key, surface);
    if (cache.size > CACHE_LIMIT) {
        const oldest = cache.keys().next().value;
        if (oldest) cache.delete(oldest);
    }
}

/**
 * Lake color with shore-distance depth and painted-paper texture.
 * Cached by map geometry and seed so pan, zoom, and redraw stay stable.
 */
export async function getLakeSurface(
    req: LakeSurfaceRequest,
    yieldFn: () => Promise<void> = async () => {},
): Promise<LakeSurface> {
    const key = fingerprint(req);
    const hit = cache.get(key);
    if (hit) return hit;
    const surface = await buildLakeSurface(req, yieldFn);
    remember(key, surface);
    return surface;
}

export function sampleLakeSurface(surface: LakeSurface, i: number, j: number): RGB | null {
    if (i < 0 || j < 0 || i >= surface.width || j >= surface.height) return null;
    const k = j * surface.width + i;
    if (!surface.cover[k]) return null;
    const p = k * 3;
    return [surface.rgb[p], surface.rgb[p + 1], surface.rgb[p + 2]];
}

async function buildLakeSurface(
    req: LakeSurfaceRequest,
    yieldFn: () => Promise<void>,
): Promise<LakeSurface> {
    const { w, h, RES, seed, originX, originY, lakeField, riverField, insideMap } = req;
    const width = Math.ceil(w * RES);
    const height = Math.ceil(h * RES);
    const cover = new Uint8Array(width * height);
    const lake = new Uint8Array(width * height);
    let minI = width, minJ = height, maxI = -1, maxJ = -1;

    for (let j = 0; j < height; j++) {
        for (let i = 0; i < width; i++) {
            const x = (i + 0.5) / RES, y = (j + 0.5) / RES;
            const k = j * width + i;
            if (finite(lakeField(x, y)) > 0) {
                lake[k] = 1;
                cover[k] = 1;
                if (i < minI) minI = i;
                if (j < minJ) minJ = j;
                if (i > maxI) maxI = i;
                if (j > maxJ) maxJ = j;
            }
        }
        if (j > 0 && j % 32 === 0) await yieldFn();
    }
    const rgb = new Uint8ClampedArray(width * height * 3);
    if (maxI < 0) return { width, height, rgb, cover };

    // Land seeds sit just outside the shore. Two canvas pixels covers the
    // 8-neighbour step the distance pass reads.
    const shore = expandBounds(minI, minJ, maxI, maxJ, 2, width, height);
    const water = { minI, minJ, maxI, maxJ };
    const dist = await shoreDistance(lake, width, height, RES, shore, (i, j) => {
        const x = (i + 0.5) / RES, y = (j + 0.5) / RES;
        if (lake[j * width + i]) return false;
        // River water is not land, and the map edge is not a shore.
        if (finite(riverField(x, y)) > 0) return false;
        return insideMap(originX + x, originY + y);
    }, yieldFn);

    const depth = depthScale(lake, dist, width, height);

    for (let j = water.minJ; j <= water.maxJ; j++) {
        for (let i = water.minI; i <= water.maxI; i++) {
            const k = j * width + i;
            if (!lake[k]) continue;
            const x = (i + 0.5) / RES, y = (j + 0.5) / RES;
            const mapX = originX + x, mapY = originY + y;
            const D = depth[k] || W;
            const wobble = smoothNoise(mapX / NOISE_SCALE, mapY / NOISE_SCALE, seed + 404) * NOISE_WOBBLE;
            const t = smoothstep(0, D, Math.max(0, dist[k] + wobble));
            const col = mix(SHORE, CENTER, t);
            const p = k * 3;
            rgb[p] = col[0];
            rgb[p + 1] = col[1];
            rgb[p + 2] = col[2];
        }
        if (j > water.minJ && j % 32 === 0) await yieldFn();
    }

    if (req.images.blurs.length) await applyMottling(rgb, lake, width, height, RES, originX, originY, seed, req.images.blurs, water, yieldFn);
    if (req.images.textures.length) await applyBrushStrokes(rgb, lake, width, height, RES, originX, originY, seed, req.images.textures, water, yieldFn);
    await applyGrain(rgb, lake, width, height, RES, originX, originY, seed, water, yieldFn);

    return { width, height, rgb, cover };
}

type PixelBounds = { minI: number; minJ: number; maxI: number; maxJ: number };

function expandBounds(
    minI: number,
    minJ: number,
    maxI: number,
    maxJ: number,
    pad: number,
    width: number,
    height: number,
): PixelBounds {
    return {
        minI: Math.max(0, minI - pad),
        minJ: Math.max(0, minJ - pad),
        maxI: Math.min(width - 1, maxI + pad),
        maxJ: Math.min(height - 1, maxJ + pad),
    };
}

/** Distance in map px to the nearest land seed. Off-map cells and river water are not seeds. */
async function shoreDistance(
    lake: Uint8Array,
    width: number,
    height: number,
    RES: number,
    bounds: PixelBounds,
    isLand: (i: number, j: number) => boolean,
    yieldFn: () => Promise<void>,
) {
    const inf = 1e6;
    const dist = new Float32Array(width * height);
    dist.fill(inf);
    for (let j = bounds.minJ; j <= bounds.maxJ; j++) {
        for (let i = bounds.minI; i <= bounds.maxI; i++) {
            const k = j * width + i;
            if (!lake[k] && isLand(i, j)) dist[k] = 0;
        }
        if (j > bounds.minJ && j % 32 === 0) await yieldFn();
    }

    const at = (i: number, j: number) => dist[j * width + i];
    const set = (i: number, j: number, v: number) => {
        const k = j * width + i;
        if (v < dist[k]) dist[k] = v;
    };

    for (let pass = 0; pass < 2; pass++) {
        for (let j = bounds.minJ; j <= bounds.maxJ; j++) {
            for (let i = bounds.minI; i <= bounds.maxI; i++) {
                if (!lake[j * width + i]) continue;
                if (i > 0) set(i, j, at(i - 1, j) + 1);
                if (j > 0) set(i, j, at(i, j - 1) + 1);
                if (i > 0 && j > 0) set(i, j, at(i - 1, j - 1) + 1.414);
                if (i + 1 < width && j > 0) set(i, j, at(i + 1, j - 1) + 1.414);
            }
            if (j > bounds.minJ && j % 48 === 0) await yieldFn();
        }
        for (let j = bounds.maxJ; j >= bounds.minJ; j--) {
            for (let i = bounds.maxI; i >= bounds.minI; i--) {
                if (!lake[j * width + i]) continue;
                if (i + 1 < width) set(i, j, at(i + 1, j) + 1);
                if (j + 1 < height) set(i, j, at(i, j + 1) + 1);
                if (i + 1 < width && j + 1 < height) set(i, j, at(i + 1, j + 1) + 1.414);
                if (i > 0 && j + 1 < height) set(i, j, at(i - 1, j + 1) + 1.414);
            }
            if (j % 48 === 0) await yieldFn();
        }
    }

    const mapDist = new Float32Array(width * height);
    for (let k = 0; k < dist.length; k++) mapDist[k] = lake[k] ? dist[k] / RES : 0;
    return mapDist;
}

/** D for each lake pixel: 70% of that lake's farthest shore distance, capped at 10W. */
function depthScale(lake: Uint8Array, dist: Float32Array, width: number, height: number) {
    const label = new Int32Array(width * height);
    const D = new Float32Array(width * height);
    let next = 1;
    const stack: number[] = [];

    for (let start = 0; start < lake.length; start++) {
        if (!lake[start] || label[start]) continue;
        const id = next++;
        let farthest = 0;
        stack.push(start);
        label[start] = id;
        const members: number[] = [];
        while (stack.length) {
            const k = stack.pop()!;
            members.push(k);
            if (dist[k] > farthest) farthest = dist[k];
            const i = k % width, j = (k - i) / width;
            const tryPush = (n: number) => {
                if (!lake[n] || label[n]) return;
                label[n] = id;
                stack.push(n);
            };
            if (i > 0) tryPush(k - 1);
            if (i + 1 < width) tryPush(k + 1);
            if (j > 0) tryPush(k - width);
            if (j + 1 < height) tryPush(k + width);
            if (i > 0 && j > 0) tryPush(k - width - 1);
            if (i + 1 < width && j > 0) tryPush(k - width + 1);
            if (i > 0 && j + 1 < height) tryPush(k + width - 1);
            if (i + 1 < width && j + 1 < height) tryPush(k + width + 1);
        }
        const scale = Math.min(MAX_D, Math.max(farthest * 0.7, 1e-3));
        for (const k of members) D[k] = scale;
    }
    return D;
}

function stampLayer(width: number, height: number) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    return { canvas, ctx: canvas.getContext("2d")! };
}

let stampScratch: HTMLCanvasElement | null = null;

/** Blur one stamp on a small canvas, then place it. Same transform order as the old full-canvas stamp. */
function drawBlurredStamp(
    dest: CanvasRenderingContext2D,
    image: HTMLImageElement,
    cx: number,
    cy: number,
    dw: number,
    dh: number,
    rotate: number,
    flip: boolean,
    blurPx: number,
    alpha: number,
) {
    const pad = Math.ceil(blurPx * 3) + 2;
    const span = Math.ceil(Math.hypot(dw, dh)) + pad * 2;
    if (!stampScratch) stampScratch = document.createElement("canvas");
    if (stampScratch.width !== span || stampScratch.height !== span) {
        stampScratch.width = span;
        stampScratch.height = span;
    }
    const ctx = stampScratch.getContext("2d")!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, span, span);
    ctx.translate(span / 2, span / 2);
    ctx.rotate(rotate);
    if (flip) ctx.scale(-1, 1);
    ctx.filter = `blur(${blurPx}px)`;
    ctx.globalAlpha = alpha;
    ctx.drawImage(image, -dw / 2, -dh / 2, dw, dh);
    dest.drawImage(stampScratch, cx - span / 2, cy - span / 2);
}

async function forEachStamp(
    wPx: number,
    hPx: number,
    RES: number,
    originX: number,
    originY: number,
    cell: number,
    seed: number,
    visit: (mapX: number, mapY: number, rand: (n: number) => number) => void,
    yieldFn: () => Promise<void>,
    reachPx = 0,
    bounds?: PixelBounds,
) {
    const mapW = wPx / RES, mapH = hPx / RES;
    const x0 = Math.floor((originX - cell) / cell);
    const y0 = Math.floor((originY - cell) / cell);
    const x1 = Math.ceil((originX + mapW + cell) / cell);
    const y1 = Math.ceil((originY + mapH + cell) / cell);
    let stamps = 0;
    for (let gy = y0; gy <= y1; gy++) {
        for (let gx = x0; gx <= x1; gx++) {
            const rand = (n: number) => hash(gx, gy, seed + n * 19);
            const mapX = (gx + rand(1)) * cell;
            const mapY = (gy + rand(2)) * cell;
            if (bounds) {
                const cx = (mapX - originX) * RES;
                const cy = (mapY - originY) * RES;
                if (cx < bounds.minI - reachPx || cx > bounds.maxI + reachPx) continue;
                if (cy < bounds.minJ - reachPx || cy > bounds.maxJ + reachPx) continue;
            }
            visit(mapX, mapY, rand);
            stamps++;
            if (stamps % 6 === 0) await yieldFn();
        }
    }
}

/** Stamp centers this far outside the water can still paint into it. */
function stampReach(sizePx: number, blurPx: number) {
    const pad = Math.ceil(blurPx * 3) + 2;
    return Math.ceil(Math.hypot(sizePx, sizePx) / 2) + pad;
}

function readStampBox(ctx: CanvasRenderingContext2D, bounds: PixelBounds) {
    const boxW = bounds.maxI - bounds.minI + 1;
    const boxH = bounds.maxJ - bounds.minJ + 1;
    return {
        boxW,
        data: ctx.getImageData(bounds.minI, bounds.minJ, boxW, boxH).data,
    };
}

function maxImageAspect(images: HTMLImageElement[]) {
    return images.reduce((max, image) => Math.max(
        max,
        image.naturalHeight / Math.max(1, image.naturalWidth),
        image.naturalWidth / Math.max(1, image.naturalHeight),
    ), 1);
}

/** Soft blotches from the land blur shapes, 6W to 10W across, at 3% lightness. */
async function applyMottling(
    rgb: Uint8ClampedArray,
    lake: Uint8Array,
    width: number,
    height: number,
    RES: number,
    originX: number,
    originY: number,
    seed: number,
    blurs: HTMLImageElement[],
    bounds: PixelBounds,
    yieldFn: () => Promise<void>,
) {
    const light = stampLayer(width, height);
    const dark = stampLayer(width, height);
    const cell = 8 * W;
    const reach = stampReach(10 * W * RES * maxImageAspect(blurs), 0.9 * W * RES);

    await forEachStamp(width, height, RES, originX, originY, cell, seed + 811, (mapX, mapY, rand) => {
        const image = blurs[Math.floor(rand(3) * blurs.length) % blurs.length];
        const size = (6 + rand(4) * 4) * W * RES;
        const aspect = image.naturalHeight / Math.max(1, image.naturalWidth);
        const dw = size;
        const dh = size * aspect;
        const cx = (mapX - originX) * RES;
        const cy = (mapY - originY) * RES;
        const ctx = rand(5) < 0.5 ? light.ctx : dark.ctx;
        drawBlurredStamp(
            ctx,
            image,
            cx,
            cy,
            dw,
            dh,
            rand(6) * Math.PI * 2,
            rand(7) < 0.5,
            (0.55 + rand(8) * 0.35) * W * RES,
            0.7,
        );
    }, yieldFn, reach, bounds);

    const lightBox = readStampBox(light.ctx, bounds);
    const darkBox = readStampBox(dark.ctx, bounds);
    for (let j = bounds.minJ; j <= bounds.maxJ; j++) {
        for (let i = bounds.minI; i <= bounds.maxI; i++) {
            const k = j * width + i;
            if (!lake[k]) continue;
            const a = ((j - bounds.minJ) * lightBox.boxW + (i - bounds.minI)) * 4;
            const net = clamp01(lightBox.data[a + 3] / 255) - clamp01(darkBox.data[a + 3] / 255);
            if (Math.abs(net) < 0.01) continue;
            const p = k * 3;
            const shifted = varyLightness([rgb[p], rgb[p + 1], rgb[p + 2]], net * 0.03);
            rgb[p] = shifted[0];
            rgb[p + 1] = shifted[1];
            rgb[p + 2] = shifted[2];
        }
    }
}

/** Short texture strokes, kept roughly horizontal, at 6% to 8% opacity. */
async function applyBrushStrokes(
    rgb: Uint8ClampedArray,
    lake: Uint8Array,
    width: number,
    height: number,
    RES: number,
    originX: number,
    originY: number,
    seed: number,
    textures: HTMLImageElement[],
    bounds: PixelBounds,
    yieldFn: () => Promise<void>,
) {
    const light = stampLayer(width, height);
    const dark = stampLayer(width, height);
    const cell = 2.4 * W;
    const reach = stampReach(4.2 * W * RES * Math.max(1, maxImageAspect(textures) * 0.6), 0.04 * W * RES);

    await forEachStamp(width, height, RES, originX, originY, cell, seed + 1201, (mapX, mapY, rand) => {
        if (rand(3) < 0.28) return;
        const image = textures[Math.floor(rand(4) * textures.length) % textures.length];
        // Scale the stamp so the marks inside it land near 1W–3W long and about 0.2W wide.
        const dw = (2.4 + rand(5) * 1.8) * W * RES;
        const dh = dw * (image.naturalHeight / Math.max(1, image.naturalWidth)) * (0.42 + rand(6) * 0.18);
        const cx = (mapX - originX) * RES;
        const cy = (mapY - originY) * RES;
        const tilt = ((rand(7) - 0.5) * 16 * Math.PI) / 180;
        const ctx = rand(9) < 0.5 ? light.ctx : dark.ctx;
        drawBlurredStamp(
            ctx,
            image,
            cx,
            cy,
            dw,
            dh,
            tilt,
            rand(8) < 0.5,
            0.04 * W * RES,
            0.06 + rand(10) * 0.02,
        );
    }, yieldFn, reach, bounds);

    const lightBox = readStampBox(light.ctx, bounds);
    const darkBox = readStampBox(dark.ctx, bounds);
    for (let j = bounds.minJ; j <= bounds.maxJ; j++) {
        for (let i = bounds.minI; i <= bounds.maxI; i++) {
            const k = j * width + i;
            if (!lake[k]) continue;
            const a = ((j - bounds.minJ) * lightBox.boxW + (i - bounds.minI)) * 4;
            const p = k * 3;
            let col: RGB = [rgb[p], rgb[p + 1], rgb[p + 2]];
            const lightT = lightBox.data[a + 3] / 255;
            const darkT = darkBox.data[a + 3] / 255;
            if (lightT > 0.01) col = mix(col, varyLightness(col, 0.12), lightT);
            if (darkT > 0.01) col = mix(col, varyLightness(col, -0.12), darkT);
            rgb[p] = col[0];
            rgb[p + 1] = col[1];
            rgb[p + 2] = col[2];
        }
    }
}

/** Fine paper grain, 1 to 2 map pixels, lightness varied by 2%. */
async function applyGrain(
    rgb: Uint8ClampedArray,
    lake: Uint8Array,
    width: number,
    height: number,
    RES: number,
    originX: number,
    originY: number,
    seed: number,
    bounds: PixelBounds,
    yieldFn: () => Promise<void>,
) {
    for (let j = bounds.minJ; j <= bounds.maxJ; j++) {
        for (let i = bounds.minI; i <= bounds.maxI; i++) {
            const k = j * width + i;
            if (!lake[k]) continue;
            const mapX = originX + (i + 0.5) / RES;
            const mapY = originY + (j + 0.5) / RES;
            const fine = hash(Math.floor(mapX), Math.floor(mapY), seed + 1703) * 2 - 1;
            const coarse = hash(Math.floor(mapX / 2), Math.floor(mapY / 2), seed + 1901) * 2 - 1;
            const n = fine * 0.65 + coarse * 0.35;
            const p = k * 3;
            const shifted = varyLightness([rgb[p], rgb[p + 1], rgb[p + 2]], n * 0.02);
            rgb[p] = shifted[0];
            rgb[p + 1] = shifted[1];
            rgb[p + 2] = shifted[2];
        }
        if (j > bounds.minJ && j % 32 === 0) await yieldFn();
    }
}
