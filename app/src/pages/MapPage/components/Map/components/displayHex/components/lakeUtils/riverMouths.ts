import {
    chainBankPoints,
    RIVER_W,
    type MouthFlow,
    type RiverChain,
    type RiverEndContext,
    type RiverMouth,
    type RiverPt,
    type RiverSample,
} from "./riverChains";

type LakeField = (x: number, y: number) => number;

const JOIN = 0.8;
const FLARE_SPAN = 2.5;
const CURVE_SPAN = 1.15;
const INFLOW_FLARE = 2.2;
const OUTFLOW_FLARE = 1.45;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const smoothstep = (a: number, b: number, v: number) => {
    const t = clamp((v - a) / (b - a || 1), 0, 1);
    return t * t * (3 - 2 * t);
};

function lakeValue(lake: LakeField, x: number, y: number) {
    const v = lake(x, y);
    return Number.isFinite(v) ? v : -1e6;
}

function lakeGradient(lake: LakeField, x: number, y: number): RiverPt {
    const e = 0.7;
    return {
        x: lakeValue(lake, x + e, y) - lakeValue(lake, x - e, y),
        y: lakeValue(lake, x, y + e) - lakeValue(lake, x, y - e),
    };
}

function intoLake(lake: LakeField, x: number, y: number, fallback: RiverPt): RiverPt {
    const g = lakeGradient(lake, x, y);
    const m = Math.hypot(g.x, g.y);
    if (m < 1e-4) return fallback;
    return { x: g.x / m, y: g.y / m };
}

function snapToShore(lake: LakeField, p: RiverPt): RiverPt {
    let x = p.x, y = p.y;
    for (let n = 0; n < 10; n++) {
        const v = lakeValue(lake, x, y);
        if (Math.abs(v) < 0.04) break;
        // A marsh is drawn as wet ground, and its mouth field can jump.
        // Never treat that jump as a distance and fling the shore point away.
        if (Math.abs(v) > 64) break;
        const g = lakeGradient(lake, x, y);
        const m = Math.hypot(g.x, g.y);
        if (m < 1e-4) break;
        const step = Math.max(-12, Math.min(12, v));
        x -= (g.x / m) * step;
        y -= (g.y / m) * step;
    }
    return { x, y };
}

function shoreAlong(lake: LakeField, start: RiverPt, dir: RiverPt, dist: number): RiverPt {
    let p = snapToShore(lake, start);
    let left = dist;
    const step = Math.max(0.35, RIVER_W / 10);
    while (left > 1e-3) {
        const g = lakeGradient(lake, p.x, p.y);
        let tx = -g.y, ty = g.x;
        const m = Math.hypot(tx, ty) || 1;
        tx /= m;
        ty /= m;
        if (tx * dir.x + ty * dir.y < 0) {
            tx = -tx;
            ty = -ty;
        }
        const d = Math.min(step, left);
        p = snapToShore(lake, { x: p.x + tx * d, y: p.y + ty * d });
        left -= d;
    }
    return p;
}

function pathLength(pts: RiverPt[]) {
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    return len;
}

function arcLengths(pts: RiverPt[]) {
    const s = [0];
    for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    return s;
}

function tangentAt(pts: RiverPt[], i: number): RiverPt {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b.x - a.x, dy = b.y - a.y;
    const m = Math.hypot(dx, dy) || 1;
    return { x: dx / m, y: dy / m };
}

function lerpSample(a: RiverSample, b: RiverSample, t: number): RiverSample {
    return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        width: a.width + (b.width - a.width) * t,
        left: a.left + (b.left - a.left) * t,
        right: a.right + (b.right - a.right) * t,
        outline: a.outline + (b.outline - a.outline) * t,
        fade: a.fade + (b.fade - a.fade) * t,
    };
}

