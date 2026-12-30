import { useEffect, useMemo, useRef, useState } from "react";
import type { Layer } from "@hexforge/common/interfaces/render/pathTypes";
import { PATH_COLORS } from "@hexforge/common/utilities/path/pathScene";
import { invalidateCanvasMask } from "../GeoUtils/checkingCollision";
import type { Point } from "@hexforge/common/interfaces/render/pathTypes";
import { planRiverSprites, riverMouths, riverRuns, type RiverMouth, type RiverSpriteDraw } from "./planRiverSprites";
import { FORK_SPRITE, HINGE_SPRITES, STRAIGHT_SPRITES } from "./riverSpriteCatalog";
import { RIVER_SPRITE_SOURCES } from "./riverSpriteCatalog";

const imageCache = new Map<string, Promise<HTMLImageElement>>();

/** Water outline ink, from the lake shore stroke. */
const RIVER_OUTLINE = "#696969";
/** Map pixels. Matches the lake outline closely enough to read as the same shore line. */
const OUTLINE_RADIUS = 1.25;
/** Solid channel only. The SVG's 40% shadow would otherwise thicken the rim. */
const BODY_ALPHA = 160;
const EXTENT = 84;

function loadImage(src: string): Promise<HTMLImageElement> {
  let result = imageCache.get(src);
  if (!result) {
    result = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
    imageCache.set(src, result);
  }
  return result;
}

function parseColor(color: string): [number, number, number] {
  const hex = color.replace("#", "");
  const n = parseInt(hex.length === 3 ? hex.split("").map((c) => c + c).join("") : hex, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function parseMatrix(matrix: string): [number, number, number, number, number, number] {
  const values = matrix.slice(matrix.indexOf("(") + 1, -1).split(",").map((part) => Number(part.trim()));
  return [values[0], values[1], values[2], values[3], values[4], values[5]];
}

function clipRiver(ctx: CanvasRenderingContext2D, draw: RiverSpriteDraw) {
  if (!draw.clip) return;
  const { x, y, heading, length, halfWidth } = draw.clip;
  const rad = (heading * Math.PI) / 180;
  const dir = { x: Math.sin(rad), y: -Math.cos(rad) };
  const perp = { x: -dir.y, y: dir.x };
  const corner = (along: number, side: number) => ({
    x: x + dir.x * along + perp.x * side + EXTENT,
    y: y + dir.y * along + perp.y * side + EXTENT,
  });
  const points = [corner(-1.5, halfWidth), corner(length, halfWidth), corner(length, -halfWidth), corner(-1.5, -halfWidth)];
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
  ctx.clip();
}

/** Zhang-Suen thinning. Leaves a one-pixel centerline of the channel. */
function thin(body: Uint8Array, size: number): Uint8Array {
  const skel = new Uint8Array(body);
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= size || y >= size ? 0 : skel[y * size + x]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const step of [0, 1]) {
      const remove: number[] = [];
      for (let y = 1; y < size - 1; y++) {
        for (let x = 1; x < size - 1; x++) {
          if (!skel[y * size + x]) continue;
          const p2 = at(x, y - 1);
          const p3 = at(x + 1, y - 1);
          const p4 = at(x + 1, y);
          const p5 = at(x + 1, y + 1);
          const p6 = at(x, y + 1);
          const p7 = at(x - 1, y + 1);
          const p8 = at(x - 1, y);
          const p9 = at(x - 1, y - 1);
          const neighbors = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
          if (neighbors < 2 || neighbors > 6) continue;
          const ring = [p2, p3, p4, p5, p6, p7, p8, p9, p2];
          let transitions = 0;
          for (let i = 0; i < 8; i++) if (ring[i] === 0 && ring[i + 1] === 1) transitions++;
          if (transitions !== 1) continue;
          if (step === 0) {
            if (p2 * p4 * p6 !== 0 || p4 * p6 * p8 !== 0) continue;
          } else if (p2 * p4 * p8 !== 0 || p2 * p6 * p8 !== 0) continue;
          remove.push(y * size + x);
        }
      }
      if (remove.length) changed = true;
      for (const index of remove) skel[index] = 0;
    }
  }
  return skel;
}

function fillHoles(body: Uint8Array, size: number) {
  const outside = new Uint8Array(body.length);
  const stack: number[] = [];
  const push = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const index = y * size + x;
    if (body[index] || outside[index]) return;
    outside[index] = 1;
    stack.push(index);
  };

  for (let i = 0; i < size; i++) {
    push(i, 0);
    push(i, size - 1);
    push(0, i);
    push(size - 1, i);
  }

  while (stack.length) {
    const index = stack.pop()!;
    const x = index % size;
    const y = (index - x) / size;
    push(x + 1, y);
    push(x - 1, y);
    push(x, y + 1);
    push(x, y - 1);
  }

  for (let i = 0; i < body.length; i++) {
    if (!body[i] && !outside[i]) body[i] = 1;
  }
}

/**
 * Replace a curled mouth with a short straight stub along the edge heading.
 * The stub ends square so the neighbour can join without a hooked tip.
 */
function canvasPoint(point: Point): Point {
  return { x: point.x + EXTENT, y: point.y + EXTENT };
}

function nearestSkeletonWithin(
  skel: Uint8Array,
  size: number,
  point: Point,
  reach: number
): number {
  let best = -1;
  let bestDist = reach;
  const px = point.x;
  const py = point.y;
  const minX = Math.max(0, Math.floor(px - reach));
  const maxX = Math.min(size - 1, Math.ceil(px + reach));
  const minY = Math.max(0, Math.floor(py - reach));
  const maxY = Math.min(size - 1, Math.ceil(py + reach));
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      if (!skel[y * size + x]) continue;
      const dist = Math.hypot(x + 0.5 - px, y + 0.5 - py);
      if (dist < bestDist) {
        bestDist = dist;
        best = y * size + x;
      }
    }
  }
  return best;
}

