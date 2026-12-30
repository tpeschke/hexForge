import { useEffect, useMemo, useRef, useState } from "react";
import type { Layer } from "@hexforge/common/interfaces/render/pathTypes";
import { PATH_COLORS } from "@hexforge/common/utilities/path/pathScene";
import { invalidateCanvasMask } from "../GeoUtils/checkingCollision";
import type { Point } from "@hexforge/common/interfaces/render/pathTypes";
import { planRiverSprites, riverMouths, riverRuns, type RiverMouth, type RiverSpriteDraw } from "./planRiverSprites";
import { RIVER_SPRITE_SOURCES } from "./riverSpriteCatalog";

const imageCache = new Map<string, Promise<HTMLImageElement>>();

/** Dark earth brown drawn behind the river in place of a shore outline. */
const RIVER_BLUR = "#3d2a1c";
/** Map pixels. The blur fades out this far past the bank. */
const BLUR_SPREAD = 2;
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

/** Close pinholes in the raster. A loop interior stays open so the trace follows the channel. */
function fillSmallHoles(body: Uint8Array, size: number, maxPixels: number) {
  const seen = new Uint8Array(body.length);
  const stack: number[] = [];
  const pushOutside = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const index = y * size + x;
    if (body[index] || seen[index]) return;
    seen[index] = 1;
    stack.push(index);
  };

  for (let i = 0; i < size; i++) {
    pushOutside(i, 0);
    pushOutside(i, size - 1);
    pushOutside(0, i);
    pushOutside(size - 1, i);
  }
  while (stack.length) {
    const index = stack.pop()!;
    const x = index % size;
    const y = (index - x) / size;
    pushOutside(x + 1, y);
    pushOutside(x - 1, y);
    pushOutside(x, y + 1);
    pushOutside(x, y - 1);
  }

  for (let start = 0; start < body.length; start++) {
    if (body[start] || seen[start]) continue;
    const hole: number[] = [];
    const pending = [start];
    seen[start] = 1;
    while (pending.length) {
      const index = pending.pop()!;
      hole.push(index);
      const x = index % size;
      const y = (index - x) / size;
      const neighbors = [
        [x + 1, y],
        [x - 1, y],
        [x, y + 1],
        [x, y - 1],
      ];
      for (const [xx, yy] of neighbors) {
        if (xx < 0 || yy < 0 || xx >= size || yy >= size) continue;
        const next = yy * size + xx;
        if (body[next] || seen[next]) continue;
        seen[next] = 1;
        pending.push(next);
      }
    }
    if (hole.length <= maxPixels) {
      for (const index of hole) body[index] = 1;
    }
  }
}

function countHoles(body: Uint8Array, size: number): number[] {
  const seen = new Uint8Array(body.length);
  const stack: number[] = [];
  const pushOutside = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const index = y * size + x;
    if (body[index] || seen[index]) return;
    seen[index] = 1;
    stack.push(index);
  };
  for (let i = 0; i < size; i++) {
    pushOutside(i, 0);
    pushOutside(i, size - 1);
    pushOutside(0, i);
    pushOutside(size - 1, i);
  }
  while (stack.length) {
    const index = stack.pop()!;
    const x = index % size;
    const y = (index - x) / size;
    pushOutside(x + 1, y);
    pushOutside(x - 1, y);
    pushOutside(x, y + 1);
    pushOutside(x, y - 1);
  }
  const holes: number[] = [];
  for (let start = 0; start < body.length; start++) {
    if (body[start] || seen[start]) continue;
    let count = 0;
    const pending = [start];
    seen[start] = 1;
    while (pending.length) {
      const index = pending.pop()!;
      count++;
      const x = index % size;
      const y = (index - x) / size;
      for (const [xx, yy] of [
        [x + 1, y],
        [x - 1, y],
        [x, y + 1],
        [x, y - 1],
      ]) {
        if (xx < 0 || yy < 0 || xx >= size || yy >= size) continue;
        const next = yy * size + xx;
        if (body[next] || seen[next]) continue;
        seen[next] = 1;
        pending.push(next);
      }
    }
    holes.push(count);
  }
  return holes;
}

/** Enclosed background. A side loop wraps one of these. */
function holeMask(body: Uint8Array, size: number): Uint8Array {
  const outside = new Uint8Array(body.length);
  const stack: number[] = [];
  const pushOutside = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const index = y * size + x;
    if (body[index] || outside[index]) return;
    outside[index] = 1;
    stack.push(index);
  };
  for (let i = 0; i < size; i++) {
    pushOutside(i, 0);
    pushOutside(i, size - 1);
    pushOutside(0, i);
    pushOutside(size - 1, i);
  }
  while (stack.length) {
    const index = stack.pop()!;
    const x = index % size;
    const y = (index - x) / size;
    pushOutside(x + 1, y);
    pushOutside(x - 1, y);
    pushOutside(x, y + 1);
    pushOutside(x, y - 1);
  }
  const holes = new Uint8Array(body.length);
  for (let i = 0; i < body.length; i++) {
    if (!body[i] && !outside[i]) holes[i] = 1;
  }
  return holes;
}