function shoreCross(a: RiverSample, b: RiverSample, lake: LakeField): RiverSample {
    let lo = 0, hi = 1;
    const aIn = lakeValue(lake, a.x, a.y) > 0;
    for (let n = 0; n < 14; n++) {
        const mid = (lo + hi) / 2;
        const p = lerpSample(a, b, mid);
        const inside = lakeValue(lake, p.x, p.y) > 0;
        if (inside === aIn) lo = mid;
        else hi = mid;
    }
    const hit = lerpSample(a, b, (lo + hi) / 2);
    const shore = snapToShore(lake, hit);
    return { ...hit, x: shore.x, y: shore.y };
}

function cloneSample(p: RiverSample): RiverSample {
    return {
        x: p.x,
        y: p.y,
        width: p.width,
        left: p.left,
        right: p.right,
        outline: p.outline,
        fade: p.fade,
    };
}

function near(a: RiverPt, b: RiverPt) {
    return Math.hypot(a.x - b.x, a.y - b.y) < JOIN;
}

function meetsLake(p: RiverPt, lake: LakeField, ends: RiverEndContext) {
    return ends.reachesLake(p.x, p.y) || lakeValue(lake, p.x, p.y) > -RIVER_W * 0.35;
}

function terminalKind(p: RiverPt, lake: LakeField, ends: RiverEndContext): "lake" | "source" | "outlet" {
    if (meetsLake(p, lake, ends)) return "lake";
    if (ends.reachesMountains(p.x, p.y)) return "source";
    if (ends.reachesMapEdge(p.x, p.y)) return "outlet";
    return "source";
}

/**
 * Flow at a lake mouth. A mountain head or a land spring is upstream.
 * A river that only continues to the map edge leaves the lake.
 */