function mapHalfWidths(points: { x: number; y: number }[], field: Float32Array, size: number): number[] {
  return points.map((point) => {
    const x = Math.max(0, Math.min(size - 1, Math.round(point.x)));
    const y = Math.max(0, Math.min(size - 1, Math.round(point.y)));
    const measured = field[y * size + x];
    return Math.max(2.6, Math.min(3.3, measured > 0 && measured < 20 ? measured : 3));
  });
}

/**
 * A leftover snare steps off the run and turns hard before it comes back.
 * Opposing turns cancel, so a net-turn test misses it. A meander bows gently.
 */
function openSteps(points: { x: number; y: number }[]): { x: number; y: number }[] {
  let next = points.map((point) => ({ ...point }));
  for (let guard = 0; guard < 10; guard++) {
    let found = false;
    outer: for (let i = 1; i < next.length - 4; i++) {
      for (let j = i + 4; j < next.length - 1 && j <= i + 20; j++) {
        const gap = Math.hypot(next[j].x - next[i].x, next[j].y - next[i].y);
        if (gap < 3.5 || gap > 18) continue;
        let travel = 0;
        let bow = 0;
        let sharp = 0;
        for (let k = i; k < j; k++) {
          travel += Math.hypot(next[k + 1].x - next[k].x, next[k + 1].y - next[k].y);
          const side = Math.abs(
            (next[k].x - next[i].x) * (next[j].y - next[i].y) - (next[k].y - next[i].y) * (next[j].x - next[i].x)
          ) / (gap || 1);
          if (side > bow) bow = side;
        }
        for (let k = i + 2; k <= j - 2; k++) {
          const inbound = headingBetween(next[k - 2], next[k]);
          const outbound = headingBetween(next[k], next[k + 2]);
          sharp = Math.max(sharp, headingDelta(inbound, outbound));
        }
        if (bow < 2.5 || travel < gap + 1.1 || sharp < 50) continue;
        const bridge: { x: number; y: number }[] = [];
        const steps = Math.max(2, Math.round(gap));
        for (let step = 0; step <= steps; step++) {
          const t = step / steps;
          bridge.push({
            x: next[i].x + (next[j].x - next[i].x) * t,
            y: next[i].y + (next[j].y - next[i].y) * t,
          });
        }
        next = [...next.slice(0, i), ...bridge, ...next.slice(j + 1)];
        found = true;
        break outer;
      }
    }
    if (!found) break;
  }
  return next;
}

/**
 * Hooks on the map are the sprite hooks after RIVER_SCALE.
 * The same reversal test opens them without flattening a meander.
 */
function openMapHooks(points: { x: number; y: number }[]): { x: number; y: number }[] {
  let next = points.map((point) => ({ ...point }));
  for (let guard = 0; guard < 12; guard++) {
    let found = false;
    outer: for (let i = 2; i < next.length - 2; i++) {
      const before = next[Math.max(0, i - 2)];
      const heading = headingBetween(before, next[i]);
      for (let j = i + 6; j < next.length - 2; j++) {
        const gap = Math.hypot(next[j].x - next[i].x, next[j].y - next[i].y);
        if (gap > 22) continue;
        let travel = 0;
        let bow = 0;
        let net = 0;
        for (let k = i; k < j; k++) {
          travel += Math.hypot(next[k + 1].x - next[k].x, next[k + 1].y - next[k].y);
          const span = gap || 1;
          const side = Math.abs((next[k].x - next[i].x) * (next[j].y - next[i].y) - (next[k].y - next[i].y) * (next[j].x - next[i].x)) / span;
          if (side > bow) bow = side;
          if (k > i) net += signedTurn(next, k);
        }
        const after = next[Math.min(next.length - 1, j + 2)];
        const turn = headingDelta(heading, headingBetween(next[j], after));
        // A snare swings off the chord and turns back. A meander bows without that reversal.
        const hooked = travel > gap + 2.5 && bow > 2.6 && Math.abs(net) > 95;
        // A short span is a hook only when the channel turns back on itself.
        const sharpShort = gap <= 8 && turn >= 100 && travel > gap + 1.5;
        if (!hooked && !sharpShort) continue;
        const bridge: { x: number; y: number }[] = [];
        const steps = Math.max(2, Math.round(gap));
        for (let step = 0; step <= steps; step++) {
          const t = step / steps;
          bridge.push({
            x: next[i].x + (next[j].x - next[i].x) * t,
            y: next[i].y + (next[j].y - next[i].y) * t,
          });
        }
        next = [...next.slice(0, i), ...bridge, ...next.slice(j + 1)];
        found = true;
        break outer;
      }
    }
    if (!found) break;
  }

  for (let guard = 0; guard < 6; guard++) {
    let found = false;
    outer: for (let i = 2; i < next.length - 6; i++) {
      let net = 0;
      for (let j = i + 1; j < next.length - 2; j++) {
        net += signedTurn(next, j);
        if (j - i < 8) continue;
        const gap = Math.hypot(next[j].x - next[i].x, next[j].y - next[i].y);
        if (Math.abs(net) < 130 || gap > 16) continue;
        const bridge: { x: number; y: number }[] = [];
        const steps = Math.max(2, Math.round(gap));
        for (let step = 0; step <= steps; step++) {
          const t = step / steps;
          bridge.push({
            x: next[i].x + (next[j].x - next[i].x) * t,
            y: next[i].y + (next[j].y - next[i].y) * t,
          });
        }
        next = [...next.slice(0, i), ...bridge, ...next.slice(j + 1)];
        found = true;
        break outer;
      }
    }
    if (!found) break;
  }
  return next;
}