function touchesHole(holes: Uint8Array, size: number, x: number, y: number, reach = 1): boolean {
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      const xx = x + dx;
      const yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= size || yy >= size) continue;
      if (holes[yy * size + xx]) return true;
    }
  }
  return false;
}

function traceDistance(
  x: number,
  y: number,
  runs: { x: number; y: number }[][],
  widths: number[][]
): number {
  let best = Infinity;
  for (let r = 0; r < runs.length; r++) {
    const found = nearestOnPath(x, y, runs[r], widths[r]);
    if (found.dist < best) best = found.dist;
  }
  return best;
}

/** Close one-pixel leaks, then restore the bank so a loop interior stays a hole. */
function closedCore(core: Uint8Array, size: number): Uint8Array {
  const dilated = new Uint8Array(core);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (core[y * size + x]) continue;
      if (touchesHole(core, size, x, y)) dilated[y * size + x] = 1;
    }
  }
  const closed = new Uint8Array(dilated);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!dilated[y * size + x]) continue;
      let open = false;
      for (let dy = -1; dy <= 1 && !open; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= size || yy >= size || !dilated[yy * size + xx]) {
            open = true;
            break;
          }
        }
      }
      if (open) closed[y * size + x] = 0;
    }
  }
  return closed;
}

/**
 * A side loop sits farther from the trace than the channel bank.
 * Open each kept hole by dropping the bank on the far side of the hole.
 * A pixel that still lies inside another run's channel stays.
 */
function dropLoopBanks(
  cover: Float32Array,
  size: number,
  runs: { x: number; y: number }[][],
  widths: number[][]
) {
  if (!runs.length) return;
  const kept = new Uint8Array(cover.length);
  for (let i = 0; i < cover.length; i++) kept[i] = cover[i] >= 0.55 ? 1 : 0;

  const channelHalf = (x: number, y: number) => {
    let best = Infinity;
    let half = 3;
    for (let r = 0; r < runs.length; r++) {
      const found = nearestOnPath(x, y, runs[r], widths[r] ?? []);
      if (found.dist < best) {
        best = found.dist;
        half = found.half;
      }
    }
    return { dist: best, half };
  };

  for (let round = 0; round < 6; round++) {
    const holes = holeMask(kept, size);
    const closedHoles = holeMask(closedCore(kept, size), size);
    for (let i = 0; i < holes.length; i++) {
      if (closedHoles[i] && !kept[i]) holes[i] = 1;
    }
    const label = new Int32Array(holes.length).fill(-1);
    const centers: { x: number; y: number; anchor: { x: number; y: number }; holeDist: number }[] = [];
    for (let start = 0; start < holes.length; start++) {
      if (!holes[start] || label[start] >= 0) continue;
      const id = centers.length;
      const pending = [start];
      label[start] = id;
      let sx = 0;
      let sy = 0;
      let count = 0;
      while (pending.length) {
        const index = pending.pop()!;
        const x = index % size;
        const y = (index - x) / size;
        sx += x + 0.5;
        sy += y + 0.5;
        count++;
        for (const [xx, yy] of [
          [x + 1, y],
          [x - 1, y],
          [x, y + 1],
          [x, y - 1],
        ]) {
          if (xx < 0 || yy < 0 || xx >= size || yy >= size) continue;
          const next = yy * size + xx;
          if (!holes[next] || label[next] >= 0) continue;
          label[next] = id;
          pending.push(next);
        }
      }
      const center = { x: sx / count, y: sy / count };
      const anchor = nearestTracePoint(center.x, center.y, runs);
      if (!anchor) continue;
      centers.push({
        x: center.x,
        y: center.y,
        anchor,
        holeDist: Math.hypot(center.x - anchor.x, center.y - anchor.y),
      });
    }
    if (!centers.length) break;

    const holeBeside = (x: number, y: number) => {
      let best = -1;
      let bestDist = Infinity;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= size || yy >= size) continue;
          const id = label[yy * size + xx];
          if (id < 0 || id >= centers.length) continue;
          const dist = Math.hypot(x + 0.5 - centers[id].x, y + 0.5 - centers[id].y);
          if (dist < bestDist) {
            bestDist = dist;
            best = id;
          }
        }
      }
      return best;
    };

    const dropped = new Uint8Array(cover.length);
    let changed = false;
    for (let pass = 0; pass < 12; pass++) {
      let passChanged = false;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const index = y * size + x;
          if (!kept[index] || dropped[index]) continue;
          let id = holeBeside(x, y);
          if (id < 0) {
            for (let dy = -1; dy <= 1 && id < 0; dy++) {
              for (let dx = -1; dx <= 1; dx++) {
                const xx = x + dx;
                const yy = y + dy;
                if (xx < 0 || yy < 0 || xx >= size || yy >= size) continue;
                if (!dropped[yy * size + xx]) continue;
                id = holeBeside(xx, yy);
                if (id >= 0) break;
              }
            }
          }
          if (id < 0) continue;
          const hole = centers[id];
          const px = x + 0.5;
          const py = y + 0.5;
          const fromAnchor = Math.hypot(px - hole.anchor.x, py - hole.anchor.y);
          // Far side of the hole, measured from the channel the hole sits beside.
          const beyond = (px - hole.x) * (hole.x - hole.anchor.x) + (py - hole.y) * (hole.y - hole.anchor.y);
          if (fromAnchor <= hole.holeDist + 0.7 || beyond <= 0) continue;
          const channel = channelHalf(px, py);
          // Another run owns this bank. Leave that channel intact.
          if (channel.dist <= Math.min(2.15, channel.half * 0.72)) continue;
          dropped[index] = 1;
          kept[index] = 0;
          cover[index] = 0;
          passChanged = true;
          changed = true;
        }
      }
      if (!passChanged) break;
    }
    if (!changed) break;
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const index = y * size + x;
      if (cover[index] <= 0 || kept[index]) continue;
      let besideKept = false;
      for (let dy = -1; dy <= 1 && !besideKept; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= size || yy >= size) continue;
          if (kept[yy * size + xx]) {
            besideKept = true;
            break;
          }
        }
      }
      if (!besideKept) cover[index] = 0;
    }
  }
}

