import * as esbuild from "esbuild";
import { writeFileSync } from "fs";
import { pathToFileURL } from "url";
import { tmpdir } from "os";
import { join } from "path";

const stub = `export default class HexInfo {}
export function hexEdgeNeighborIndices() { return []; }`;
const stubPath = join(tmpdir(), "hexforge-coast-stub.mjs");
writeFileSync(stubPath, stub);
const outfile = join(tmpdir(), "hexforge-coast-lake.mjs");
await esbuild.build({
  entryPoints: ["app/src/pages/MapPage/components/Map/components/displayHex/components/lakeUtils/lakeGeometry.ts"],
  bundle: true, format: "esm", outfile, platform: "neutral",
  alias: {
    "@hexforge/common/interfaces/hex": stubPath,
    "@hexforge/common/utilities/hexGrid": stubPath,
  },
});
const { makeLakeField, HEX_W, HEX_H } = await import(pathToFileURL(outfile).href);

function corners([cx, cy]) {
  return [[cx+HEX_W,cy],[cx+HEX_W/2,cy+HEX_H],[cx-HEX_W/2,cy+HEX_H],[cx-HEX_W,cy],[cx-HEX_W/2,cy-HEX_H],[cx+HEX_W/2,cy-HEX_H]];
}
function lakeWith(roughness, { island = false } = {}) {
  const cx = HEX_W+20, cy = HEX_H+20;
  const poly = corners([cx,cy]);
  const pad = Math.ceil(HEX_W * 1.1);
  const xs = poly.map(p=>p[0]), ys = poly.map(p=>p[1]);
  const x = Math.floor(Math.min(...xs)-pad), y = Math.floor(Math.min(...ys)-pad);
  const w = Math.ceil(Math.max(...xs)+pad)-x, h = Math.ceil(Math.max(...ys)+pad)-y;
  const rel = p => [p[0]-x,p[1]-y];
  const relPoly = poly.map(rel);
  const waterReach = 0.85;
  const shoreEdges = [];
  for (let e=0;e<6;e++) shoreEdges.push({
    a: relPoly[e], b: relPoly[(e+1)%6], roughness,
    outwardRoom: roughness >= 8 ? 40 * waterReach : roughness >= 5 ? 12 : 2,
    waterReach,
  });
  const islands = island ? [{ center: rel([cx, cy]), roughness }] : [];
  return {
    lake: {
      id:1, hexIds:[0], x,y,w,h, polys:[relPoly], swampPolys:[],
      islands, islandMasses:[], archipelagos:[],
      shoreEdges: island ? shoreEdges : shoreEdges,
      openEdges:[], spines:[],
    },
    cx: rel([cx,cy])[0], cy: rel([cx,cy])[1],
  };
}
function radialStd(field, cx, cy, mode) {
  // Cast rays; find water->land or land->water zero crossing distance.
  const dists = [];
  for (let a = 0; a < 360; a += 2) {
    const rad = a * Math.PI / 180;
    let prev = field(cx, cy);
    for (let r = 1; r < 50; r += 0.5) {
      const x = cx + Math.cos(rad) * r;
      const y = cy + Math.sin(rad) * r;
      const v = field(x, y);
      const crossed = mode === 'island'
        ? (prev > 0 && v <= 0) // water to land (island carve: land is negative water field)
        : (prev > 0 && v <= 0);
      if (crossed) { dists.push(r); break; }
      prev = v;
    }
  }
  if (dists.length < 8) return { n: dists.length, std: 0, mean: 0 };
  const mean = dists.reduce((a,b)=>a+b,0) / dists.length;
  const std = Math.sqrt(dists.reduce((a,b)=>a+(b-mean)**2,0) / dists.length);
  return { n: dists.length, std, mean };
}

function shoreStats(field, lake, cx, cy) {
  const s = radialStd(field, cx, cy, 'lake');
  const dists = [];
  for (let a = 0; a < 360; a += 2) {
    const rad = a * Math.PI / 180;
    let prev = field(cx, cy);
    for (let r = 1; r < 80; r += 0.5) {
      const v = field(cx + Math.cos(rad) * r, cy + Math.sin(rad) * r);
      if (prev > 0 && v <= 0) { dists.push(r); break; }
      prev = v;
    }
  }
  const min = dists.length ? Math.min(...dists) : 0;
  const max = dists.length ? Math.max(...dists) : 0;
  let insideWater = 0, insideTotal = 0, outsideWater = 0;
  const inPoly = (x, y, poly) => {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
      if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  };
  for (let y = 0; y < lake.h; y += 2) for (let x = 0; x < lake.w; x += 2) {
    const wet = field(x, y) > 0;
    const inside = lake.polys.some(p => inPoly(x, y, p));
    if (inside) { insideTotal++; if (wet) insideWater++; }
    else if (wet) outsideWater++;
  }
  return { ...s, min, max, span: max - min, insideWater, insideTotal, outsideWater };
}

console.log('--- lake shore ---');
for (const r of [1,5,10]) {
  const { lake, cx, cy } = lakeWith(r);
  const field = makeLakeField(lake, { seed: 7 });
  const s = shoreStats(field, lake, cx, cy);
  console.log(
    `roughness ${r}: std=${s.std.toFixed(3)} mean=${s.mean.toFixed(2)} ` +
    `span=${s.span.toFixed(1)} (${s.min.toFixed(1)}..${s.max.toFixed(1)}) ` +
    `inside=${s.insideWater}/${s.insideTotal} creep=${s.outsideWater}`
  );
}
console.log('--- island carve ---');
for (const r of [1,5,10]) {
  const { lake, cx, cy } = lakeWith(r, { island: true });
  const field = makeLakeField(lake, { seed: 7 });
  const s = radialStd(field, cx, cy, 'island');
  console.log(`roughness ${r}: radial std=${s.std.toFixed(3)} mean=${s.mean.toFixed(2)} n=${s.n}`);
}