/**
 * Sprite ends still curl after placement. Aim the last stretch at the run end
 * so a mouth meets its neighbour and a tip does not hook back on itself.
 */
function straightenEnd(
  points: { x: number; y: number }[],
  target: Point,
  reach: number,
  fromStart: boolean
): { x: number; y: number }[] {
  if (points.length < 6) return points;
  const ordered = fromStart ? points : [...points].reverse();
  // Measure along the channel. A hook can sit far from the mouth and still be the end snare.
  let cut = 0;
  let traveled = 0;
  while (cut < ordered.length - 4 && traveled < reach) {
    traveled += Math.hypot(ordered[cut + 1].x - ordered[cut].x, ordered[cut + 1].y - ordered[cut].y);
    cut++;
  }
  cut = Math.min(Math.max(cut, 2), ordered.length - 3);
  const anchor = ordered[cut];
  const next: { x: number; y: number }[] = [];
  const steps = Math.max(2, Math.round(Math.hypot(anchor.x - target.x, anchor.y - target.y)));
  for (let step = 0; step <= steps; step++) {
    const t = step / steps;
    next.push({
      x: target.x + (anchor.x - target.x) * t,
      y: target.y + (anchor.y - target.y) * t,
    });
  }
  for (let i = cut + 1; i < ordered.length; i++) next.push({ ...ordered[i] });
  return fromStart ? next : next.reverse();
}

/**
 * A snare loses ground toward the far end, then gains it back.
 * A meander keeps moving toward that end, so it stays.
 */
function dropReversals(points: { x: number; y: number }[]): { x: number; y: number }[] {
  if (points.length < 8) return points;
  let next = points.map((point) => ({ ...point }));
  for (let guard = 0; guard < 6; guard++) {
    const start = next[0];
    const end = next[next.length - 1];
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const len = Math.hypot(dx, dy);
    if (len < 8) break;
    const ux = dx / len;
    const uy = dy / len;
    const progress = next.map((point) => (point.x - start.x) * ux + (point.y - start.y) * uy);

    let peakAt = 0;
    let cutFrom = -1;
    let cutTo = -1;
    for (let i = 1; i < next.length; i++) {
      if (progress[i] >= progress[peakAt]) {
        peakAt = i;
        continue;
      }
      if (progress[peakAt] - progress[i] < 4.5) continue;
      let recover = -1;
      for (let j = i + 1; j < next.length; j++) {
        if (progress[j] >= progress[peakAt] - 0.5) {
          recover = j;
          break;
        }
      }
      if (recover < 0 || recover - peakAt < 4) continue;
      cutFrom = peakAt;
      cutTo = recover;
      break;
    }
    if (cutFrom < 0) break;

    const bridge: { x: number; y: number }[] = [];
    const gap = Math.hypot(next[cutTo].x - next[cutFrom].x, next[cutTo].y - next[cutFrom].y);
    const steps = Math.max(2, Math.round(gap));
    for (let step = 0; step <= steps; step++) {
      const t = step / steps;
      bridge.push({
        x: next[cutFrom].x + (next[cutTo].x - next[cutFrom].x) * t,
        y: next[cutFrom].y + (next[cutTo].y - next[cutFrom].y) * t,
      });
    }
    next = [...next.slice(0, cutFrom), ...bridge, ...next.slice(cutTo + 1)];
  }
  return next;
}

function mouthNear(point: Point, mouths: RiverMouth[]): RiverMouth | null {
  let best: RiverMouth | null = null;
  let bestDist = 2;
  for (const mouth of mouths) {
    const dist = Math.hypot(mouth.x - point.x, mouth.y - point.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = mouth;
    }
  }
  return best;
}

/**
 * A sprite curl at the edge doubles back beside the mouth.
 * Drop that curl and run the last stretch straight along the edge heading
 * so the neighbour meets a square end.
 */
function approachMouth(
  points: { x: number; y: number }[],
  mouth: RiverMouth,
  fromStart: boolean
): { x: number; y: number }[] {
  if (points.length < 6) return points;
  const ordered = (fromStart ? points : [...points].reverse()).map((point) => ({ ...point }));
  const rad = (mouth.heading * Math.PI) / 180;
  const outward = { x: Math.sin(rad), y: -Math.cos(rad) };
  const inland = { x: -outward.x, y: -outward.y };
  const mx = mouth.x + EXTENT;
  const my = mouth.y + EXTENT;
  // Hold the shared edge line through the neighbour overlap, then ease into the meander.
  const hold = 11;
  const tx = mx + inland.x * hold;
  const ty = my + inland.y * hold;

  let cut = -1;
  let best = Infinity;
  const consider = (minAlong: number, maxAlong: number) => {
    for (let i = 6; i < ordered.length - 2; i++) {
      const dx = ordered[i].x - mx;
      const dy = ordered[i].y - my;
      const alongIn = dx * inland.x + dy * inland.y;
      if (alongIn < minAlong || alongIn > maxAlong) continue;
      const side = Math.abs(dx * -inland.y + dy * inland.x);
      // Stay near the edge line so the join does not kink, but still meet the channel.
      const score = side * 2 + Math.abs(alongIn - (hold + 6));
      if (score < best) {
        best = score;
        cut = i;
      }
    }
  };
  consider(hold + 2, 26);
  if (cut < 0) consider(6, 28);
  if (cut < 2) return fromStart ? ordered : ordered.reverse();

  const anchor = ordered[cut];
  const next: { x: number; y: number }[] = [];
  const pushLine = (ax: number, ay: number, bx: number, by: number) => {
    const steps = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay)));
    const start = next.length ? 1 : 0;
    for (let step = start; step <= steps; step++) {
      const t = step / steps;
      next.push({ x: ax + (bx - ax) * t, y: ay + (by - ay) * t });
    }
  };
  pushLine(mx, my, tx, ty);

  const side = Math.abs((anchor.x - mx) * -inland.y + (anchor.y - my) * inland.x);
  if (side > 1.3 || Math.hypot(anchor.x - tx, anchor.y - ty) > 2) {
    // Leave the hold along the edge heading, then curve onto the channel.
    const span = Math.max(4, Math.hypot(anchor.x - tx, anchor.y - ty));
    const cx = tx + inland.x * span * 0.55;
    const cy = ty + inland.y * span * 0.55;
    const steps = Math.max(4, Math.round(span));
    for (let step = 1; step <= steps; step++) {
      const t = step / steps;
      const u = 1 - t;
      next.push({
        x: u * u * tx + 2 * u * t * cx + t * t * anchor.x,
        y: u * u * ty + 2 * u * t * cy + t * t * anchor.y,
      });
    }
  }
  for (let i = cut + 1; i < ordered.length; i++) next.push({ ...ordered[i] });
  return fromStart ? next : next.reverse();
}