function canvasPoint(point: Point): Point {
  return { x: point.x + EXTENT, y: point.y + EXTENT };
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
        if (gap > 36) continue;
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
  // Only the mouth approach is replaced. A farther cut would straighten the SVG meander.
  consider(hold + 2, hold + 8);
  if (cut < 0) consider(6, hold + 10);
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

function nearestBodyWithin(body: Uint8Array, size: number, point: Point, reach: number): number {
  let best = -1;
  let bestDist = reach;
  const minX = Math.max(0, Math.floor(point.x - reach));
  const maxX = Math.min(size - 1, Math.ceil(point.x + reach));
  const minY = Math.max(0, Math.floor(point.y - reach));
  const maxY = Math.min(size - 1, Math.ceil(point.y + reach));
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      if (!body[y * size + x]) continue;
      const dist = Math.hypot(x + 0.5 - point.x, y + 0.5 - point.y);
      if (dist < bestDist) {
        bestDist = dist;
        best = y * size + x;
      }
    }
  }
  return best;
}

/**
 * Shortest route through the channel that stays near the middle.
 * A side loop is longer, so the route keeps the main bank and leaves the loop outside.
 */
function medialPath(
  body: Uint8Array,
  field: Float32Array,
  size: number,
  from: number,
  to: number
): number[] | null {
  const cost = new Float32Array(body.length).fill(Infinity);
  const parent = new Int32Array(body.length).fill(-1);
  const heap: number[] = [from];
  const heapCost: number[] = [0];
  cost[from] = 0;
  parent[from] = from;

  const swap = (i: number, j: number) => {
    const hi = heap[i];
    heap[i] = heap[j];
    heap[j] = hi;
    const hc = heapCost[i];
    heapCost[i] = heapCost[j];
    heapCost[j] = hc;
  };
  const push = (index: number, value: number) => {
    heap.push(index);
    heapCost.push(value);
    let i = heap.length - 1;
    while (i > 0) {
      const parentIndex = (i - 1) >> 1;
      if (heapCost[parentIndex] <= heapCost[i]) break;
      swap(parentIndex, i);
      i = parentIndex;
    }
  };
  const pop = () => {
    const index = heap[0];
    const last = heap.length - 1;
    heap[0] = heap[last];
    heapCost[0] = heapCost[last];
    heap.pop();
    heapCost.pop();
    let i = 0;
    while (true) {
      const left = i * 2 + 1;
      const right = left + 1;
      let smallest = i;
      if (left < heap.length && heapCost[left] < heapCost[smallest]) smallest = left;
      if (right < heap.length && heapCost[right] < heapCost[smallest]) smallest = right;
      if (smallest === i) break;
      swap(i, smallest);
      i = smallest;
    }
    return index;
  };

  while (heap.length) {
    const index = pop();
    if (index === to) break;
    const x = index % size;
    const y = (index - x) / size;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const xx = x + dx;
        const yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= size || yy >= size) continue;
        const next = yy * size + xx;
        if (!body[next]) continue;
        const stepLen = dx && dy ? 1.4 : 1;
        // Length decides the route. A light bank penalty keeps the trace near the middle.
        // Dividing by the distance field let a longer side loop beat the short bank.
        const step = stepLen * (1 + 0.28 / (field[next] + 0.45));
        const nextCost = cost[index] + step;
        if (nextCost >= cost[next]) continue;
        cost[next] = nextCost;
        parent[next] = index;
        push(next, nextCost);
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

function floodBody(body: Uint8Array, size: number, start: number): number[] {
  const seen = new Uint8Array(body.length);
  const queue = [start];
  seen[start] = 1;
  for (let q = 0; q < queue.length; q++) {
    const index = queue[q];
    const x = index % size;
    const y = (index - x) / size;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const xx = x + dx;
        const yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= size || yy >= size) continue;
        const next = yy * size + xx;
        if (!body[next] || seen[next]) continue;
        seen[next] = 1;
        queue.push(next);
      }
    }
  }
  return queue;
}

