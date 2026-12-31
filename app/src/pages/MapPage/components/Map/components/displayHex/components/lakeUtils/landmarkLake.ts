import HexInfo from "@hexforge/common/interfaces/hex";
import {
  DEFAULT_COASTLINE,
  type CoastlineRoughness,
} from "@hexforge/common/interfaces/hexInnards/coastline";
import {
  LAKE,
  LAKES,
  isLakeLandmark,
} from "@hexforge/common/interfaces/hexInnards/landmarks";
import { MARSH, WATER } from "@hexforge/common/interfaces/hexInnards/terrain";
import {
  islandCoastParams,
  resolveCoastline,
} from "@hexforge/common/utilities/coastlineParams";
import {
  HEX_H,
  HEX_W,
  fbm,
  hash,
  hexOrigin,
  type CenterOffset,
  type Lake,
} from "./lakeGeometry";

export { HEX_H, HEX_W };

type Pt = [number, number];

export type LandmarkLakeKind = typeof LAKE | typeof LAKES;

/** One landmark lake group painted onto a land hex. */
export interface LandmarkLake {
  id: number;
  hexIndex: number;
  kind: LandmarkLakeKind;
  roughness: CoastlineRoughness;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Hex centre relative to the canvas origin. */
  cx: number;
  cy: number;
}

interface WaterBlob {
  cx: number;
  cy: number;
  r0: number;
  sx: number;
  sy: number;
  angle: number;
  a1: number;
  a2: number;
  a3: number;
  p1: number;
  p2: number;
  p3: number;
  noiseAmp: number;
  shore: number;
  seed: number;
}

function hexCorners([cx, cy]: Pt): Pt[] {
  return [
    [cx + HEX_W, cy],
    [cx + HEX_W / 2, cy + HEX_H],
    [cx - HEX_W / 2, cy + HEX_H],
    [cx - HEX_W, cy],
    [cx - HEX_W / 2, cy - HEX_H],
    [cx + HEX_W / 2, cy - HEX_H],
  ];
}

function inPoly(x: number, y: number, poly: Pt[]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0],
      yi = poly[i][1];
    const xj = poly[j][0],
      yj = poly[j][1];
    const hit =
      yi > y !== yj > y &&
      x < ((xj - xi) * (y - yi)) / (yj - yi + Number.EPSILON) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}

function distToHexEdge(x: number, y: number, poly: Pt[]) {
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const abx = b[0] - a[0];
    const aby = b[1] - a[1];
    const lenSq = abx * abx + aby * aby || 1;
    const t = Math.max(
      0,
      Math.min(1, ((x - a[0]) * abx + (y - a[1]) * aby) / lenSq)
    );
    const px = a[0] + abx * t;
    const py = a[1] + aby * t;
    best = Math.min(best, Math.hypot(x - px, y - py));
  }
  return best;
}

/** Flat 0–1 from hash (not fbm-biased). */
function unit(seed: number, salt: number) {
  return hash(salt, salt * 17 + 3, seed);
}

export function isLandmarkLakeHex(hex: HexInfo): boolean {
  return (
    isLakeLandmark(hex.groundCover.landmark) &&
    hex.groundCover.background !== WATER &&
    hex.groundCover.background !== MARSH
  );
}

export function buildLandmarkLakes(
  hexes: HexInfo[],
  hexesPerRow: number,
  offset: CenterOffset
): LandmarkLake[] {
  const ponds: LandmarkLake[] = [];
  const pad = 10;

  for (const hex of hexes) {
    if (!isLandmarkLakeHex(hex)) continue;
    const kind = hex.groundCover.landmark as LandmarkLakeKind;
    const [ox, oy] = hexOrigin(hex.index, hexesPerRow);
    const absCx = ox + offset.dx;
    const absCy = oy + offset.dy;
    const poly = hexCorners([absCx, absCy]);
    const xs = poly.map((p) => p[0]);
    const ys = poly.map((p) => p[1]);
    const x = Math.floor(Math.min(...xs) - pad);
    const y = Math.floor(Math.min(...ys) - pad);
    const w = Math.ceil(Math.max(...xs) + pad) - x;
    const h = Math.ceil(Math.max(...ys) + pad) - y;

    ponds.push({
      id: hex.index,
      hexIndex: hex.index,
      kind,
      roughness: resolveCoastline(hex.groundCover.islandCoastline),
      x,
      y,
      w,
      h,
      cx: absCx - x,
      cy: absCy - y,
    });
  }

  return ponds;
}