function aimRunEnds(
  points: { x: number; y: number }[],
  from: Point,
  to: Point,
  mouths: RiverMouth[]
): { x: number; y: number }[] {
  const startMouth = mouthNear(from, mouths);
  const endMouth = mouthNear(to, mouths);
  const aimedStart = startMouth
    ? approachMouth(points, startMouth, true)
    : straightenEnd(points, canvasPoint(from), 8, true);
  return endMouth
    ? approachMouth(aimedStart, endMouth, false)
    : straightenEnd(aimedStart, canvasPoint(to), 8, false);
}

/**
 * Placed sprites can overlap into a loop even after each sprite is cleaned.
 * Keep one centerline per run and restamp the channel from that line.
 */
function rebuildPlacedChannel(
  body: Uint8Array,
  size: number,
  runs: { from: Point; to: Point }[],
  mouths: RiverMouth[]
): { x: number; y: number }[][] {
  if (!runs.length) return [];
  const skel = thin(body, size);
  const field = distanceField(body, size, size);
  const opened: { x: number; y: number }[][] = [];

  for (const run of runs) {
    const from = nearestSkeletonWithin(skel, size, canvasPoint(run.from), 12);
    const to = nearestSkeletonWithin(skel, size, canvasPoint(run.to), 12);
    if (from < 0 || to < 0 || from === to) continue;
    const path = skeletonPath(skel, size, size, from, to);
    if (!path || path.length < 3) continue;
    // skeletonPath walks from the hub back to the outer end. Aiming needs the outer end first.
    const raw = pathPoints(path, size).reverse();
    const cleared = openMapHooks(raw);
    const aimedOnce = aimRunEnds(cleared, run.from, run.to, mouths);
    let aimed = openSteps(dropReversals(openMapHooks(aimedOnce)));
    for (let pass = 0; pass < 4; pass++) {
      const prev = aimed.map((point) => ({ ...point }));
      for (let i = 2; i < aimed.length - 2; i++) {
        // Keep the mouth approach straight. Smoothing would bow it back into the curl.
        const nearStart = Math.hypot(aimed[i].x - aimed[0].x, aimed[i].y - aimed[0].y) < 16;
        const nearEnd = Math.hypot(aimed[i].x - aimed[aimed.length - 1].x, aimed[i].y - aimed[aimed.length - 1].y) < 16;
        if (nearStart || nearEnd) continue;
        aimed[i].x = (prev[i - 1].x + prev[i].x * 2 + prev[i + 1].x) / 4;
        aimed[i].y = (prev[i - 1].y + prev[i].y * 2 + prev[i + 1].y) / 4;
      }
    }
    opened.push(openSteps(dropReversals(aimed)));
  }
  if (!opened.length) return [];

  const widths = opened.map((run) => {
    const measured = mapHalfWidths(run, field, size);
    // Neighbours meet with the same width, so the join does not step.
    return measured.map((half, index) => {
      const point = run[index];
      const nearMouth = mouths.some((mouth) => Math.hypot(point.x - (mouth.x + EXTENT), point.y - (mouth.y + EXTENT)) < 14);
      return nearMouth ? 3 : half;
    });
  });
  const rebuilt = new Uint8Array(body.length);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      for (let r = 0; r < opened.length; r++) {
        const hit = nearestOnPath(px, py, opened[r], widths[r]);
        if (hit.dist <= hit.half + 0.35) {
          rebuilt[y * size + x] = 1;
          break;
        }
      }
    }
  }

  let kept = 0;
  for (let i = 0; i < rebuilt.length; i++) kept += rebuilt[i];
  if (kept > 30) body.set(rebuilt);
  return opened;
}

/** Drop a curl that still sticks out past the mouth after the channel is restamped. */
function clipPastMouths(body: Uint8Array, size: number, mouths: RiverMouth[]) {
  for (const mouth of mouths) {
    const rad = (mouth.heading * Math.PI) / 180;
    const outward = { x: Math.sin(rad), y: -Math.cos(rad) };
    const mx = mouth.x + EXTENT;
    const my = mouth.y + EXTENT;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const index = y * size + x;
        if (!body[index]) continue;
        const dx = x + 0.5 - mx;
        const dy = y + 0.5 - my;
        const along = dx * outward.x + dy * outward.y;
        const side = Math.abs(-dx * outward.y + dy * outward.x);
        if (along > 0.8 && side < 8) body[index] = 0;
      }
    }
  }
}