/** Clip can leave a mouth stub a few pixels off the inland channel. Join that short break for tracing. */
function bridgeTraceGap(body: Uint8Array, size: number, from: number, to: number): Uint8Array | null {
  const source = floodBody(body, size, from);
  const seen = new Uint8Array(body.length);
  for (const index of source) seen[index] = 1;
  if (seen[to]) return null;

  const target = floodBody(body, size, to);
  let best = Infinity;
  let ax = 0;
  let ay = 0;
  let bx = 0;
  let by = 0;
  for (const index of source) {
    const x = index % size;
    const y = (index - x) / size;
    for (const other of target) {
      const ox = other % size;
      const oy = (other - ox) / size;
      const dist = Math.hypot(x - ox, y - oy);
      if (dist < best) {
        best = dist;
        ax = x;
        ay = y;
        bx = ox;
        by = oy;
      }
    }
  }
  if (!Number.isFinite(best) || best > 16) return null;

  const next = new Uint8Array(body);
  const steps = Math.max(1, Math.ceil(best));
  for (let step = 0; step <= steps; step++) {
    const t = step / steps;
    const x = Math.round(ax + (bx - ax) * t);
    const y = Math.round(ay + (by - ay) * t);
    if (x < 0 || y < 0 || x >= size || y >= size) continue;
    next[y * size + x] = 1;
  }
  return next;
}

