import { fbm, type Lake } from "./lakeGeometry";
import type { TerrainRGB } from "@hexforge/common/utilities/terrainBaseColor";

type RGB = [number, number, number];

export const LAKE_STYLE = {
    shallow: [86, 116, 136] as RGB,
    deep: [44, 68, 92] as RGB,
    foam: [226, 236, 240] as RGB,
    ink: [105, 105, 105] as RGB,  
    sand: [214, 200, 156] as RGB,
    wetSand: [176, 164, 124] as RGB,

    beachWidth: 7,        // max beach width in map px (keep below the lake's `inset`)
    beachScale: 1 / 40,   // lower = longer, rarer beach stretches
    beachCoverage: 0.12,  // noise threshold: higher = less beach

    deepStart: 6,         // how far from shore the water starts to darken
    deepRange: 16,        // how quickly it reaches full depth
    deepNoise: 8,         // how much the deep area wanders (0 = pure distance from shore)

    foamWidth: 4,
    outlineWidth: 1.1,

    // Wave strokes: shore only
    shoreStrokes: 1 / 220,
    strokeAlpha: 0.4,
    strokeWidth: 1.2,
    strokeMinDist: 3,
    strokeMaxDist: 8,

    // Swamp
    swampFadeIn: -8,       // field value where the swamp starts to appear
    swampFadeFull: 10,     // field value where it is fully opaque (bigger gap = longer fade)
    swampFadeNoise: 6,     // how ragged the fade is
    swampOpacity: 0.92,    // max opacity of swamp water
    blotchScale: 1 / 16,   // lower = bigger color blotches
    blotchDetail: 0.12,    // 0 = smooth blotches, higher = more speckled
    blotchSoftness: 0.5,   // bigger = longer, softer color transitions
    blotchContrast: 0.8,   // 1 = full range of both colors, lower = colors pulled toward each other
};

function hexToRgb(hex: string): RGB {
    let h = hex.replace("#", "");
    if (h.length === 3) h = h.split("").map(c => c + c).join("");
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (a: number, b: number, v: number) => {
    const t = clamp01((v - a) / (b - a));
    return t * t * (3 - 2 * t);
};
const mix = (a: RGB, b: RGB, t: number): RGB => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
];