function classifyMouth(
    chains: RiverChain[],
    chainIndex: number,
    mouthAtStart: boolean,
    lake: LakeField,
    ends: RiverEndContext
): MouthFlow {
    const seen = new Set<string>();
    const queue: { chain: number; fromStart: boolean }[] = [{ chain: chainIndex, fromStart: mouthAtStart }];
    let source = false;
    let outlet = false;

    const enqueueJoin = (p: RiverPt, skipChain: number, skipStart: boolean) => {
        chains.forEach((chain, index) => {
            if (chain.pts.length < 2) return;
            const start = chain.pts[0];
            const end = chain.pts[chain.pts.length - 1];
            if (!(index === skipChain && skipStart) && near(start, p)) queue.push({ chain: index, fromStart: true });
            if (!(index === skipChain && !skipStart) && near(end, p)) queue.push({ chain: index, fromStart: false });
        });
    };

    while (queue.length) {
        const step = queue.pop()!;
        const key = `${step.chain}:${step.fromStart ? 1 : 0}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const pts = chains[step.chain].pts;
        if (pts.length < 2) continue;

        let blocked = false;
        const order = step.fromStart ? pts : [...pts].reverse();
        for (let i = 1; i < order.length; i++) {
            if (lakeValue(lake, order[i].x, order[i].y) > 0 && lakeValue(lake, order[i - 1].x, order[i - 1].y) <= 0) {
                blocked = true;
                break;
            }
        }
        // Stop at the lake. Another mouth on this shore is not a second basin.
        if (blocked && step.chain !== chainIndex) continue;

        const far = step.fromStart ? pts[pts.length - 1] : pts[0];
        const farIsStart = !step.fromStart;
        const joins = chains.some((chain, index) => {
            if (chain.pts.length < 2) return false;
            if (index === step.chain) return false;
            return near(chain.pts[0], far) || near(chain.pts[chain.pts.length - 1], far);
        });
        if (joins) {
            enqueueJoin(far, step.chain, farIsStart);
            continue;
        }
        const kind = terminalKind(far, lake, ends);
        if (kind === "source") source = true;
        else if (kind === "outlet") outlet = true;
    }

    if (source) return "in";
    if (outlet) return "out";
    return "unknown";
}

function extendToShore(pts: RiverSample[], atStart: boolean, lake: LakeField, ends: RiverEndContext) {
    const end = atStart ? pts[0] : pts[pts.length - 1];
    if (lakeValue(lake, end.x, end.y) > 0) return;
    if (!meetsLake(end, lake, ends)) return;
    const tan = atStart ? tangentAt(pts, 0) : tangentAt(pts, pts.length - 1);
    const outward = atStart ? { x: -tan.x, y: -tan.y } : tan;
    const dir = intoLake(lake, end.x, end.y, outward);
    let prev = end;
    for (let d = RIVER_W / 8; d <= 3 * RIVER_W; d += RIVER_W / 8) {
        const next = { ...cloneSample(end), x: end.x + dir.x * d, y: end.y + dir.y * d };
        if (lakeValue(lake, next.x, next.y) > 0) {
            const shore = shoreCross(prev, next, lake);
            if (atStart) pts.unshift(shore);
            else pts.push(shore);
            return;
        }
        prev = next;
    }
}

/** Put a shore contact inside the lake so the cutter can open a mouth. */
function enterLake(pts: RiverSample[], atStart: boolean, lake: LakeField, ends: RiverEndContext) {
    extendToShore(pts, atStart, lake, ends);
    const end = atStart ? pts[0] : pts[pts.length - 1];
    if (lakeValue(lake, end.x, end.y) > 0.08) return;
    if (!meetsLake(end, lake, ends)) return;
    const tan = atStart ? tangentAt(pts, 0) : tangentAt(pts, pts.length - 1);
    const outward = atStart ? { x: -tan.x, y: -tan.y } : tan;
    const dir = intoLake(lake, end.x, end.y, outward);
    for (let d = 0.25; d <= RIVER_W * 1.5; d += 0.25) {
        const x = end.x + dir.x * d;
        const y = end.y + dir.y * d;
        if (lakeValue(lake, x, y) > 0.2) {
            const next = { ...cloneSample(end), x, y };
            if (atStart) pts.unshift(next);
            else pts.push(next);
            return;
        }
    }
}

function cutChain(chain: RiverChain, lake: LakeField, ends: RiverEndContext): { pts: RiverSample[]; mouthStart: boolean; mouthEnd: boolean; deltaStart: boolean; deltaEnd: boolean }[] {
    const src = chain.pts.map(cloneSample);
    if (src.length < 2) return [];
    enterLake(src, true, lake, ends);
    enterLake(src, false, lake, ends);

    const pieces: { pts: RiverSample[]; mouthStart: boolean; mouthEnd: boolean; deltaStart: boolean; deltaEnd: boolean }[] = [];
    let current: RiverSample[] = [];
    let mouthStart = false;
    let pieceDeltaStart = !!chain.deltaStart;
    let prev = src[0];
    let prevIn = lakeValue(lake, prev.x, prev.y) > 0;
    if (!prevIn) current.push(prev);

    for (let i = 1; i < src.length; i++) {
        const p = src[i];
        const inside = lakeValue(lake, p.x, p.y) > 0;
        if (prevIn === inside) {
            if (!inside) current.push(p);
        } else if (!prevIn && inside) {
            current.push(shoreCross(prev, p, lake));
            if (current.length >= 2) {
                pieces.push({ pts: current, mouthStart, mouthEnd: true, deltaStart: pieceDeltaStart && !mouthStart, deltaEnd: false });
            }
            current = [];
            mouthStart = false;
            pieceDeltaStart = false;
        } else {
            current = [shoreCross(prev, p, lake)];
            mouthStart = true;
            pieceDeltaStart = false;
            if (!inside) current.push(p);
        }
        prev = p;
        prevIn = inside;
    }
    if (current.length >= 2 && !prevIn) {
        pieces.push({
            pts: current,
            mouthStart,
            mouthEnd: false,
            deltaStart: pieceDeltaStart && !mouthStart,
            deltaEnd: !!chain.deltaEnd,
        });
    }
    return pieces.filter(piece => piece.pts.length >= 2 && pathLength(piece.pts) > 0.4);
}

function flareFactor(flow: MouthFlow) {
    return flow === "in" ? INFLOW_FLARE : OUTFLOW_FLARE;
}

function applyFlare(pts: RiverSample[], mouth: RiverMouth) {
    const s = arcLengths(pts);
    const total = s[s.length - 1];
    const span = FLARE_SPAN * mouth.width;
    const target = mouth.flared;
    for (let i = 0; i < pts.length; i++) {
        const dist = mouth.atStart ? s[i] : total - s[i];
        if (dist > span) continue;
        const t = smoothstep(span, 0, dist);
        const width = pts[i].width + (target - pts[i].width) * t;
        const scale = pts[i].width > 1e-3 ? width / pts[i].width : 1;
        pts[i].width = width;
        pts[i].left *= scale;
        pts[i].right *= scale;
        const outlineScale = width <= 1e-3 ? 0 : Math.max(0.3, Math.min(1.7, width / RIVER_W));
        pts[i].outline = Math.max(pts[i].outline * Math.min(scale, 1.35), 0.035 * (31 / 6) * outlineScale);
    }
}

function sideFromBank(mouth: RiverMouth, bank: RiverPt): RiverPt {
    const dx = bank.x - mouth.x, dy = bank.y - mouth.y;
    const m = Math.hypot(dx, dy) || 1;
    return { x: dx / m, y: dy / m };
}

function curveBanks(
    chain: RiverChain,
    mouth: RiverMouth,
    lake: LakeField,
    banks: { left: RiverPt[]; right: RiverPt[] }
) {
    const pts = chain.pts;
    const s = arcLengths(pts);
    const total = s[s.length - 1];
    const mouthIndex = mouth.atStart ? 0 : pts.length - 1;
    const leftShore = shoreAlong(lake, { x: mouth.x, y: mouth.y }, sideFromBank(mouth, banks.left[mouthIndex]), mouth.flared / 2);
    const rightShore = shoreAlong(lake, { x: mouth.x, y: mouth.y }, sideFromBank(mouth, banks.right[mouthIndex]), mouth.flared / 2);
    const curve = CURVE_SPAN * mouth.width;

    for (let i = 0; i < pts.length; i++) {
        const dist = mouth.atStart ? s[i] : total - s[i];
        if (dist > curve) continue;
        // Widen first, then ease the last stretch onto the shoreline.
        const t = smoothstep(curve, 0, dist);
        const ease = t * t;
        const left = {
            x: banks.left[i].x + (leftShore.x - banks.left[i].x) * ease,
            y: banks.left[i].y + (leftShore.y - banks.left[i].y) * ease,
        };
        const right = {
            x: banks.right[i].x + (rightShore.x - banks.right[i].x) * ease,
            y: banks.right[i].y + (rightShore.y - banks.right[i].y) * ease,
        };
        pts[i].bankL = left;
        pts[i].bankR = right;
        pts[i].left = Math.hypot(left.x - pts[i].x, left.y - pts[i].y);
        pts[i].right = Math.hypot(right.x - pts[i].x, right.y - pts[i].y);
    }

    pts[mouthIndex].bankL = leftShore;
    pts[mouthIndex].bankR = rightShore;
    pts[mouthIndex].left = Math.hypot(leftShore.x - mouth.x, leftShore.y - mouth.y);
    pts[mouthIndex].right = Math.hypot(rightShore.x - mouth.x, rightShore.y - mouth.y);
    mouth.shore = shoreBetween(lake, leftShore, rightShore);
}

function shoreBetween(lake: LakeField, from: RiverPt, to: RiverPt) {
    const pts = [{ x: from.x, y: from.y }];
    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    const steps = Math.max(4, Math.ceil(dist / 0.6));
    for (let i = 1; i < steps; i++) {
        const t = i / steps;
        pts.push(snapToShore(lake, {
            x: from.x + (to.x - from.x) * t,
            y: from.y + (to.y - from.y) * t,
        }));
    }
    pts.push({ x: to.x, y: to.y });
    return pts;
}

function mouthDirection(pts: RiverSample[], atStart: boolean, lake: LakeField): RiverPt {
    const tan = atStart ? tangentAt(pts, 0) : tangentAt(pts, pts.length - 1);
    const outward = atStart ? { x: -tan.x, y: -tan.y } : tan;
    const p = atStart ? pts[0] : pts[pts.length - 1];
    return intoLake(lake, p.x, p.y, outward);
}

/**
 * Cut rivers at the lake shore, flare each mouth, and record inflow or outflow.
 * Chains are in the same coordinates as the lake field.
 */
export function prepareLakeMouths(
    chains: RiverChain[],
    lake: LakeField,
    ends: RiverEndContext
): { chains: RiverChain[]; mouths: RiverMouth[] } {
    const cut: RiverChain[] = [];
    for (const chain of chains) {
        for (const piece of cutChain(chain, lake, ends)) {
            cut.push({
                pts: piece.pts,
                deltaStart: piece.deltaStart,
                deltaEnd: piece.deltaEnd,
                mouths: [
                    ...(piece.mouthStart ? [{ atStart: true } as RiverMouth] : []),
                    ...(piece.mouthEnd ? [{ atStart: false } as RiverMouth] : []),
                ],
            });
        }
    }

    const mouths: RiverMouth[] = [];
    cut.forEach((chain, chainIndex) => {
        const built: RiverMouth[] = [];
        for (const stub of chain.mouths ?? []) {
            const atStart = stub.atStart;
            const p = atStart ? chain.pts[0] : chain.pts[chain.pts.length - 1];
            const flow = classifyMouth(cut, chainIndex, atStart, lake, ends);
            const dir = mouthDirection(chain.pts, atStart, lake);
            const width = Math.max(0.55 * RIVER_W, p.width);
            built.push({
                atStart,
                flow,
                width,
                flared: width * flareFactor(flow),
                x: p.x,
                y: p.y,
                dx: dir.x,
                dy: dir.y,
            });
        }
        chain.mouths = built;
        for (const mouth of built) applyFlare(chain.pts, mouth);
        const banks = chainBankPoints(chain, false);
        for (const mouth of built) {
            curveBanks(chain, mouth, lake, banks);
            mouths.push(mouth);
        }
    });
    return { chains: cut.filter(chain => chain.pts.length >= 2), mouths };
}

function pointInPoly(poly: RiverPt[], x: number, y: number) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const a = poly[i], b = poly[j];
        if ((a.y > y) === (b.y > y)) continue;
        const at = (b.x - a.x) * (y - a.y) / ((b.y - a.y) || 1e-9) + a.x;
        if (x < at) inside = !inside;
    }
    return inside;
}

function distToPoly(poly: RiverPt[], x: number, y: number) {
    let best = Infinity;
    for (let i = 0; i < poly.length; i++) {
        const a = poly[i];
        const b = poly[(i + 1) % poly.length];
        const dx = b.x - a.x, dy = b.y - a.y;
        const len2 = dx * dx + dy * dy;
        const t = len2 < 1e-8 ? 0 : clamp(((x - a.x) * dx + (y - a.y) * dy) / len2, 0, 1);
        const px = x - (a.x + dx * t), py = y - (a.y + dy * t);
        const d2 = px * px + py * py;
        if (d2 < best) best = d2;
    }
    return Math.sqrt(best);
}

/** River field that includes the flared mouth, with a short overlap into the lake. */
export function makeMouthRiverField(chains: RiverChain[], mouths: RiverMouth[], base: LakeField): LakeField {
    const polys: RiverPt[][] = [];
    for (const chain of chains) {
        if (!chain.mouths?.length) continue;
        const banks = chainBankPoints(chain, false);
        for (const mouth of chain.mouths) {
            const s = arcLengths(chain.pts);
            const total = s[s.length - 1];
            const left: RiverPt[] = [];
            const right: RiverPt[] = [];
            for (let i = 0; i < chain.pts.length; i++) {
                const dist = mouth.atStart ? s[i] : total - s[i];
                if (dist > CURVE_SPAN * mouth.width + RIVER_W) continue;
                left.push(banks.left[i]);
                right.push(banks.right[i]);
            }
            if (left.length < 2) continue;
            const mouthIndex = mouth.atStart ? 0 : chain.pts.length - 1;
            const leftShore = banks.left[mouthIndex];
            const rightShore = banks.right[mouthIndex];
            const overlap = 0.55;
            const poly = [
                ...left,
                { x: leftShore.x + mouth.dx * overlap, y: leftShore.y + mouth.dy * overlap },
                { x: mouth.x + mouth.dx * overlap, y: mouth.y + mouth.dy * overlap },
                { x: rightShore.x + mouth.dx * overlap, y: rightShore.y + mouth.dy * overlap },
                ...right.slice().reverse(),
            ];
            polys.push(poly);
        }
    }
    if (!polys.length) return base;
    // Outside its polygon a mouth contributes a negative distance, so it can
    // still raise a more negative base value. Skip only when the box is already
    // too far to beat the value found so far.
    const boxed = polys.map(poly => {
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (const p of poly) {
            if (p.x < minX) minX = p.x;
            if (p.y < minY) minY = p.y;
            if (p.x > maxX) maxX = p.x;
            if (p.y > maxY) maxY = p.y;
        }
        return { poly, minX, minY, maxX, maxY };
    });
    const boxDistance = (box: { minX: number; minY: number; maxX: number; maxY: number }, x: number, y: number) => {
        const dx = x < box.minX ? box.minX - x : x > box.maxX ? x - box.maxX : 0;
        const dy = y < box.minY ? box.minY - y : y > box.maxY ? y - box.maxY : 0;
        return dx === 0 && dy === 0 ? 0 : Math.hypot(dx, dy);
    };
    const consider = (poly: RiverPt[], x: number, y: number, best: number) => {
        const d = distToPoly(poly, x, y);
        const inside = pointInPoly(poly, x, y) ? d : -d;
        return inside > best ? inside : best;
    };
    return (x, y) => {
        let best = base(x, y);
        // The river field is -Infinity away from every chain, and a mouth still
        // sets that sample to its signed distance. Test the nearest box first so
        // later boxes can be rejected without walking the polygon.
        let nearest = -1;
        let nearestDist = Infinity;
        for (let n = 0; n < boxed.length; n++) {
            const dist = boxDistance(boxed[n], x, y);
            if (dist < nearestDist) {
                nearestDist = dist;
                nearest = n;
            }
        }
        if (nearest >= 0 && (!Number.isFinite(best) || nearestDist === 0 || -nearestDist > best)) {
            best = consider(boxed[nearest].poly, x, y, best);
        }
        for (let n = 0; n < boxed.length; n++) {
            if (n === nearest) continue;
            const dist = boxDistance(boxed[n], x, y);
            if (dist > 0 && -dist <= best) continue;
            best = consider(boxed[n].poly, x, y, best);
        }
        return best;
    };
}

export function inMouthOpening(mouths: RiverMouth[], x: number, y: number, extra = 0) {
    return mouths.some(mouth => {
        if (mouth.shore && mouth.shore.length > 1) {
            return distToOpenShore(mouth.shore, x, y) < 0.45 + extra;
        }
        return Math.hypot(x - mouth.x, y - mouth.y) < mouth.flared * 0.55 + extra;
    });
}

function distToOpenShore(shore: RiverPt[], x: number, y: number) {
    let best = Infinity;
    for (let i = 1; i < shore.length; i++) {
        const a = shore[i - 1], b = shore[i];
        const dx = b.x - a.x, dy = b.y - a.y;
        const len2 = dx * dx + dy * dy;
        const t = len2 < 1e-8 ? 0 : clamp(((x - a.x) * dx + (y - a.y) * dy) / len2, 0, 1);
        best = Math.min(best, Math.hypot(x - (a.x + dx * t), y - (a.y + dy * t)));
    }
    return best;
}

export function mouthCurrentFade(chain: RiverChain, index: number) {
    if (!chain.mouths?.length) return 1;
    const s = arcLengths(chain.pts);
    const total = s[s.length - 1];
    let fade = 1;
    for (const mouth of chain.mouths) {
        const dist = mouth.atStart ? s[index] : total - s[index];
        fade = Math.min(fade, smoothstep(0, 1.5 * mouth.width, dist));
    }
    return fade;
}