/** If the channel stops just short of a mouth, carry it through so the neighbour can join. */
function reachMouths(body: Uint8Array, size: number, mouths: RiverMouth[]) {
  for (const mouth of mouths) {
    const rad = (mouth.heading * Math.PI) / 180;
    const dir = { x: Math.sin(rad), y: -Math.cos(rad) };
    const mx = mouth.x + EXTENT;
    const my = mouth.y + EXTENT;
    let nearest = Infinity;
    let nx = mx;
    let ny = my;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (!body[y * size + x]) continue;
        const dist = Math.hypot(x + 0.5 - mx, y + 0.5 - my);
        if (dist < nearest) {
          nearest = dist;
          nx = x + 0.5;
          ny = y + 0.5;
        }
      }
    }
    // A channel that already reaches the mouth stays as it is. Stamping it again fattens the end.
    if (!Number.isFinite(nearest) || nearest <= 1.4 || nearest > 10) continue;

    const half = 3;
    const endX = mx + dir.x * 1.6;
    const endY = my + dir.y * 1.6;
    const steps = Math.max(2, Math.ceil(Math.hypot(endX - nx, endY - ny) * 2));
    for (let step = 0; step <= steps; step++) {
      const t = step / steps;
      const cx = nx + (endX - nx) * t;
      const cy = ny + (endY - ny) * t;
      const reach = Math.ceil(half);
      for (let dy = -reach; dy <= reach; dy++) {
        for (let dx = -reach; dx <= reach; dx++) {
          if (dx * dx + dy * dy > half * half) continue;
          const x = Math.round(cx + dx);
          const y = Math.round(cy + dy);
          if (x < 0 || y < 0 || x >= size || y >= size) continue;
          body[y * size + x] = 1;
        }
      }
    }
  }
}

/**
 * Outline pixels that cap an open river mouth. Side banks stay outlined;
 * the end face stays open so a neighbour's channel can join without a gray bar.
 */
function mouthCaps(size: number, mouths: RiverMouth[]): Uint8Array {
  const caps = new Uint8Array(size * size);
  for (const mouth of mouths) {
    const rad = (mouth.heading * Math.PI) / 180;
    const dir = { x: Math.sin(rad), y: -Math.cos(rad) };
    const mx = mouth.x + EXTENT;
    const my = mouth.y + EXTENT;
    // Open the end face and the short overlap past the border. Side banks stay outlined inland.
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x + 0.5 - mx;
        const dy = y + 0.5 - my;
        const along = dx * dir.x + dy * dir.y;
        const side = Math.abs(-dx * dir.y + dy * dir.x);
        if (along < -7.5 || along > 3.2) continue;
        if (side > 6.2) continue;
        caps[y * size + x] = 1;
      }
    }
  }
  return caps;
}

const cleanedSprites = new Map<string, HTMLCanvasElement>();

function fillHolesRect(body: Uint8Array, width: number, height: number) {
  const outside = new Uint8Array(body.length);
  const stack: number[] = [];
  const push = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const index = y * width + x;
    if (body[index] || outside[index]) return;
    outside[index] = 1;
    stack.push(index);
  };
  for (let x = 0; x < width; x++) {
    push(x, 0);
    push(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    push(0, y);
    push(width - 1, y);
  }
  while (stack.length) {
    const index = stack.pop()!;
    const x = index % width;
    const y = (index - x) / width;
    push(x + 1, y);
    push(x - 1, y);
    push(x, y + 1);
    push(x, y - 1);
  }
  for (let i = 0; i < body.length; i++) if (!body[i] && !outside[i]) body[i] = 1;
}

function thinRect(body: Uint8Array, width: number, height: number): Uint8Array {
  const skel = new Uint8Array(body);
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= width || y >= height ? 0 : skel[y * width + x]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const step of [0, 1]) {
      const remove: number[] = [];
      for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
          if (!skel[y * width + x]) continue;
          const p2 = at(x, y - 1);
          const p3 = at(x + 1, y - 1);
          const p4 = at(x + 1, y);
          const p5 = at(x + 1, y + 1);
          const p6 = at(x, y + 1);
          const p7 = at(x - 1, y + 1);
          const p8 = at(x - 1, y);
          const p9 = at(x - 1, y - 1);
          const neighbors = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
          if (neighbors < 2 || neighbors > 6) continue;
          const ring = [p2, p3, p4, p5, p6, p7, p8, p9, p2];
          let transitions = 0;
          for (let i = 0; i < 8; i++) if (ring[i] === 0 && ring[i + 1] === 1) transitions++;
          if (transitions !== 1) continue;
          if (step === 0) {
            if (p2 * p4 * p6 !== 0 || p4 * p6 * p8 !== 0) continue;
          } else if (p2 * p4 * p8 !== 0 || p2 * p6 * p8 !== 0) continue;
          remove.push(y * width + x);
        }
      }
      if (remove.length) changed = true;
      for (const index of remove) skel[index] = 0;
    }
  }
  return skel;
}

function spritePorts(src: string): Point[] {
  const straight = STRAIGHT_SPRITES.find((sprite) => sprite.src === src);
  if (straight) return [straight.start, straight.end];
  const hinge = HINGE_SPRITES.find((sprite) => sprite.src === src);
  if (hinge) return hinge.ports;
  if (src === FORK_SPRITE.src) return FORK_SPRITE.ports;
  return [];
}

