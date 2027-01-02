import type { WaterField } from "./inkedWater";

export type YieldFn = () => Promise<void>;

export interface RasterGrid {
    grid: Float32Array;
    gw: number;
    gh: number;
    step: number;
}

export type RasterField = WaterField & { raster: RasterGrid };

const YIELD_BUDGET_MS = 8;
let lastYieldAt = 0;

export function yieldToFrame(): Promise<void> {
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    // Measure work since the previous yield finished. The frame wait itself
    // must not count, or every checkpoint would miss the budget and wait again.
    if (lastYieldAt > 0 && now - lastYieldAt < YIELD_BUDGET_MS) return Promise.resolve();
    return new Promise(resolve => {
        const done = () => {
            lastYieldAt = typeof performance !== "undefined" ? performance.now() : Date.now();
            resolve();
        };
        if (typeof requestAnimationFrame === "function") requestAnimationFrame(done);
        else setTimeout(done, 0);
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

export function rasterOf(field: WaterField): RasterGrid | undefined {
    return (field as RasterField).raster;
}

/** Sample a field onto a grid, yielding between row bands so the page can paint. */
export async function rasterizeField(
    field: WaterField,
    w: number,
    h: number,
    step = 1,
    yieldFn: YieldFn = yieldToFrame,
    band = 24,
): Promise<RasterField> {
    const gw = Math.ceil(w / step) + 1;
    const gh = Math.ceil(h / step) + 1;
    const grid = new Float32Array(gw * gh);
    for (let j = 0; j < gh; j++) {
        for (let i = 0; i < gw; i++) {
            grid[j * gw + i] = finite(field(i * step, j * step));
        }
        if (j > 0 && j % band === 0) await yieldFn();
    }
    const sampled = ((x: number, y: number) => sampleGrid(grid, gw, gh, x / step, y / step)) as RasterField;
    sampled.raster = { grid, gw, gh, step };
    return sampled;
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
