/**
 * Rasterize makeLandmarkLakeField and assert:
 * - single lake has one water component of varying size
 * - multi lakes are 3 or 5 components with unequal areas
 * - water stays inside the hex
 */
import * as esbuild from "esbuild";
import { writeFileSync, unlinkSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { pathToFileURL } from "url";

const stub = `
export default class HexInfo {}
export function hexEdgeNeighborIndices() { return []; }
`;
const stubPath = join(tmpdir(), "hexforge-landmark-lake-stub.mjs");
writeFileSync(stubPath, stub);

const outfile = join(tmpdir(), "hexforge-landmark-lake.mjs");
await esbuild.build({
  entryPoints: [
    "app/src/pages/MapPage/components/Map/components/displayHex/components/lakeUtils/landmarkLake.ts",
  ],
  bundle: true,
  format: "esm",
  outfile,
  platform: "neutral",
  alias: {
    "@hexforge/common/interfaces/hex": stubPath,
    "@hexforge/common/utilities/hexGrid": stubPath,
  },
});

const {
  makeLandmarkLakeField,
  HEX_W,
  HEX_H,
} = await import(pathToFileURL(outfile).href);

function corners([cx, cy]) {
  return [
    [cx + HEX_W, cy],
    [cx + HEX_W / 2, cy + HEX_H],
    [cx - HEX_W / 2, cy + HEX_H],
    [cx - HEX_W, cy],
    [cx - HEX_W / 2, cy - HEX_H],
    [cx + HEX_W / 2, cy - HEX_H],
  ];
}

function inPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1];
    const xj = poly[j][0], yj = poly[j][1];
    const hit =
      yi > y !== yj > y &&
      x < ((xj - xi) * (y - yi)) / (yj - yi + Number.EPSILON) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}

function makePond(kind, seed, roughness = 5) {
  const pad = 10;
  const absCx = HEX_W + 20;
  const absCy = HEX_H + 20;
  const poly = corners([absCx, absCy]);
  const xs = poly.map((p) => p[0]);
  const ys = poly.map((p) => p[1]);
  const x = Math.floor(Math.min(...xs) - pad);
  const y = Math.floor(Math.min(...ys) - pad);
  const w = Math.ceil(Math.max(...xs) + pad) - x;
  const h = Math.ceil(Math.max(...ys) + pad) - y;
  return {
    pond: {
      id: seed,
      hexIndex: 0,
      kind,
      roughness,
      x,
      y,
      w,
      h,
      cx: absCx - x,
      cy: absCy - y,
    },
    poly: poly.map(([px, py]) => [px - x, py - y]),
  };
}

function countComponents(field, w, h, poly) {
  const seen = new Uint8Array(w * h);
  const areas = [];
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const k = j * w + i;
      if (seen[k]) continue;
      const f = field(i + 0.5, j + 0.5);
      if (!(f > 0)) {
        seen[k] = 1;
        continue;
      }
      if (!inPoly(i + 0.5, j + 0.5, poly)) {
        throw new Error(`water outside hex at ${i},${j}`);
      }
      let area = 0;
      const stack = [[i, j]];
      seen[k] = 1;
      while (stack.length) {
        const [x, y] = stack.pop();
        area++;
        for (const [dx, dy] of dirs) {
          const nx = x + dx,
            ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const nk = ny * w + nx;
          if (seen[nk]) continue;
          if (field(nx + 0.5, ny + 0.5) > 0) {
            seen[nk] = 1;
            stack.push([nx, ny]);
          } else {
            seen[nk] = 1;
          }
        }
      }
      areas.push(area);
    }
  }
  areas.sort((a, b) => b - a);
  // Ignore 1–few-pixel noise from domain warp at high roughness.
  return areas.filter((a) => a >= 8);
}

let failures = 0;
const singleAreas = [];

for (let seed = 1; seed <= 12; seed++) {
  const { pond, poly } = makePond("lake", seed, seed % 10 || 5);
  const field = makeLandmarkLakeField(pond, { seed });
  const areas = countComponents(field, pond.w, pond.h, poly);
  if (areas.length !== 1) {
    console.error(`single lake seed ${seed}: expected 1 component, got ${areas.length}`);
    failures++;
  } else {
    singleAreas.push(areas[0]);
  }
}

const minA = Math.min(...singleAreas);
const maxA = Math.max(...singleAreas);
if (maxA / Math.max(1, minA) < 1.35) {
  console.error(`single lake sizes too similar: min=${minA} max=${maxA}`);
  failures++;
}

const multiCounts = new Set();
for (let seed = 1; seed <= 16; seed++) {
  const { pond, poly } = makePond("lakes", seed + 100, 7);
  const field = makeLandmarkLakeField(pond, { seed });
  const areas = countComponents(field, pond.w, pond.h, poly);
  multiCounts.add(areas.length);
  if (areas.length !== 3 && areas.length !== 5) {
    console.error(`multi lakes seed ${seed}: expected 3 or 5, got ${areas.length}`, areas);
    failures++;
    continue;
  }
  // Distinct sizes: each adjacent pair differs by ≥15% in area.
  for (let i = 0; i < areas.length - 1; i++) {
    if (areas[i] <= areas[i + 1] * 1.15) {
      console.error(
        `multi lakes seed ${seed}: sizes too close ${areas[i]} vs ${areas[i + 1]}`,
        areas
      );
      failures++;
      break;
    }
  }
}

if (!multiCounts.has(3) || !multiCounts.has(5)) {
  console.error(`multi lakes never rolled both 3 and 5:`, [...multiCounts]);
  failures++;
}

try {
  unlinkSync(stubPath);
  unlinkSync(outfile);
} catch {
  /* ignore */
}

if (failures) {
  console.error(`check-landmark-lakes: ${failures} failure(s)`);
  process.exit(1);
}
console.log("check-landmark-lakes: ok");