function nearestSkeleton(skel: Uint8Array, width: number, height: number, point: Point): number {
  let best = -1;
  let bestDist = Infinity;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!skel[y * width + x]) continue;
      const dist = Math.hypot(x + 0.5 - point.x, y + 0.5 - point.y);
      if (dist < bestDist) {
        bestDist = dist;
        best = y * width + x;
      }
    }
  }
  return best;
}

function skeletonPath(skel: Uint8Array, width: number, height: number, from: number, to: number): number[] | null {
  const parent = new Int32Array(skel.length).fill(-1);
  const queue = [from];
  parent[from] = from;
  for (let q = 0; q < queue.length; q++) {
    const index = queue[q];
    if (index === to) break;
    const x = index % width;
    const y = (index - x) / width;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const xx = x + dx;
        const yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= width || yy >= height) continue;
        const next = yy * width + xx;
        if (!skel[next] || parent[next] >= 0) continue;
        parent[next] = index;
        queue.push(next);
      }
    }
  }
  if (parent[to] < 0) return null;
  const path: number[] = [];
  let cursor = to;
  while (cursor !== from) {
    path.push(cursor);
    cursor = parent[cursor];
  }
  path.push(from);
  return path;
}

/**
 * Keep the channel that runs between the sprite ports.
 * Side hooks and the far side of a loop are dropped.
 */
function pathPoints(path: number[], width: number): { x: number; y: number }[] {
  return path.map((index) => {
    const x = index % width;
    return { x: x + 0.5, y: (index - x) / width + 0.5 };
  });
}

function turnDegrees(a: { x: number; y: number }, b: { x: number; y: number }, c: { x: number; y: number }): number {
  const v1x = b.x - a.x;
  const v1y = b.y - a.y;
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;
  const n1 = Math.hypot(v1x, v1y) || 1;
  const n2 = Math.hypot(v2x, v2y) || 1;
  const dot = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (n1 * n2)));
  return (Math.acos(dot) * 180) / Math.PI;
}

function headingBetween(a: { x: number; y: number }, b: { x: number; y: number }): number {
  let angle = (Math.atan2(b.x - a.x, a.y - b.y) * 180) / Math.PI;
  if (angle < 0) angle += 360;
  return angle;
}

function headingDelta(a: number, b: number): number {
  const delta = Math.abs(a - b) % 360;
  return delta > 180 ? 360 - delta : delta;
}

/**
 * A hook doubles back: points far apart along the channel sit close together
 * and face opposite ways. Replace that stretch with the chord between its ends.
 */
function unfoldHooks(points: { x: number; y: number }[]): { x: number; y: number }[] {
  let next = points.map((point) => ({ ...point }));
  for (let guard = 0; guard < 8; guard++) {
    let found = false;
    outer: for (let i = 2; i < next.length - 2; i++) {
      const before = next[Math.max(0, i - 3)];
      const heading = headingBetween(before, next[i]);
      for (let j = i + 16; j < next.length - 2; j++) {
        const gap = Math.hypot(next[j].x - next[i].x, next[j].y - next[i].y);
        if (gap > 13.4) continue;
        const after = next[Math.min(next.length - 1, j + 3)];
        const turn = headingDelta(heading, headingBetween(next[j], after));
        // Banks touch near 12px. A reversal above that is still a hook.
        if (gap > 12 && turn < 100) continue;
        const bridge: { x: number; y: number }[] = [];
        const steps = Math.max(2, Math.round(gap));
        for (let step = 0; step <= steps; step++) {
          const t = step / steps;
          bridge.push({
            x: next[i].x + (next[j].x - next[i].x) * t,
            y: next[i].y + (next[j].y - next[i].y) * t,
          });
        }
        next = [...next.slice(0, i), ...bridge, ...next.slice(j + 1)];
        found = true;
        break outer;
      }
    }
    if (!found) break;
  }
  return next;
}

function signedTurn(points: { x: number; y: number }[], index: number): number {
  const a = points[index - 1];
  const b = points[index];
  const c = points[index + 1];
  const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
  const dot = (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y);
  return (Math.atan2(cross, dot) * 180) / Math.PI;
}

/**
 * A curl keeps turning the same way until the channel faces back on itself.
 * A meander turns one way and then the other, so its net turn stays small.
 */
function unfoldCurls(points: { x: number; y: number }[]): { x: number; y: number }[] {
  let next = points.map((point) => ({ ...point }));
  for (let guard = 0; guard < 8; guard++) {
    let found = false;
    outer: for (let i = 2; i < next.length - 8; i++) {
      let net = 0;
      for (let j = i + 1; j < next.length - 2; j++) {
        net += signedTurn(next, j);
        if (j - i < 12) continue;
        const gap = Math.hypot(next[j].x - next[i].x, next[j].y - next[i].y);
        if (Math.abs(net) < 145 || gap > 22) continue;
        const bridge: { x: number; y: number }[] = [];
        const steps = Math.max(2, Math.round(gap));
        for (let step = 0; step <= steps; step++) {
          const t = step / steps;
          bridge.push({
            x: next[i].x + (next[j].x - next[i].x) * t,
            y: next[i].y + (next[j].y - next[i].y) * t,
          });
        }
        next = [...next.slice(0, i), ...bridge, ...next.slice(j + 1)];
        found = true;
        break outer;
      }
    }
    if (!found) break;
  }
  return next;
}

/**
 * Open tight hooks. Gentle meanders turn slowly, so they stay.
 * Ports stay pinned so the cleaned channel still meets its neighbours.
 */
