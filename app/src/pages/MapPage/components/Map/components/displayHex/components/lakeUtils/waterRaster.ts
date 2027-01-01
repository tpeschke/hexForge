import type { WaterField } from "./inkedWater";

export type YieldFn = () => Promise<void>;

export function yieldToFrame(): Promise<void> {
    return new Promise(resolve => {
        if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => resolve());
        else setTimeout(resolve, 0);
    });
}

function finite(v: number) {
    return Number.isFinite(v) ? v : -1e6;
}

function sampleGrid(grid: Float32Array, gw: number, gh: number, x: number, y: number) {
    const fx = Math.max(0, Math.min(gw - 1.001, x));
    const fy = Math.max(0, Math.min(gh - 1.001, y));
    const i = Math.floor(fx), j = Math.floor(fy);
    const u = fx - i, v = fy - j;
    const a = grid[j * gw + i], b = grid[j * gw + i + 1];
    const c = grid[(j + 1) * gw + i], d = grid[(j + 1) * gw + i + 1];
    return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
}

/** Sample a field onto a grid, yielding between row bands so the page can paint. */
export async function rasterizeField(
    field: WaterField,
    w: number,
    h: number,
    step = 1,
    yieldFn: YieldFn = yieldToFrame,
    band = 24,
): Promise<WaterField> {
    const gw = Math.ceil(w / step) + 1;
    const gh = Math.ceil(h / step) + 1;
    const grid = new Float32Array(gw * gh);
    for (let j = 0; j < gh; j++) {
        for (let i = 0; i < gw; i++) {
            grid[j * gw + i] = finite(field(i * step, j * step));
        }
        if (j > 0 && j % band === 0) await yieldFn();
    }
    return (x, y) => sampleGrid(grid, gw, gh, x / step, y / step);
}

const rasterCache = new Map<string, WaterField>();
const RASTER_CACHE_LIMIT = 16;

export function cachedRaster(key: string) {
    return rasterCache.get(key);
}

export function rememberRaster(key: string, field: WaterField) {
    rasterCache.set(key, field);
    if (rasterCache.size > RASTER_CACHE_LIMIT) {
        const oldest = rasterCache.keys().next().value;
        if (oldest) rasterCache.delete(oldest);
    }
}