function pathPoints(path: number[], width: number): { x: number; y: number }[] {
  return path.map((index) => {
    const x = index % width;
    return { x: x + 0.5, y: (index - x) / width + 0.5 };
  });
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

function signedTurn(points: { x: number; y: number }[], index: number): number {
  const a = points[index - 1];
  const b = points[index];
  const c = points[index + 1];
  const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
  const dot = (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y);
  return (Math.atan2(cross, dot) * 180) / Math.PI;
}

function bankDistance(
  body: Uint8Array,
  size: number,
  x: number,
  y: number,
  dx: number,
  dy: number
): number {
  let dist = 0;
  for (let step = 1; step <= 16; step++) {
    const px = Math.round(x + dx * step * 0.5);
    const py = Math.round(y + dy * step * 0.5);
    if (px < 0 || py < 0 || px >= size || py >= size || !body[py * size + px]) return dist;
    dist = step * 0.5;
  }
  return dist;
}

/**
 * Half-width across the channel at a traced point.
 * The walk stops at the bank. A side loop that runs farther than the opposite bank is left out.
 */
function channelHalfWidth(
  body: Uint8Array,
  size: number,
  run: { x: number; y: number }[],
  index: number
): number {
  const point = run[index];
  const before = run[Math.max(0, index - 2)];
  const after = run[Math.min(run.length - 1, index + 2)];
  let tx = after.x - before.x;
  let ty = after.y - before.y;
  const length = Math.hypot(tx, ty) || 1;
  tx /= length;
  ty /= length;
  const left = bankDistance(body, size, point.x, point.y, -ty, tx);
  const right = bankDistance(body, size, point.x, point.y, ty, -tx);
  const near = Math.min(left, right);
  const far = Math.max(left, right);
  // An attached loop makes one side much longer. Keep the channel bank, not the loop.
  const half = far > near + 2.4 ? near + 0.9 : far;
  // Uneven SVG banks reach past 3px. A walk that runs down the channel is capped.
  return Math.min(4.6, Math.max(2.15, half + 0.45));
}

function chordHole(
  holes: Uint8Array,
  size: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): { x: number; y: number } | null {
  const span = Math.hypot(bx - ax, by - ay);
  const steps = Math.max(2, Math.ceil(span * 2));
  for (let step = 1; step < steps; step++) {
    const t = step / steps;
    const x = ax + (bx - ax) * t;
    const y = ay + (by - ay) * t;
    const px = Math.floor(x);
    const py = Math.floor(y);
    if (px < 0 || py < 0 || px >= size || py >= size) continue;
    if (!holes[py * size + px]) continue;
    let sx = 0;
    let sy = 0;
    let count = 0;
    const seen = new Uint8Array(holes.length);
    const pending = [py * size + px];
    seen[pending[0]] = 1;
    while (pending.length) {
      const index = pending.pop()!;
      const hx = index % size;
      const hy = (index - hx) / size;
      sx += hx + 0.5;
      sy += hy + 0.5;
      count++;
      for (const [xx, yy] of [
        [hx + 1, hy],
        [hx - 1, hy],
        [hx, hy + 1],
        [hx, hy - 1],
      ]) {
        if (xx < 0 || yy < 0 || xx >= size || yy >= size) continue;
        const next = yy * size + xx;
        if (!holes[next] || seen[next]) continue;
        seen[next] = 1;
        pending.push(next);
      }
    }
    return { x: sx / count, y: sy / count };
  }
  return null;
}

function nearHole(holes: Uint8Array, size: number, x: number, y: number, reach: number): boolean {
  const minX = Math.max(0, Math.floor(x - reach));
  const maxX = Math.min(size - 1, Math.ceil(x + reach));
  const minY = Math.max(0, Math.floor(y - reach));
  const maxY = Math.min(size - 1, Math.ceil(y + reach));
  for (let yy = minY; yy <= maxY; yy++) {
    for (let xx = minX; xx <= maxX; xx++) {
      if (holes[yy * size + xx]) return true;
    }
  }
  return false;
}

/**
 * The medial trace can follow a side loop around a hole.
 * A meander does not close around a hole, so it stays.
 */
function openHoleLoops(
  points: { x: number; y: number }[],
  body: Uint8Array,
  size: number
): { x: number; y: number }[] {
  const holes = holeMask(closedCore(body, size), size);
  let next = points.map((point) => ({ ...point }));
  for (let guard = 0; guard < 8; guard++) {
    let found = false;
    outer: for (let i = 1; i < next.length - 6; i++) {
      let travel = 0;
      for (let j = i + 1; j < next.length - 1; j++) {
        travel += Math.hypot(next[j].x - next[j - 1].x, next[j].y - next[j - 1].y);
        if (j < i + 6) continue;
        const gap = Math.hypot(next[j].x - next[i].x, next[j].y - next[i].y);
        if (gap > 34 || travel < gap + 5) continue;
        const hole = chordHole(holes, size, next[i].x, next[i].y, next[j].x, next[j].y);
        if (!hole) continue;
        // A side loop goes around its hole. A meander can pass a hole without circling it.
        let wraps = false;
        let turned = 0;
        let previous = Math.atan2(next[i].y - hole.y, next[i].x - hole.x);
        for (let k = i + 1; k <= j; k++) {
          if (nearHole(holes, size, next[k].x, next[k].y, 4)) wraps = true;
          const angle = Math.atan2(next[k].y - hole.y, next[k].x - hole.x);
          let delta = angle - previous;
          if (delta > Math.PI) delta -= Math.PI * 2;
          if (delta < -Math.PI) delta += Math.PI * 2;
          turned += delta;
          previous = angle;
        }
        // A meander can swing past a junction hole. A side loop goes most of the way around its hole.
        if (!wraps || Math.abs(turned) < Math.PI * 1.45) continue;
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

/** Move each traced point to the middle of the channel so both SVG banks stay inside the corridor. */
function centerTrace(
  points: { x: number; y: number }[],
  body: Uint8Array,
  size: number
): { x: number; y: number }[] {
  return points.map((point, index) => {
    if (index < 1 || index >= points.length - 1) return { ...point };
    const before = points[Math.max(0, index - 2)];
    const after = points[Math.min(points.length - 1, index + 2)];
    let tx = after.x - before.x;
    let ty = after.y - before.y;
    const length = Math.hypot(tx, ty) || 1;
    tx /= length;
    ty /= length;
    const left = bankDistance(body, size, point.x, point.y, -ty, tx);
    const right = bankDistance(body, size, point.x, point.y, ty, -tx);
    // A side loop makes one walk much longer. Center on the main channel, not the loop.
    const leftUse = left > right + 2.4 ? right : left;
    const rightUse = right > left + 2.4 ? left : right;
    const shift = (rightUse - leftUse) / 2;
    return { x: point.x - ty * shift, y: point.y + tx * shift };
  });
}

function openTracedRun(
  raw: { x: number; y: number }[],
  run: { from: Point; to: Point },
  mouths: RiverMouth[]
): { x: number; y: number }[] {
  // Bridge only a clear hook. The midline already stays on the main bank, so a meander remains.
  const cleared = openMapHooks(raw);
  const aimedOnce = aimRunEnds(cleared, run.from, run.to, mouths);
  let aimed = openSteps(dropReversals(openMapHooks(aimedOnce)));
  for (let pass = 0; pass < 4; pass++) {
    const prev = aimed.map((point) => ({ ...point }));
    for (let i = 2; i < aimed.length - 2; i++) {
      const nearStart = Math.hypot(aimed[i].x - aimed[0].x, aimed[i].y - aimed[0].y) < 16;
      const nearEnd = Math.hypot(aimed[i].x - aimed[aimed.length - 1].x, aimed[i].y - aimed[aimed.length - 1].y) < 16;
      if (nearStart || nearEnd) continue;
      aimed[i].x = (prev[i - 1].x + prev[i].x * 2 + prev[i + 1].x) / 4;
      aimed[i].y = (prev[i - 1].y + prev[i].y * 2 + prev[i + 1].y) / 4;
    }
  }
  return openSteps(dropReversals(aimed));
}

/**
 * Trace one midline per run on the placed sprites.
 * The keep-corridor follows that trace. Opening is a separate copy, used only where the line leaves the drawing.
 */
function tracePlacedRuns(
  body: Uint8Array,
  size: number,
  runs: { from: Point; to: Point }[],
  mouths: RiverMouth[]
): {
  traced: { x: number; y: number }[][];
  tracedWidths: number[][];
  opened: { x: number; y: number }[][];
  openedWidths: number[][];
} {
  const empty = { traced: [], tracedWidths: [], opened: [], openedWidths: [] };
  if (!runs.length) return empty;
  const field = distanceField(body, size, size);
  const traced: { x: number; y: number }[][] = [];
  const opened: { x: number; y: number }[][] = [];

  for (const run of runs) {
    const from = nearestBodyWithin(body, size, canvasPoint(run.from), 14);
    const to = nearestBodyWithin(body, size, canvasPoint(run.to), 14);
    if (from < 0 || to < 0 || from === to) continue;
    let path = medialPath(body, field, size, from, to);
    if (!path) {
      const bridged = bridgeTraceGap(body, size, from, to);
      if (bridged) path = medialPath(bridged, distanceField(bridged, size, size), size, from, to);
    }
    if (!path || path.length < 3) continue;
    // medialPath walks from the hub back to the outer end.
    const medial = pathPoints(path, size).reverse();
    const openedLoops = openHoleLoops(medial, body, size);
    const raw = centerTrace(openedLoops, body, size);
    traced.push(raw);
    opened.push(openTracedRun(raw, run, mouths));
  }
  if (!traced.length) return empty;

  const tracedWidths = traced.map((run) => run.map((_, index) => channelHalfWidth(body, size, run, index)));
  const openedWidths = opened.map((run) =>
    run.map((point) => {
      let best = Infinity;
      let half = 3;
      for (let r = 0; r < traced.length; r++) {
        const found = nearestOnPath(point.x, point.y, traced[r], tracedWidths[r]);
        if (found.dist < best) {
          best = found.dist;
          half = found.half;
        }
      }
      return half;
    })
  );
  return { traced, tracedWidths, opened, openedWidths };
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

function nearKeptCover(kept: Float32Array, size: number, x: number, y: number, reach: number): boolean {
  const radius = Math.ceil(reach);
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy > reach * reach) continue;
      const xx = x + dx;
      const yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= size || yy >= size) continue;
      if (kept[yy * size + xx] >= 0.55) return true;
    }
  }
  return false;
}

function nearCore(core: Uint8Array, size: number, x: number, y: number): boolean {
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx;
      const yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= size || yy >= size) continue;
      if (core[yy * size + xx]) return true;
    }
  }
  return false;
}