function openHooks(points: { x: number; y: number }[]): { x: number; y: number }[] {
  const next = unfoldCurls(unfoldHooks(points)).map((point) => ({ ...point }));
  const span = 3;
  for (let pass = 0; pass < 18; pass++) {
    const prev = next.map((point) => ({ ...point }));
    for (let i = span; i < next.length - span; i++) {
      const turn = turnDegrees(prev[i - span], prev[i], prev[i + span]);
      if (turn < 36) continue;
      const pull = Math.min(0.7, (turn - 36) / 70);
      next[i].x = prev[i].x * (1 - pull) + ((prev[i - 1].x + prev[i + 1].x) / 2) * pull;
      next[i].y = prev[i].y * (1 - pull) + ((prev[i - 1].y + prev[i + 1].y) / 2) * pull;
    }
  }
  return next;
}

function distanceField(body: Uint8Array, width: number, height: number): Float32Array {
  const dist = new Float32Array(body.length);
  for (let i = 0; i < body.length; i++) dist[i] = body[i] ? 99 : 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (!body[i]) continue;
      let best = dist[i];
      if (x > 0) best = Math.min(best, dist[i - 1] + 1);
      if (y > 0) best = Math.min(best, dist[i - width] + 1);
      if (x > 0 && y > 0) best = Math.min(best, dist[i - width - 1] + 1.4);
      if (x + 1 < width && y > 0) best = Math.min(best, dist[i - width + 1] + 1.4);
      dist[i] = best;
    }
  }
  for (let y = height - 1; y >= 0; y--) {
    for (let x = width - 1; x >= 0; x--) {
      const i = y * width + x;
      if (!body[i]) continue;
      let best = dist[i];
      if (x + 1 < width) best = Math.min(best, dist[i + 1] + 1);
      if (y + 1 < height) best = Math.min(best, dist[i + width] + 1);
      if (x + 1 < width && y + 1 < height) best = Math.min(best, dist[i + width + 1] + 1.4);
      if (x > 0 && y + 1 < height) best = Math.min(best, dist[i + width - 1] + 1.4);
      dist[i] = best;
    }
  }
  return dist;
}

function nearestOnPath(
  x: number,
  y: number,
  points: { x: number; y: number }[],
  widths: number[]
): { dist: number; half: number } {
  let best = Infinity;
  let half = 4;
  for (let i = 1; i < points.length; i++) {
    const ax = points[i - 1].x;
    const ay = points[i - 1].y;
    const bx = points[i].x;
    const by = points[i].y;
    const vx = bx - ax;
    const vy = by - ay;
    const length2 = vx * vx + vy * vy || 1;
    let t = ((x - ax) * vx + (y - ay) * vy) / length2;
    t = Math.max(0, Math.min(1, t));
    const dx = x - (ax + vx * t);
    const dy = y - (ay + vy * t);
    const dist = Math.hypot(dx, dy);
    if (dist < best) {
      best = dist;
      half = widths[i - 1] * (1 - t) + widths[i] * t;
    }
  }
  return { dist: best, half };
}

function halfWidths(points: { x: number; y: number }[], field: Float32Array, width: number, height: number): number[] {
  return points.map((point) => {
    const x = Math.max(0, Math.min(width - 1, Math.round(point.x)));
    const y = Math.max(0, Math.min(height - 1, Math.round(point.y)));
    const measured = field[y * width + x];
    return Math.max(3.4, Math.min(6.4, measured > 0 && measured < 20 ? measured + 0.4 : 4.2));
  });
}

function junctionIndex(skel: Uint8Array, width: number, height: number, near: Point): number {
  let best = -1;
  let bestDist = Infinity;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const index = y * width + x;
      if (!skel[index]) continue;
      let neighbors = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          if (skel[(y + dy) * width + (x + dx)]) neighbors++;
        }
      }
      if (neighbors < 3) continue;
      const dist = Math.hypot(x + 0.5 - near.x, y + 0.5 - near.y);
      if (dist < bestDist) {
        bestDist = dist;
        best = index;
      }
    }
  }
  return best;
}