/** Minimal Lake dims so paintLake can size the canvas. */
export function landmarkLakeAsLake(pond: LandmarkLake): Lake {
  return {
    id: pond.id,
    hexIds: [pond.hexIndex],
    x: pond.x,
    y: pond.y,
    w: pond.w,
    h: pond.h,
    polys: [],
    marshPolys: [],
    islands: [],
    islandMasses: [],
    archipelagos: [],
    shoreEdges: [],
    openEdges: [],
    spines: [],
    outline: { water: [], coast: {}, rivers: [], shiftX: 0, shiftY: 0 },
  };
}

/**
 * Positive inside a pond. Shore irregularity is angular only — cartesian shore
 * noise (as on islands) would spawn detached water speckles that read as
 * extra lakes.
 */
function pondEdge(x: number, y: number, b: WaterBlob) {
  const dx = x - b.cx;
  const dy = y - b.cy;
  const c = Math.cos(b.angle);
  const s = Math.sin(b.angle);
  // Mild domain warp, capped so ponds stay separated.
  const warp = Math.min(b.r0 * 0.12, 2.2 + b.noiseAmp * b.r0 * 0.35);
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
    fbm(Math.cos(ang) * 1.7, Math.sin(ang) * 1.7, b.seed + 9) * b.noiseAmp +
    fbm(Math.cos(ang) * 3.1, Math.sin(ang) * 3.1, b.seed + 15) *
      (b.shore / Math.max(4, b.r0));
  const dist = Math.hypot(lx * b.sx, ly * b.sy);
  return b.r0 * radial - dist;
}

function makeBlob(
  cx: number,
  cy: number,
  r0: number,
  blobSeed: number,
  roughness: CoastlineRoughness,
  /** Multi-lakes: quieter shores so ponds don't fuse or equalize in area. */
  compact = false
): WaterBlob {
  const coast = islandCoastParams(roughness);
  const harm = coast.harmonicScale * (compact ? 0.7 : 1);
  const n = (k: number) => fbm(cx * 0.1 + k, cy * 0.1, blobSeed + k);
  const stretchAmt = harm < 0.05 ? 1 : 0.78 + 0.36 * (n(1) * 0.5 + 0.5);
  const stretch = 1 + (stretchAmt - 1) * Math.min(1, harm);
  const quiet = compact ? 0.45 : 1;
  return {
    cx,
    cy,
    r0,
    sx: stretch,
    sy: 1 / stretch,
    angle: (n(2) * 0.5 + 0.5) * Math.PI,
    a1: (0.10 + 0.16 * (n(3) * 0.5 + 0.5)) * harm,
    a2: (0.07 + 0.12 * (n(4) * 0.5 + 0.5)) * harm,
    a3: (0.03 + 0.08 * (n(5) * 0.5 + 0.5)) * harm,
    p1: n(6) * Math.PI,
    p2: n(7) * Math.PI,
    p3: n(8) * Math.PI,
    noiseAmp:
      (0.07 + 0.09 * (n(9) * 0.5 + 0.5)) * coast.noiseAmpScale * quiet,
    shore: coast.islandWobble * (compact ? 0.28 : 0.55 + 0.4 * (n(10) * 0.5 + 0.5)),
    seed: blobSeed + 77,
  };
}

/**
 * Distinct size multipliers for multi-lakes — no two share a tier, so none
 * read as the same size. Small jitter stays inside the tier gap.
 */
function multiSizeTiers(count: 3 | 5, seed: number): number[] {
  // Compact radii (fractions of HEX_H) so 3/5 ponds fit with a water gap.
  const means =
    count === 3
      ? [0.34, 0.24, 0.15]
      : [0.28, 0.22, 0.17, 0.13, 0.10];
  const gap = count === 3 ? 0.035 : 0.02;
  return means.map((mean, i) => {
    const jitter = (unit(seed, 40 + i) - 0.5) * gap;
    return Math.max(0.09, mean + jitter);
  });
}