function inCorridor(
  x: number,
  y: number,
  runs: { x: number; y: number }[][],
  widths: number[][],
  margin: number
): boolean {
  let best = Infinity;
  let half = 3;
  for (let r = 0; r < runs.length; r++) {
    const found = nearestOnPath(x, y, runs[r], widths[r]);
    if (found.dist < best) {
      best = found.dist;
      half = found.half;
    }
  }
  return best <= half + margin;
}

function nearestTracePoint(
  x: number,
  y: number,
  runs: { x: number; y: number }[][]
): { x: number; y: number } | null {
  let best = Infinity;
  let point: { x: number; y: number } | null = null;
  for (const run of runs) {
    for (let i = 1; i < run.length; i++) {
      const ax = run[i - 1].x;
      const ay = run[i - 1].y;
      const bx = run[i].x;
      const by = run[i].y;
      const vx = bx - ax;
      const vy = by - ay;
      const length2 = vx * vx + vy * vy || 1;
      let t = ((x - ax) * vx + (y - ay) * vy) / length2;
      t = Math.max(0, Math.min(1, t));
      const px = ax + vx * t;
      const py = ay + vy * t;
      const dist = Math.hypot(x - px, y - py);
      if (dist < best) {
        best = dist;
        point = { x: px, y: py };
      }
    }
  }
  return point;
}

/** A side loop sits across a hole from the trace. The bank itself stays connected. */
function separatedByGap(
  body: Uint8Array,
  size: number,
  x: number,
  y: number,
  target: { x: number; y: number }
): boolean {
  const span = Math.hypot(target.x - x, target.y - y);
  const steps = Math.max(1, Math.ceil(span * 2));
  let gap = 0;
  let longest = 0;
  for (let step = 1; step < steps; step++) {
    const t = step / steps;
    const px = Math.round(x + (target.x - x) * t);
    const py = Math.round(y + (target.y - y) * t);
    if (px < 0 || py < 0 || px >= size || py >= size || !body[py * size + px]) {
      gap += span / steps;
      if (gap > longest) longest = gap;
    } else {
      gap = 0;
    }
  }
  return longest > 0.7;
}

