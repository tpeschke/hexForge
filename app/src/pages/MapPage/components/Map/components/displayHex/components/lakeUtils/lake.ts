// Hex water -> natural lake outlines. No dependencies. Flat-top hexes.
const S3 = Math.sqrt(3);
const DIRS: [number, number][] = [[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]]; // axial neighbours, edge i = corner i -> i+1

type CoastState = 'smooth' | 'mid' | 'jagged';
type Pt = [number, number];

const STYLE: Record<CoastState, { a1: number; a2: number; a3: number; cut: number; fj: number; len: [number, number]; wid: number }> = {   // lengths are multiples of R (hex circumradius)
  // a1 bays, a2 coves, a3 grit, cut = pull shore into the water side, fj = chance of a fjord per edge
  smooth: { a1: .30, a2: .04, a3: .000, cut: .00, fj: 0,   len: [0, 0],    wid: 0   },
  mid:    { a1: .26, a2: .13, a3: .030, cut: .05, fj: 0,   len: [0, 0],    wid: 0   },
  jagged: { a1: .28, a2: .17, a3: .055, cut: .20, fj: .75, len: [.22, .48],  wid: .30 },
};

// ---------- seeded randomness (same map => same lake) ----------
function hash(x: number, y: number, s: number) {
  let h = Math.imul(x|0, 374761393) ^ Math.imul(y|0, 668265263) ^ Math.imul(s|0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise(x: number, y: number, s: number) {               // value noise, -1..1
  const ix = Math.floor(x), iy = Math.floor(y), fx = x-ix, fy = y-iy;
  const u = fx*fx*(3-2*fx), v = fy*fy*(3-2*fy);
  const a = hash(ix,iy,s), b = hash(ix+1,iy,s), c = hash(ix,iy+1,s), d = hash(ix+1,iy+1,s);
  return 2*(a + (b-a)*u + (c-a)*v + (a-b-c+d)*u*v) - 1;
}

// ---------- geometry ----------
const center = (q: number, r: number, R: number): Pt => [1.5*R*q, S3*R*(r + q/2)];
const corner = (c: Pt, i: number, R: number): Pt => [c[0] + R*Math.cos(Math.PI/3*i), c[1] + R*Math.sin(Math.PI/3*i)];
function segDist(px: number, py: number, a: Pt, b: Pt): [number, number] {
  const dx = b[0]-a[0], dy = b[1]-a[1];
  const t = Math.max(0, Math.min(1, ((px-a[0])*dx + (py-a[1])*dy) / (dx*dx+dy*dy || 1)));
  return [Math.hypot(px-a[0]-t*dx, py-a[1]-t*dy), t];
}

/**
 * water:   [[q,r], ...] axial coords
 * coast:   (q, r, edgeIndex) => 'smooth' | 'mid' | 'jagged'
 * returns: closed loops of [x,y]. Fill them all as ONE path with fill-rule evenodd.
 */
export function buildLakes(
  water: [number, number][],
  coast: (q: number, r: number, edge: number) => CoastState,
  { R = 45, seed = 1, rivers = [], cell = R/22 }: { R?: number; seed?: number; rivers?: Pt[][]; cell?: number } = {},
) {
  const key = (q: number, r: number) => q + ',' + r;
  const wet = new Set(water.map(([q,r]) => key(q,r)));
  const edges: { a: Pt; b: Pt; q: number; r: number; i: number; type: CoastState }[] = [], waterC: Pt[] = [], landC = new Map<string, Pt>();
  for (const [q,r] of water) {
    const c = center(q,r,R); waterC.push(c);
    DIRS.forEach(([dq,dr], i) => {
      if (wet.has(key(q+dq, r+dr))) return;
      edges.push({ a: corner(c,i,R), b: corner(c,(i+1)%6,R), q, r, i, type: coast(q,r,i) });
      landC.set(key(q+dq,r+dr), center(q+dq,r+dr,R));
    });
  }
  const land = [...landC.values()];
  // links between neighbouring centres: adjacent water stays connected, adjacent land stays connected
  const waterL: [Pt, Pt][] = [], landL: [Pt, Pt][] = [];
  for (const [q,r] of water) for (const [dq,dr] of DIRS.slice(0,3))
    if (wet.has(key(q+dq,r+dr))) waterL.push([center(q,r,R), center(q+dq,r+dr,R)]);
  for (const k of landC.keys()) { const [q,r] = k.split(',').map(Number);
    for (const [dq,dr] of DIRS) { const n = key(q+dq,r+dr);
      if (!wet.has(n)) landL.push([center(q,r,R), center(q+dq,r+dr,R)]); } }

  // fjords: tapered, wandering inlets that start in the water and cut into the land
  const fjords: { pts: Pt[]; w: number }[] = [];
  for (const e of edges) {
    const st = STYLE[e.type];
    const rnd = (k: number) => hash(e.q*7+e.i, e.r*13+k, seed+99);
    if (rnd(0) >= st.fj) continue;
    const mx = (e.a[0]+e.b[0])/2, my = (e.a[1]+e.b[1])/2;
    const c = center(e.q,e.r,R);
    const out = Math.atan2(my-c[1], mx-c[0]);
    // real fjords run roughly parallel: lean every inlet toward one map-wide "glacier" direction
    let grain = hash(0, 0, seed) * Math.PI;
    if (Math.cos(grain-out) < 0) grain += Math.PI;
    let ang = out + .55*Math.atan2(Math.sin(grain-out), Math.cos(grain-out)) + (rnd(1)-.5)*.4;
    const len = R*(st.len[0] + rnd(2)*(st.len[1]-st.len[0]));
    const walk = (start: Pt, ang: number, total: number, k0: number) => {
      const pts: Pt[] = [start];
      for (let k = 1; k <= 5; k++) {
        ang += (rnd(k0+k)-.5)*.9;
        const p = pts[k-1];
        pts.push([p[0] + Math.cos(ang)*total/5, p[1] + Math.sin(ang)*total/5]);
      }
      return pts;
    };
    const w = R*st.wid*(.75 + .5*rnd(10));
    const main = walk([mx - Math.cos(out)*R*.35, my - Math.sin(out)*R*.35], ang, len + R*.35, 20);
    fjords.push({ pts: main, w });
    if (rnd(11) < .5)                                 // side arm
      fjords.push({ pts: walk(main[3], ang + (rnd(12) < .5 ? -1 : 1), len*.5, 30), w: w*.6 });
  }

  // grid
  const xs = waterC.map(c=>c[0]), ys = waterC.map(c=>c[1]), pad = 2.2*R;
  const x0 = Math.min(...xs)-pad, y0 = Math.min(...ys)-pad;
  const W = Math.ceil((Math.max(...xs)+pad-x0)/cell)+1, H = Math.ceil((Math.max(...ys)+pad-y0)/cell)+1;

  // 1. signed distance to the hex shape (+ inside water)
  let d = new Float64Array(W*H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = x0+i*cell, y = y0+j*cell;
    let m = Infinity; for (const e of edges) m = Math.min(m, segDist(x,y,e.a,e.b)[0]);
    let n = Infinity, inside = false;
    for (const [q,r] of water) { const c = center(q,r,R), h = Math.hypot(x-c[0],y-c[1]);
      if (h < n) { n = h; } }
    // inside if the nearest hex (cube rounding) is water
    const fq = (2/3*x)/R, fr = (-x/3 + S3/3*y)/R;
    let rq = Math.round(fq), rr = Math.round(fr); const rs = Math.round(-fq-fr);
    const eq = Math.abs(rq-fq), er = Math.abs(rr-fr), es = Math.abs(rs+fq+fr);
    if (eq > er && eq > es) rq = -rr-rs; else if (er > es) rr = -rq-rs;
    inside = wet.has(key(rq,rr));
    d[j*W+i] = inside ? m : -m;
  }

  // 2. gaussian blur: removes every hex corner
  const sig = .42*R/cell, rad = Math.ceil(3*sig);
  const ker: number[] = []; let sum = 0;
  for (let k = -rad; k <= rad; k++) { const v = Math.exp(-k*k/(2*sig*sig)); ker.push(v); sum += v; }
  const blur = (src: Float64Array, horiz: boolean) => { const out = new Float64Array(W*H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let s = 0;
      for (let k = -rad; k <= rad; k++) {
        const ii = horiz ? Math.max(0,Math.min(W-1,i+k)) : i, jj = horiz ? j : Math.max(0,Math.min(H-1,j+k));
        s += src[jj*W+ii]*ker[k+rad];
      }
      out[j*W+i] = s/sum; }
    return out; };
  d = blur(blur(d, true), false);

  const sample = (x: number, y: number) => {
    const gx = Math.max(0, Math.min(W-1.001, (x-x0)/cell)), gy = Math.max(0, Math.min(H-1.001, (y-y0)/cell));
    const i = Math.floor(gx), j = Math.floor(gy), fx = gx-i, fy = gy-j, k = j*W+i;
    return (d[k]*(1-fx) + d[k+1]*fx)*(1-fy) + (d[k+W]*(1-fx) + d[k+W+1]*fx)*fy;
  };

  // 3. warp + roughness + fjords + rivers + guarantees
  const f = new Float64Array(W*H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = x0+i*cell, y = y0+j*cell, u = x/R, v = y/R;
    // blend the coast style of nearby edges so there are no seams
    let tw = 0, a1 = 0, a2 = 0, a3 = 0, cut = 0;
    const dist = edges.map(e => segDist(x,y,e.a,e.b)[0]), near = Math.min(...dist);
    edges.forEach((e, n) => { const w = Math.exp(-(dist[n]**2 - near**2)/(.2*R*R)), s = STYLE[e.type];
      tw += w; a1 += w*s.a1; a2 += w*s.a2; a3 += w*s.a3; cut += w*s.cut; });
    a1 /= tw; a2 /= tw; a3 /= tw; cut /= tw;
    // domain warp: bends the whole shape, makes bays and headlands
    const wx = x + R*(a1*noise(u*.7, v*.7, seed)   + a2*noise(u*2.3, v*2.3, seed+2));
    const wy = y + R*(a1*noise(u*.7, v*.7, seed+1) + a2*noise(u*2.3, v*2.3, seed+3));
    let val = sample(wx, wy) - R*cut
            + R*a3*(noise(u*6, v*6, seed+4) + .5*noise(u*13, v*13, seed+5));
    for (const fj of fjords) {
      const n = fj.pts.length-1;
      for (let k = 0; k < n; k++) {
        const [dd, t] = segDist(wx, wy, fj.pts[k], fj.pts[k+1]);
        const half = fj.w * (1 - .88*(k+t)/n);      // wide at mouth, narrow at tip
        val = Math.max(val, half - dd + R*a3*noise(u*9, v*9, seed+6));
      }
    }
    for (const line of rivers) for (let k = 0; k+1 < line.length; k++)
      val = Math.max(val, R*.09 - segDist(wx, wy, line[k], line[k+1])[0]);
    // gameplay guarantees, checked at half-warped points so they never leave straight edges
    const hx = (x+wx)/2, hy = (y+wy)/2;
    for (const c of waterC)     val = Math.max(val, R*.42 - Math.hypot(hx-c[0], hy-c[1]));
    for (const [a,b] of waterL) val = Math.max(val, R*.22 - segDist(hx,hy,a,b)[0]);
    for (const c of land)       val = Math.min(val, Math.hypot(hx-c[0], hy-c[1]) - R*.28);
    for (const [a,b] of landL)  val = Math.min(val, segDist(hx,hy,a,b)[0] - R*.13);
    f[j*W+i] = (i===0||j===0||i===W-1||j===H-1) ? -1 : val;
  }

  // 4. marching squares -> closed loops
  const pts = new Map<string, Pt>(), adj = new Map<string, string[]>();
  const cross = (i1: number, j1: number, i2: number, j2: number) => {
    const k = `${i1},${j1},${i2},${j2}`;
    if (!pts.has(k)) { const a = f[j1*W+i1], b = f[j2*W+i2], t = a/(a-b);
      pts.set(k, [x0+(i1+(i2-i1)*t)*cell, y0+(j1+(j2-j1)*t)*cell]); }
    return k;
  };
  const link = (a: string, b: string) => { (adj.get(a) || adj.set(a,[]).get(a)!).push(b); (adj.get(b) || adj.set(b,[]).get(b)!).push(a); };
  for (let j = 0; j < H-1; j++) for (let i = 0; i < W-1; i++) {
    const s = [[i,j],[i+1,j],[i+1,j+1],[i,j+1]].map(([a,b]) => f[b*W+a] > 0);
    const E: [number, number, number, number][] = [[i,j,i+1,j],[i+1,j,i+1,j+1],[i,j+1,i+1,j+1],[i,j,i,j+1]];
    const hit = [0,1,2,3].filter(n => s[n] !== s[(n+1)%4]).map(n => cross(...E[n]));
    if (hit.length === 2) link(hit[0], hit[1]);
    else if (hit.length === 4) {
      const mid = (f[j*W+i]+f[j*W+i+1]+f[(j+1)*W+i]+f[(j+1)*W+i+1])/4 > 0;
      if (mid === s[0]) { link(hit[0],hit[1]); link(hit[2],hit[3]); }
      else { link(hit[3],hit[0]); link(hit[1],hit[2]); }
    }
  }
  const seen = new Set<string>(), loops: Pt[][] = [];
  for (const start of adj.keys()) {
    if (seen.has(start)) continue;
    const loop: Pt[] = []; let cur: string | undefined = start, prev: string | null = null;
    while (cur && !seen.has(cur)) { seen.add(cur); loop.push(pts.get(cur)!);
      const nx: string | undefined = adj.get(cur)!.find(n => n !== prev && !seen.has(n)); prev = cur; cur = nx; }
    // 5. drop specks
    let area = 0; loop.forEach((p,n) => { const q = loop[(n+1)%loop.length]; area += p[0]*q[1]-q[0]*p[1]; });
    if (Math.abs(area)/2 > .12*R*R) loops.push(loop);
  }
  return loops;
}
export const toPath = (loops: Pt[][]) => loops.map(l => 'M' + l.map(p => p[0].toFixed(1)+' '+p[1].toFixed(1)).join('L') + 'Z').join('');
export { center };
export type { CoastState, Pt as LakePt };