function cleanedSprite(image: HTMLImageElement, src: string, width: number, height: number): HTMLCanvasElement {
  const cached = cleanedSprites.get(src);
  if (cached) return cached;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  ctx.drawImage(image, 0, 0, width, height);

  const pixels = ctx.getImageData(0, 0, width, height);
  const body = new Uint8Array(width * height);
  for (let i = 0; i < body.length; i++) body[i] = pixels.data[i * 4 + 3] >= BODY_ALPHA ? 1 : 0;

  const skel = thinRect(body, width, height);
  const ports = spritePorts(src);
  const anchors = ports.map((port) => nearestSkeleton(skel, width, height, port)).filter((index) => index >= 0);
  const field = distanceField(body, width, height);
  const runs: { x: number; y: number }[][] = [];

  if (src === FORK_SPRITE.src && anchors.length === 3) {
    const hub = junctionIndex(skel, width, height, FORK_SPRITE.junction);
    if (hub >= 0) {
      for (const anchor of anchors) {
        const path = skeletonPath(skel, width, height, anchor, hub);
        if (path) {
          const opened = openHooks(pathPoints(path, width));
          runs.push(opened);
        }
      }
    }
  } else if (anchors.length >= 2) {
    const path = skeletonPath(skel, width, height, anchors[0], anchors[1]);
    if (path) {
      const opened = openHooks(pathPoints(path, width));
      runs.push(opened);
    }
  }

  if (runs.length) {
    const rebuilt = new Uint8Array(body.length);
    const runWidths = runs.map((run) => halfWidths(run, field, width, height));
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        let keep = false;
        for (let r = 0; r < runs.length && !keep; r++) {
          const hit = nearestOnPath(px, py, runs[r], runWidths[r]);
          // Stamp the opened centerline. Old hook pixels sit off this line and drop away.
          if (hit.dist <= hit.half + 0.45) keep = true;
        }
        if (keep) rebuilt[y * width + x] = 1;
      }
    }
    let kept = 0;
    for (let i = 0; i < rebuilt.length; i++) kept += rebuilt[i];
    if (kept > 40) body.set(rebuilt);
  }

  fillHolesRect(body, width, height);
  for (let i = 0; i < body.length; i++) {
    const offset = i * 4;
    if (body[i]) {
      pixels.data[offset] = 0;
      pixels.data[offset + 1] = 0;
      pixels.data[offset + 2] = 0;
      pixels.data[offset + 3] = 255;
    } else {
      pixels.data[offset + 3] = 0;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  cleanedSprites.set(src, canvas);
  return canvas;
}

/** Paint every river piece, then ink one outline around the joined channel. */
function paintRivers(
  canvas: HTMLCanvasElement,
  draws: RiverSpriteDraw[],
  images: Record<string, HTMLImageElement>,
  mouths: RiverMouth[],
  runs: { from: Point; to: Point }[]
) {
  const size = EXTENT * 2;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.clearRect(0, 0, size, size);
  for (const draw of draws) {
    const image = images[draw.src];
    if (!image) continue;
    const [a, b, c, d, e, f] = parseMatrix(draw.matrix);
    ctx.save();
    clipRiver(ctx, draw);
    ctx.setTransform(a, b, c, d, e + EXTENT, f + EXTENT);
    ctx.drawImage(cleanedSprite(image, draw.src, draw.width, draw.height), 0, 0, draw.width, draw.height);
    ctx.restore();
  }

  const pixels = ctx.getImageData(0, 0, size, size);
  const body = new Uint8Array(size * size);
  for (let i = 0; i < body.length; i++) {
    body[i] = pixels.data[i * 4 + 3] >= BODY_ALPHA ? 1 : 0;
  }
  fillHoles(body, size);
  rebuildPlacedChannel(body, size, runs, mouths);
  reachMouths(body, size, mouths);
  clipPastMouths(body, size, mouths);
  fillHoles(body, size);
  const caps = mouthCaps(size, mouths);

  const fill = parseColor(PATH_COLORS.rivers);
  const ink = parseColor(RIVER_OUTLINE);
  const radius = Math.ceil(OUTLINE_RADIUS);
  const radius2 = OUTLINE_RADIUS * OUTLINE_RADIUS;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const index = y * size + x;
      const offset = index * 4;
      if (body[index]) {
        pixels.data[offset] = fill[0];
        pixels.data[offset + 1] = fill[1];
        pixels.data[offset + 2] = fill[2];
        pixels.data[offset + 3] = 255;
        continue;
      }

      let rim = false;
      for (let dy = -radius; dy <= radius && !rim; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= size) continue;
        for (let dx = -radius; dx <= radius; dx++) {
          if (dx * dx + dy * dy > radius2) continue;
          const xx = x + dx;
          if (xx < 0 || xx >= size) continue;
          if (body[yy * size + xx]) {
            rim = true;
            break;
          }
        }
      }

      // Mouth faces stay open so a neighbour's channel can join without a gray bar.
      if (rim && !caps[index]) {
        pixels.data[offset] = ink[0];
        pixels.data[offset + 1] = ink[1];
        pixels.data[offset + 2] = ink[2];
        pixels.data[offset + 3] = 255;
      } else {
        pixels.data[offset + 3] = 0;
      }
    }
  }

  ctx.putImageData(pixels, 0, 0);
  invalidateCanvasMask(canvas);
}

interface Props {
  layers: Layer[] | undefined;
  seed: string;
  hexIndex?: string;
  onReady?: (ready: boolean) => void;
}

export default function RiverSprites({ layers, seed, hexIndex, onReady }: Props) {
  const draws = useMemo(() => planRiverSprites(layers, seed), [layers, seed]);
  const mouths = useMemo(() => riverMouths(layers), [layers]);
  const runs = useMemo(() => riverRuns(layers), [layers]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [images, setImages] = useState<Record<string, HTMLImageElement>>({});

  useEffect(() => {
    let live = true;
    Promise.all(
      RIVER_SPRITE_SOURCES.map((src) =>
        loadImage(src)
          .then((img) => [src, img] as const)
          .catch(() => null)
      )
    ).then((pairs) => {
      if (!live) return;
      setImages(Object.fromEntries(pairs.filter((pair): pair is readonly [string, HTMLImageElement] => pair !== null)));
    });
    return () => {
      live = false;
    };
  }, []);

  const sourcesReady = draws.length === 0 || RIVER_SPRITE_SOURCES.every((src) => images[src]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !sourcesReady || draws.length === 0) {
      onReady?.(draws.length === 0 || sourcesReady);
      return;
    }
    paintRivers(canvas, draws, images, mouths, runs);
    onReady?.(true);
  }, [draws, images, mouths, onReady, runs, sourcesReady]);

  if (!draws.length) return null;

  const pieceClass = hexIndex ? ` hex-path-${hexIndex}` : "";

  return (
    <canvas
      ref={canvasRef}
      className={`river-sprite path-straight${pieceClass}`}
      width={EXTENT * 2}
      height={EXTENT * 2}
      style={{
        position: "absolute",
        left: -EXTENT,
        top: -EXTENT,
        width: EXTENT * 2,
        height: EXTENT * 2,
        pointerEvents: "none",
      }}
    />
  );
}