/**
 * Short stretch where an opened hook or mouth approach left the kept drawing.
 * Points that still sit on the kept SVG are left alone.
 */
function gapCover(
  x: number,
  y: number,
  runs: { x: number; y: number }[][],
  widths: number[][],
  kept: Float32Array,
  size: number
): number {
  let cover = 0;
  for (let r = 0; r < runs.length; r++) {
    const run = runs[r];
    for (let i = 0; i < run.length; i++) {
      const point = run[i];
      const sx = Math.max(0, Math.min(size - 1, Math.round(point.x)));
      const sy = Math.max(0, Math.min(size - 1, Math.round(point.y)));
      if (kept[sy * size + sx] >= 0.55) continue;
      // A long departure is a straightened chord. Fill only a short gap beside the kept drawing.
      if (!nearKeptCover(kept, size, sx, sy, 3.2)) continue;
      const dist = Math.hypot(x - point.x, y - point.y);
      const edge = widths[r][i] + 0.55 - dist;
      if (edge > cover) cover = edge;
    }
  }
  return Math.max(0, Math.min(1, cover));
}

/** The opened centerline can stop short of a mouth. Keep the sprite pixels that still reach it. */
function keepMouthStubs(
  cover: Float32Array,
  core: Uint8Array,
  source: Uint8ClampedArray,
  size: number,
  mouths: RiverMouth[]
) {
  for (const mouth of mouths) {
    const rad = (mouth.heading * Math.PI) / 180;
    const dir = { x: Math.sin(rad), y: -Math.cos(rad) };
    const mx = mouth.x + EXTENT;
    const my = mouth.y + EXTENT;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x + 0.5 - mx;
        const dy = y + 0.5 - my;
        const along = dx * dir.x + dy * dir.y;
        const side = Math.abs(-dx * dir.y + dy * dir.x);
        if (along < -10 || along > 0.8 || side > 4.6) continue;
        const index = y * size + x;
        if (cover[index] > 0) continue;
        if (core[index]) cover[index] = 1;
        else if (source[index * 4 + 3] > 18 && nearCore(core, size, x, y)) cover[index] = source[index * 4 + 3] / 255;
      }
    }
  }
}

function clipCoverPastMouths(cover: Float32Array, size: number, mouths: RiverMouth[]) {
  for (const mouth of mouths) {
    const rad = (mouth.heading * Math.PI) / 180;
    const outward = { x: Math.sin(rad), y: -Math.cos(rad) };
    const mx = mouth.x + EXTENT;
    const my = mouth.y + EXTENT;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const index = y * size + x;
        if (cover[index] <= 0) continue;
        const dx = x + 0.5 - mx;
        const dy = y + 0.5 - my;
        const along = dx * outward.x + dy * outward.y;
        const side = Math.abs(-dx * outward.y + dy * outward.x);
        if (along > 0.8 && side < 8) cover[index] = 0;
      }
    }
  }
}

function reachMouthCover(cover: Float32Array, size: number, mouths: RiverMouth[]) {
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
        if (cover[y * size + x] < 0.55) continue;
        const dist = Math.hypot(x + 0.5 - mx, y + 0.5 - my);
        if (dist < nearest) {
          nearest = dist;
          nx = x + 0.5;
          ny = y + 0.5;
        }
      }
    }
    if (!Number.isFinite(nearest) || nearest <= 1.4 || nearest > 10) continue;
    const half = 3;
    const endX = mx + dir.x * 1.6;
    const endY = my + dir.y * 1.6;
    const steps = Math.max(2, Math.ceil(Math.hypot(endX - nx, endY - ny) * 2));
    for (let step = 0; step <= steps; step++) {
      const t = step / steps;
      const cx = nx + (endX - nx) * t;
      const cy = ny + (endY - ny) * t;
      const reach = Math.ceil(half + 1);
      for (let dy = -reach; dy <= reach; dy++) {
        for (let dx = -reach; dx <= reach; dx++) {
          const x = Math.round(cx + dx);
          const y = Math.round(cy + dy);
          if (x < 0 || y < 0 || x >= size || y >= size) continue;
          const edge = half + 0.55 - Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
          if (edge <= 0) continue;
          const index = y * size + x;
          cover[index] = Math.max(cover[index], Math.min(1, edge));
        }
      }
    }
  }
}