function mulberry32(seed: number) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Paints the whole lake: pixels first, then wave strokes on top. */
export function paintLake(
    ctx: CanvasRenderingContext2D,
    lake: Lake,
    field: (x: number, y: number) => number,
    swampMask: (x: number, y: number) => number,
    seed: number,
    RES: number,
    swampColors: [string, string],
    islandLand: (x: number, y: number) => number = () => 0,
    islandLandColor: (x: number, y: number) => TerrainRGB = () => [127, 137, 106]
) {
    const S = LAKE_STYLE;
    const swampA = hexToRgb(swampColors[0]);
    const swampB = hexToRgb(swampColors[1]);
    const W = lake.w * RES, H = lake.h * RES;
    const img = ctx.createImageData(W, H);

    // ---------- pixel pass ----------
    for (let j = 0; j < H; j++) {
        for (let i = 0; i < W; i++) {
            const x = (i + 0.5) / RES, y = (j + 0.5) / RES;
            const f = field(x, y);
            if (f === -Infinity) continue;

            const s = swampMask(x, y);   // 0 = water, 1 = swamp
            const w = 1 - s;             // how much "water look" applies here
            const land = islandLand(x, y);

            let r = 0, g = 0, b = 0, A = 0;
            const over = (c: RGB, a: number) => {
                if (a <= 0) return;
                const outA = a + A * (1 - a);
                r = (c[0] * a + r * A * (1 - a)) / outA;
                g = (c[1] * a + g * A * (1 - a)) / outA;
                b = (c[2] * a + b * A * (1 - a)) / outA;
                A = outA;
            };

            // ----- island land fill (opaque canvas land, hides hex-tile seams) -----
            if (land > 0) {
                const landCol = islandLandColor(x, y);
                // Fully opaque once land is established so under-canvas blur
                // can't show through soft island edges.
                over(landCol, land > 0.5 ? 1 : clamp01(land * RES));
            }

            // ----- body: water and swamp layers, cross-faded by `s` -----
            // Water layer
            let waterAlpha = 0;
            let waterCol: RGB = S.shallow;
            if (f > 0 && w > 0) {
                const depth = f + fbm(x / 30, y / 30, seed + 333) * S.deepNoise;
                const t = smooth(S.deepStart, S.deepStart + S.deepRange, depth);
                waterCol = mix(S.shallow, S.deep, t);
                // Keep a thin AA fringe, but stay nearly opaque so under-layer
                // land blurs don't read as a muddy halo under the shore.
                waterAlpha = Math.max(clamp01(f * RES + 0.5), 0.9);
            }

            // Swamp layer: no hard edge, it fades out with raggedness
            let swampAlpha = 0;
            let swampCol: RGB = swampA;
            if (s > 0) {
                const n = fbm(x / 10, y / 10, seed + 601);
                swampAlpha =
                    smooth(
                        S.swampFadeIn + n * S.swampFadeNoise,
                        S.swampFadeFull + n * S.swampFadeNoise,
                        f
                    ) * S.swampOpacity;

                const blotch =
                    fbm(x * S.blotchScale, y * S.blotchScale, seed + 501) +
                    fbm(x / 6, y / 6, seed + 502) * S.blotchDetail;
                const bt = smooth(-S.blotchSoftness, S.blotchSoftness, blotch);
                swampCol = mix(swampA, swampB, 0.5 + (bt - 0.5) * S.blotchContrast);
            }

            const wPart = waterAlpha * w;
            const sPart = swampAlpha * s;
            const bodyA = wPart + sPart;
            if (bodyA > 0) {
                const col: RGB = [
                    (waterCol[0] * wPart + swampCol[0] * sPart) / bodyA,
                    (waterCol[1] * wPart + swampCol[1] * sPart) / bodyA,
                    (waterCol[2] * wPart + swampCol[2] * sPart) / bodyA,
                ];
                over(col, clamp01(bodyA));
            }

            // ----- water-only details, faded out as swamp takes over -----
            if (w > 0) {
                // Beach stretches
                const beachNoise = fbm(x * S.beachScale, y * S.beachScale, seed + 777);
                const stretch = smooth(S.beachCoverage, S.beachCoverage + 0.25, beachNoise);

                // Foam along the shore, weaker over beaches
                if (f > 0) {
                    const edge = clamp01(1 - (f - S.outlineWidth) / S.foamWidth);
                    const breakup = smooth(-0.15, 0.3, fbm(x / 8, y / 8, seed + 55));
                    over(S.foam, edge * breakup * (1 - 0.6 * stretch) * 0.75 * w);
                }

                // Beach: a sand band just outside the water edge
                const bw = S.beachWidth * stretch;
                if (f <= 0 && f > -bw) {
                    const grain = fbm(x / 2.5, y / 2.5, seed + 91) * 0.08;
                    const wet = smooth(-3, 0, f);
                    const sand = mix(S.sand, S.wetSand, wet);
                    over(
                        [sand[0] * (1 + grain), sand[1] * (1 + grain), sand[2] * (1 + grain)],
                        clamp01((f + bw) * RES * 0.5) * clamp01(-f * RES + 0.5 + 0.5) * w
                    );
                }

                // Outline centered on the water edge: solid, with a ~1px anti-aliased edge
                over(S.ink, clamp01((S.outlineWidth - Math.abs(f)) * RES + 0.5) * w);
            }

            const k = (j * W + i) * 4;
            img.data[k] = r;
            img.data[k + 1] = g;
            img.data[k + 2] = b;
            img.data[k + 3] = A * 255;
        }
    }
    ctx.putImageData(img, 0, 0);

    // ---------- wave strokes (shore only, never in swamp) ----------
    const rng = mulberry32(seed * 31 + 5);
    ctx.save();
    ctx.scale(RES, RES);

    const grad = (x: number, y: number): [number, number] | null => {
        const e = 1.5;
        const gx = field(x + e, y) - field(x - e, y);
        const gy = field(x, y + e) - field(x, y - e);
        const m = Math.hypot(gx, gy);
        return Number.isFinite(m) && m > 0 ? [gx / m, gy / m] : null;
    };

    const stroke = (x: number, y: number, steps: number) => {
        const dir = rng() < 0.5 ? -1 : 1;
        const curl = (rng() - 0.5) * 0.2;
        const pts: [number, number][] = [[x, y]];
        let ang = 0;
        for (let s = 0; s < steps; s++) {
            const gr = grad(x, y);
            if (!gr) break;
            const base = Math.atan2(gr[0] * dir, -gr[1] * dir); // tangent to the contour
            ang += curl;
            x += Math.cos(base + ang) * 2;
            y += Math.sin(base + ang) * 2;
            const f = field(x, y);
            if (!(f > S.strokeMinDist && f < S.strokeMaxDist)) break;
            if (swampMask(x, y) > 0.3) break;
            pts.push([x, y]);
        }
        if (pts.length < 4) return;

        const left: [number, number][] = [];
        const right: [number, number][] = [];
        for (let i = 0; i < pts.length; i++) {
            const p0 = pts[Math.max(0, i - 1)], p1 = pts[Math.min(pts.length - 1, i + 1)];
            const tx = p1[0] - p0[0], ty = p1[1] - p0[1];
            const m = Math.hypot(tx, ty) || 1;
            const nx = -ty / m, ny = tx / m;
            const t = i / (pts.length - 1);
            const hw = (S.strokeWidth / 2) * Math.sin(Math.PI * t);
            left.push([pts[i][0] + nx * hw, pts[i][1] + ny * hw]);
            right.push([pts[i][0] - nx * hw, pts[i][1] - ny * hw]);
        }
        ctx.fillStyle = `rgba(${S.foam[0]},${S.foam[1]},${S.foam[2]},${S.strokeAlpha})`;
        ctx.beginPath();
        ctx.moveTo(left[0][0], left[0][1]);
        for (const p of left) ctx.lineTo(p[0], p[1]);
        for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
        ctx.closePath();
        ctx.fill();
    };

    const area = lake.w * lake.h;
    for (let n = 0; n < area * S.shoreStrokes; n++) {
        const x = rng() * lake.w, y = rng() * lake.h;
        const f = field(x, y);
        if (f > S.strokeMinDist && f < S.strokeMaxDist && swampMask(x, y) < 0.3) {
            stroke(x, y, 5 + Math.floor(rng() * 7));
        }
    }
    ctx.restore();
}