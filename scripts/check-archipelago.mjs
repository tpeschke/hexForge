/**
 * Rasterize makeLakeField for a synthetic one-hex archipelago lake and count
 * distinct land components (4-connected).
 */
import * as esbuild from "esbuild";
import { mkdirSync, writeFileSync, unlinkSync } from "fs";
import { createRequire } from "module";
import { pathToFileURL } from "url";
import { tmpdir } from "os";
import { join } from "path";

const stub = `
export default class HexInfo {}
export function hexEdgeNeighborIndices() { return []; }
`;
const stubPath = join(tmpdir(), "hexforge-archipelago-stub.mjs");
writeFileSync(stubPath, stub);

const outfile = join(tmpdir(), "hexforge-archipelago-lake.mjs");
await esbuild.build({
  entryPoints: [
    "app/src/pages/MapPage/components/Map/components/displayHex/components/lakeUtils/lakeGeometry.ts",
  ],
  bundle: true,
  format: "esm",
  outfile,
  platform: "neutral",
  alias: {
    "@hexforge/common/interfaces/hex": stubPath,
    "@hexforge/common/utilities/hexGrid": stubPath,
  },
  // Resolve real coastline helpers from the monorepo common package.
});

const { makeLakeField, HEX_W, HEX_H } = await import(pathToFileURL(outfile).href);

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

function makeSyntheticLake({ landLocked = false, seed = 1 } = {}) {
  const cx = HEX_W + 20;
  const cy = HEX_H + 20;
  const poly = corners([cx, cy]);
  const pad = Math.ceil(HEX_H * 2.2);
  const xs = poly.map((p) => p[0]);
  const ys = poly.map((p) => p[1]);
  const x = Math.floor(Math.min(...xs) - pad);
  const y = Math.floor(Math.min(...ys) - pad);
  const w = Math.ceil(Math.max(...xs) + pad) - x;
  const h = Math.ceil(Math.max(...ys) + pad) - y;
  const rel = (p) => [p[0] - x, p[1] - y];
  const relPoly = poly.map(rel);
  const shoreEdges = [];
  const landEdges = [];
  for (let e = 0; e < 6; e++) {
    const edge = { a: relPoly[e], b: relPoly[(e + 1) % 6], roughness: 5 };
    shoreEdges.push(edge);
    if (landLocked && e % 2 === 0) landEdges.push({ a: edge.a, b: edge.b });
  }
  return {
    lake: {
      id: 1,
      hexIds: [0],
      x,
      y,
      w,
      h,
      polys: [relPoly],
      marshPolys: [],
      islands: [],
      islandMasses: [],
      archipelagos: [
        {
          centers: [rel([cx, cy])],
          roughness: [5],
          polys: [relPoly],
          shoreEdges: [...shoreEdges],
          gapEdges: [],
          landEdges,
        },
      ],
      // Open-water lake: no mainland shore inset so v<=0 is island-only.
      shoreEdges: landLocked ? landEdges.map((e) => ({ ...e, roughness: 5 })) : [],
      openEdges: landLocked
        ? shoreEdges.filter((_, i) => i % 2 === 1).map(({ a, b }) => ({ a, b }))
        : shoreEdges.map(({ a, b }) => ({ a, b })),
      spines: [],
      outline: {
        water: [[0, 0]],
        coast: Object.fromEntries([0, 1, 2, 3, 4, 5].map((e) => [`0,0,${e}`, "mid"])),
        rivers: [],
        shiftX: rel([cx, cy])[0],
        shiftY: rel([cx, cy])[1],
      },
    },
    seed,
  };
}

function countLandComponents(field, w, h) {
  const land = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const v = field(i, j);
      if (!Number.isFinite(v)) continue;
      // Islands carve to <= 0; deep water stays > 0.
      // The lake field is negative on land outside the shore as well as on islets.
      // Border-connected land is the mainland; islets are the interior components.
      if (v <= 0) land[j * w + i] = 1;
    }
  }

  let comps = 0;
  const seen = new Uint8Array(w * h);
  const stack = [];
  const sizes = [];
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const k = j * w + i;
      if (!land[k] || seen[k]) continue;
      stack.push(k);
      seen[k] = 1;
      let size = 0;
      let touchesBorder = false;
      while (stack.length) {
        const cur = stack.pop();
        size++;
        const x = cur % w;
        const y = (cur / w) | 0;
        if (x === 0 || y === 0 || x === w - 1 || y === h - 1) touchesBorder = true;
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const nk = ny * w + nx;
          if (!land[nk] || seen[nk]) continue;
          seen[nk] = 1;
          stack.push(nk);
        }
      }
      // Ignore dust specs under blur threshold, and the mainland outside the lake.
      if (size >= 8 && !touchesBorder) {
        comps++;
        sizes.push(size);
      }
    }
  }
  return { comps, land, sizes };
}

function ascii(land, w, h, step = 2) {
  let out = "";
  for (let j = 0; j < h; j += step) {
    let row = "";
    for (let i = 0; i < w; i += step) {
      row += land[j * w + i] ? "#" : ".";
    }
    out += row + "\n";
  }
  return out;
}

async function run(label, opts) {
  const { lake, seed } = makeSyntheticLake(opts);
  const field = await makeLakeField(lake, { seed });
  const { comps, land, sizes } = countLandComponents(field, lake.w + 1, lake.h + 1);
  console.log(
    `\n=== ${label} → ${comps} land components (sizes=${sizes.sort((a, b) => b - a).join(",")}) ===`
  );
  console.log(ascii(land, lake.w + 1, lake.h + 1, 2));
  return comps;
}

const openResults = [];
for (const seed of [1, 2, 3, 7, 11, 42, 99, 13, 17, 23, 31, 55, 77, 88]) {
  openResults.push(await run(`open water seed=${seed}`, { seed, landLocked: false }));
}
// Land-locked also paints mainland shore rings — print for sanity, don't assert.
for (const seed of [1, 7, 42]) {
  await run(`land-locked seed=${seed}`, { seed, landLocked: true });
}

const min = Math.min(...openResults);
const max = Math.max(...openResults);
const avg = openResults.reduce((a, b) => a + b, 0) / openResults.length;
console.log(
  `\nOpen-water summary over ${openResults.length} seeds: min=${min} avg=${avg.toFixed(2)} max=${max}`
);
try {
  unlinkSync(outfile);
  unlinkSync(stubPath);
} catch {}
const bad = openResults.filter((c) => c !== 3 && c !== 5);
if (bad.length) {
  console.error(
    `FAIL: expected only 3 or 5 distinct islets per open-water hex; got [${openResults.join(", ")}]`
  );
  process.exit(1);
}
console.log("OK");