function mouthBlocksBlur(x: number, y: number, mouths: RiverMouth[]): boolean {
  for (const mouth of mouths) {
    const rad = (mouth.heading * Math.PI) / 180;
    const dir = { x: Math.sin(rad), y: -Math.cos(rad) };
    const dx = x + 0.5 - (mouth.x + EXTENT);
    const dy = y + 0.5 - (mouth.y + EXTENT);
    const along = dx * dir.x + dy * dir.y;
    const side = Math.abs(-dx * dir.y + dy * dir.x);
    // Stop the blur at the mouth so a neighbour's blur cannot stack into a dark bar.
    if (along > -0.6 && side < 8) return true;
  }
  return false;
}

function nearestBank(cover: Float32Array, size: number, x: number, y: number): number {
  let nearest = BLUR_SPREAD + 1;
  const reach = Math.ceil(BLUR_SPREAD);
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      const xx = x + dx;
      const yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= size || yy >= size) continue;
      if (cover[yy * size + xx] < 0.45) continue;
      const dist = Math.hypot(dx, dy);
      if (dist < nearest) nearest = dist;
    }
  }
  return nearest;
}

/** Paint the joined SVG banks, then a tight brown blur behind them. */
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
  ctx.imageSmoothingEnabled = true;
  for (const draw of draws) {
    const image = images[draw.src];
    if (!image) continue;
    const [a, b, c, d, e, f] = parseMatrix(draw.matrix);
    ctx.save();
    clipRiver(ctx, draw);
    ctx.setTransform(a, b, c, d, e + EXTENT, f + EXTENT);
    ctx.drawImage(image, 0, 0, draw.width, draw.height);
    ctx.restore();
  }

  const pixels = ctx.getImageData(0, 0, size, size);
  const source = new Uint8ClampedArray(pixels.data);
  const core = new Uint8Array(size * size);
  for (let i = 0; i < core.length; i++) {
    core[i] = source[i * 4 + 3] >= BODY_ALPHA ? 1 : 0;
  }
  fillSmallHoles(core, size, 2);
  const placed = tracePlacedRuns(core, size, runs, mouths);

  const cover = new Float32Array(size * size);
  const keptCore = new Uint8Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const index = y * size + x;
      if (placed.traced.length && !inCorridor(x + 0.5, y + 0.5, placed.traced, placed.tracedWidths, 0.4)) continue;
      if (core[index]) {
        const nearest = placed.traced.length ? nearestTracePoint(x + 0.5, y + 0.5, placed.traced) : null;
        const split = Boolean(nearest && separatedByGap(core, size, x + 0.5, y + 0.5, nearest));
        if (split) continue;
        cover[index] = 1;
        keptCore[index] = 1;
        continue;
      }
      // Keep the sprite's soft fringe. The 40% shadow sits farther out and stays off.
      const alpha = source[index * 4 + 3];
      if (alpha > 18 && nearCore(keptCore, size, x, y)) cover[index] = alpha / 255;
    }
  }
  if (placed.traced.length) {
    dropLoopBanks(cover, size, placed.traced, placed.tracedWidths);
    for (let i = 0; i < keptCore.length; i++) keptCore[i] = cover[i] >= 0.55 ? 1 : 0;
  }

  if (placed.opened.length) {
    const kept = new Float32Array(cover);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const index = y * size + x;
        if (cover[index] >= 1) continue;
        // A side-loop pixel the corridor dropped stays dropped. Fill only empty gaps beside the kept drawing.
        if (core[index]) continue;
        if (!nearKeptCover(kept, size, x, y, 2.6)) continue;
        const gap = gapCover(x + 0.5, y + 0.5, placed.opened, placed.openedWidths, kept, size);
        if (gap > cover[index]) cover[index] = gap;
      }
    }
  }

  keepMouthStubs(cover, keptCore, source, size, mouths);
  reachMouthCover(cover, size, mouths);
  clipCoverPastMouths(cover, size, mouths);
  if (placed.traced.length) dropLoopBanks(cover, size, placed.traced, placed.tracedWidths);

  const fill = parseColor(PATH_COLORS.rivers);
  const blur = parseColor(RIVER_BLUR);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const index = y * size + x;
      const offset = index * 4;
      if (cover[index] > 0) {
        pixels.data[offset] = fill[0];
        pixels.data[offset + 1] = fill[1];
        pixels.data[offset + 2] = fill[2];
        pixels.data[offset + 3] = Math.round(cover[index] * 255);
        continue;
      }

      const nearest = mouthBlocksBlur(x, y, mouths) ? BLUR_SPREAD + 1 : nearestBank(cover, size, x, y);
      if (nearest <= BLUR_SPREAD) {
        // Stay under the collision threshold so the soft edge does not widen the hit area.
        const alpha = Math.round(30 * (1 - nearest / (BLUR_SPREAD + 0.35)));
        pixels.data[offset] = blur[0];
        pixels.data[offset + 1] = blur[1];
        pixels.data[offset + 2] = blur[2];
        pixels.data[offset + 3] = Math.max(0, Math.min(30, alpha));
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