function placeMultiLakes(
  hx: number,
  hy: number,
  seed: number,
  roughness: CoastlineRoughness
): WaterBlob[] {
  const count: 3 | 5 = unit(seed, 1) < 0.5 ? 3 : 5;
  // Descending radii; shuffle only which ring slot each size occupies.
  const radii = multiSizeTiers(count, seed)
    .sort((a, b) => b - a)
    .map((m) => HEX_H * m);
  const slotOrder = Array.from({ length: count }, (_, i) => i).sort(
    (a, b) => unit(seed, 80 + a) - unit(seed, 80 + b)
  );

  const minWater = 5.2 + roughness * 0.15;
  const baseAngle = unit(seed, 2) * Math.PI * 2;

  // Ring radius large enough that neighbouring ponds keep a water corridor.
  let ring = HEX_W * (count === 3 ? 0.36 : 0.34);
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count;
    const need = radii[i] + radii[j] + minWater;
    const chordFactor = 2 * Math.sin(Math.PI / count);
    ring = Math.max(ring, need / chordFactor);
  }
  // Stay inside the hex with edge margin.
  const maxRing = HEX_H - 6.5 - radii[0];
  let scale = 1;
  if (ring > maxRing && maxRing > 4) {
    // Uniformly shrink radii so the ring fits; keep relative size tiers.
    scale = maxRing / ring;
    ring = maxRing;
  }

  const placed = slotOrder.map((sizeIdx, slot) => {
    const r0 = radii[sizeIdx] * scale;
    const bearing = baseAngle + (slot / count) * Math.PI * 2;
    return {
      cx: hx + Math.cos(bearing) * ring,
      cy: hy + Math.sin(bearing) * ring,
      r: r0,
    };
  });

  // One push-apart pass in case scale left a tight pair.
  for (let iter = 0; iter < 3; iter++) {
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i];
        const b = placed[j];
        const dx = b.cx - a.cx;
        const dy = b.cy - a.cy;
        const dist = Math.hypot(dx, dy);
        const need = a.r + b.r + minWater;
        if (dist > 1e-3 && dist < need) {
          const push = ((need - dist) / dist) * 0.5;
          a.cx -= dx * push;
          a.cy -= dy * push;
          b.cx += dx * push;
          b.cy += dy * push;
        }
      }
    }
  }

  return placed.map((p, rank) =>
    makeBlob(p.cx, p.cy, p.r, seed + 211 * (rank + 1), roughness, true)
  );
}

function placeSingleLake(
  hx: number,
  hy: number,
  seed: number,
  roughness: CoastlineRoughness
): WaterBlob[] {
  // Various sizes: small puddle → nearly hex-filling pond.
  const sizeMul = 0.38 + 0.40 * unit(seed, 3);
  const r0 = HEX_H * sizeMul;
  // Keep centred enough that edge fade can't pinch the pond in two.
  const wander = 1.4 * unit(seed, 4);
  const ang = unit(seed, 5) * Math.PI * 2;
  const cx = hx + Math.cos(ang) * wander;
  const cy = hy + Math.sin(ang) * wander;
  return [makeBlob(cx, cy, r0, seed + 101, roughness)];
}

/**
 * Positive = water. Landmark lakes stay inside their land hex (margin from the
 * hex edge) and use the same coastline roughness as islands.
 */
export function makeLandmarkLakeField(
  pond: LandmarkLake,
  opts: { seed?: number } = {}
) {
  const seed = (opts.seed ?? 0) * 7919 + pond.id * 131 + 17;
  const roughness = pond.roughness || DEFAULT_COASTLINE;
  const { cx: hx, cy: hy } = pond;
  const poly = hexCorners([hx, hy]);
  const edgeMargin = 5.5;

  const blobs =
    pond.kind === LAKES
      ? placeMultiLakes(hx, hy, seed, roughness)
      : placeSingleLake(hx, hy, seed, roughness);

  return (x: number, y: number) => {
    if (!inPoly(x, y, poly)) return -Infinity;
    const edgeDist = distToHexEdge(x, y, poly);
    if (edgeDist < edgeMargin) {
      // Soft fade so water never kisses the hex border.
      let water = -Infinity;
      for (const b of blobs) water = Math.max(water, pondEdge(x, y, b));
      return Math.min(water, edgeDist - edgeMargin);
    }

    let water = -Infinity;
    for (const b of blobs) water = Math.max(water, pondEdge(x, y, b));
    return water;
  };
}
