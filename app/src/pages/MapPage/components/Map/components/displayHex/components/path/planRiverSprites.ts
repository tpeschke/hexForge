import type { Layer, Piece, Point } from "@hexforge/common/interfaces/render/pathTypes";
import { STRAIGHT_LENGTH } from "@hexforge/common/interfaces/render/pathTypes";
import {
  HINGE_SPRITES,
  RIVER_SCALE,
  STRAIGHT_SPRITES,
  channelEnds,
  straightLength,
  type ChannelPoint,
  type HingeSprite,
  type StraightSprite,
} from "./riverSpriteCatalog";

const BORDER_OVERLAP = 5.5;
const JOINT_OVERLAP = 3.6;
const HINGE_TOLERANCE = 38;
const ARM_FIT = 0.82;
const CORRIDOR_PAD = 1.15;
const MOUTH_PIN = 7;
const MOUTH_EASE = 6;
const JOINT_PIN = 4;
const JOINT_EASE = 3;
const HUB_SHIFT = 3.4;

export interface RiverSpriteDraw {
  key: string;
  src: string;
  width: number;
  height: number;
  matrix: string;
  /** Corridor in path coordinates. Side pixels outside it stay hidden. */
  clip?: { points: Point[]; center: Point[]; halfWidth: number };
  role: "straight" | "hinge";
}

interface RouteArm {
  index: number;
  points: Point[];
  /** Direction the river leaves the hub, degrees clockwise from up. */
  outward: number;
}

interface PlacedHinge {
  hinge: HingeSprite;
  mirror: boolean;
  rotation: number;
  order: 0 | 1;
  ports: [Point, Point];
  error: number;
}

function directionFromAngle(angle: number): Point {
  const rad = (angle * Math.PI) / 180;
  return { x: Math.sin(rad), y: -Math.cos(rad) };
}

function headingOf(dx: number, dy: number): number {
  let angle = (Math.atan2(dx, -dy) * 180) / Math.PI;
  if (angle < 0) angle += 360;
  return angle;
}

function angleDelta(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

function dist(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function routePolyline(route: Piece[], extendStart: number): Point[] {
  const points: Point[] = [];

  for (const piece of route) {
    if (piece.kind !== "straight") continue;
    const dir = directionFromAngle(piece.angle);
    if (points.length === 0) {
      points.push({
        x: piece.x - dir.x * extendStart,
        y: piece.y - dir.y * extendStart,
      });
    }
    const length = STRAIGHT_LENGTH[piece.size];
    points.push({
      x: piece.x + dir.x * length,
      y: piece.y + dir.y * length,
    });
  }

  return collapseCollinear(points);
}

function collapseCollinear(points: Point[]): Point[] {
  if (points.length < 3) return points;
  const out: Point[] = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const prev = out[out.length - 1];
    const cur = points[i];
    const next = points[i + 1];
    const inHeading = headingOf(cur.x - prev.x, cur.y - prev.y);
    const outHeading = headingOf(next.x - cur.x, next.y - cur.y);
    if (angleDelta(inHeading, outHeading) > 8) out.push(cur);
  }
  out.push(points[points.length - 1]);
  return out;
}

function polylineLength(points: Point[]): number {
  let length = 0;
  for (let i = 1; i < points.length; i++) length += dist(points[i - 1], points[i]);
  return length;
}

function matrixOf(map: (x: number, y: number) => Point): string {
  const origin = map(0, 0);
  const axisX = map(1, 0);
  const axisY = map(0, 1);
  const a = axisX.x - origin.x;
  const b = axisX.y - origin.y;
  const c = axisY.x - origin.x;
  const d = axisY.y - origin.y;
  return `matrix(${a}, ${b}, ${c}, ${d}, ${origin.x}, ${origin.y})`;
}

const SIMPLIFY_EPS = 9;

function pointLineDistance(point: Point, start: Point, end: Point): number {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = Math.hypot(dx, dy) || 1;
  return Math.abs((point.x - start.x) * dy - (point.y - start.y) * dx) / length;
}

/** Drop lattice jogs so a sprite can follow the river's overall run. */
function simplifyPolyline(points: Point[], epsilon = SIMPLIFY_EPS): Point[] {
  if (points.length < 3) return points;
  let farthest = 0;
  let index = 0;
  const last = points.length - 1;
  for (let i = 1; i < last; i++) {
    const distance = pointLineDistance(points[i], points[0], points[last]);
    if (distance > farthest) {
      farthest = distance;
      index = i;
    }
  }
  if (farthest <= epsilon) return [points[0], points[last]];
  const left = simplifyPolyline(points.slice(0, index + 1), epsilon);
  const right = simplifyPolyline(points.slice(index), epsilon);
  return [...left.slice(0, -1), ...right];
}

function mirroredHeading(heading: number, mirror: boolean): number {
  return mirror ? (360 - heading) % 360 : heading;
}

function rotateHeading(heading: number, rotation: number, mirror: boolean): number {
  return (mirroredHeading(heading, mirror) + rotation + 360) % 360;
}

function transformPoint(
  point: Point,
  anchor: Point,
  target: Point,
  rotation: number,
  mirror: boolean,
  width: number,
  scale = RIVER_SCALE
): Point {
  const sx = mirror ? width - point.x : point.x;
  const ax = mirror ? width - anchor.x : anchor.x;
  const lx = (sx - ax) * scale;
  const ly = (point.y - anchor.y) * scale;
  const rad = (rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  // Clockwise rotation in screen space, matching path angles.
  return {
    x: target.x + lx * cos - ly * sin,
    y: target.y + lx * sin + ly * cos,
  };
}

function uniformMatrix(
  anchor: Point,
  target: Point,
  rotation: number,
  mirror: boolean,
  width: number,
  scale = RIVER_SCALE
): string {
  return matrixOf((x, y) => transformPoint({ x, y }, anchor, target, rotation, mirror, width, scale));
}

function orientedCenter(center: readonly ChannelPoint[], reverse: boolean): Point[] {
  const line = center.map(([x, y]) => ({ x, y }));
  return reverse ? line.reverse() : line;
}

function project(point: Point, origin: Point, dir: Point): number {
  return (point.x - origin.x) * dir.x + (point.y - origin.y) * dir.y;
}

function channelAt(line: Point[], origin: Point, dir: Point, along: number): Point {
  let prev = line[0];
  let prevAlong = project(prev, origin, dir);
  if (along <= prevAlong) return prev;
  for (let i = 1; i < line.length; i++) {
    const point = line[i];
    const nextAlong = project(point, origin, dir);
    if ((prevAlong - along) * (nextAlong - along) <= 0 && nextAlong !== prevAlong) {
      const t = (along - prevAlong) / (nextAlong - prevAlong);
      return {
        x: prev.x + (point.x - prev.x) * t,
        y: prev.y + (point.y - prev.y) * t,
      };
    }
    prev = point;
    prevAlong = nextAlong;
  }
  return line[line.length - 1];
}

/** How far the drawn channel sits from the port chord after this much path. */
function joinOffset(sprite: StraightSprite, flip: boolean, usedPath: number, scale: number): number {
  const start = flip ? sprite.end : sprite.start;
  const end = flip ? sprite.start : sprite.end;
  const chord = straightLength(sprite) || 1;
  const native = Math.min(chord, Math.max(0, usedPath / scale));
  const dir = { x: (end.x - start.x) / chord, y: (end.y - start.y) / chord };
  const channel = channelAt(orientedCenter(sprite.center, flip), start, dir, native);
  const chordPoint = { x: start.x + dir.x * native, y: start.y + dir.y * native };
  return dist(channel, chordPoint) * scale;
}

/** Widest the channel wanders off the port chord over this much path. */
function channelDrift(sprite: StraightSprite, flip: boolean, usedPath: number, scale: number): number {
  const start = flip ? sprite.end : sprite.start;
  const end = flip ? sprite.start : sprite.end;
  const chord = straightLength(sprite) || 1;
  const dir = { x: (end.x - start.x) / chord, y: (end.y - start.y) / chord };
  const line = orientedCenter(sprite.center, flip);
  const limit = Math.min(chord, Math.max(0, usedPath / scale));
  let worst = 0;
  for (let native = 0; native <= limit; native += 4) {
    const channel = channelAt(line, start, dir, native);
    const chordPoint = { x: start.x + dir.x * native, y: start.y + dir.y * native };
    worst = Math.max(worst, dist(channel, chordPoint) * scale);
  }
  return worst;
}

function pickStraight(
  seed: string,
  remaining: number,
  scale: number,
  overlap: number
): { sprite: StraightSprite; flip: boolean } {
  const candidates = STRAIGHT_SPRITES.flatMap((sprite) => {
    const native = straightLength(sprite) * scale;
    const take = Math.min(remaining, native);
    const joinAt = Math.min(native, take + overlap);
    const mouthAt = Math.min(joinAt, 8);
    return [false, true].map((flip) => {
      const drift = channelDrift(sprite, flip, joinAt, scale);
      return {
        sprite,
        flip,
        drift,
        score:
          joinOffset(sprite, flip, mouthAt, scale) * 5 +
          joinOffset(sprite, flip, joinAt, scale) * 4 +
          drift * 3.2 +
          Math.abs(native - remaining) * 0.08,
      };
    });
  });
  const calmDrift = Math.min(...candidates.map((item) => item.drift));
  const calm = candidates.filter((item) => item.drift <= calmDrift + 3.5);
  calm.sort((a, b) => a.score - b.score);
  const close = calm.filter((item) => item.score <= calm[0].score + 1.2);
  return close[hashSeed(seed) % close.length];
}

function corridorHalf(half: number, scale: number): number {
  return half * scale + CORRIDOR_PAD;
}

function ribbon(center: Point[], halfWidth: number): Point[] {
  if (center.length < 2) return [];
  const left: Point[] = [];
  const right: Point[] = [];
  for (let i = 0; i < center.length; i++) {
    const prev = center[Math.max(0, i - 1)];
    const next = center[Math.min(center.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const length = Math.hypot(dx, dy) || 1;
    const px = (-dy / length) * halfWidth;
    const py = (dx / length) * halfWidth;
    left.push({ x: center[i].x + px, y: center[i].y + py });
    right.push({ x: center[i].x - px, y: center[i].y - py });
  }
  return [...left, ...right.reverse()];
}

/** Hold the corridor on the route for a short stretch, then ease back to the meander. */
function pinStretch(
  center: Point[],
  anchor: Point,
  heading: number,
  fromStart: boolean,
  pin = MOUTH_PIN,
  ease = MOUTH_EASE
): Point[] {
  const dir = directionFromAngle(heading);
  return center.map((point) => {
    const along = fromStart
      ? project(point, anchor, dir)
      : project(point, anchor, { x: -dir.x, y: -dir.y });
    if (along >= pin + ease) return point;
    const hold = fromStart ? along : -along;
    const chord = {
      x: anchor.x + dir.x * hold,
      y: anchor.y + dir.y * hold,
    };
    const t = along <= pin ? 1 : 1 - (along - pin) / ease;
    return {
      x: point.x + (chord.x - point.x) * t,
      y: point.y + (chord.y - point.y) * t,
    };
  });
}

function straightPlacement(
  sprite: StraightSprite,
  from: Point,
  heading: number,
  flip: boolean,
  scale: number
): { matrix: string; anchor: Point; rotation: number } {
  const start = flip ? sprite.end : sprite.start;
  const end = flip ? sprite.start : sprite.end;
  const spriteHeading = headingOf(end.x - start.x, end.y - start.y);
  const rotation = (heading - spriteHeading + 360) % 360;
  const anchor = channelEnds(sprite.center, flip)[0];
  return {
    matrix: uniformMatrix(anchor, from, rotation, false, sprite.width, scale),
    anchor,
    rotation,
  };
}

/** Drop a stretch that comes back onto an earlier part of the same channel. */
function dropReturns(center: Point[], reach: number): Point[] {
  const kept: Point[] = [];
  for (const point of center) {
    let revisit = -1;
    for (let i = 0; i < kept.length - 2; i++) {
      if (dist(kept[i], point) <= reach) revisit = i;
    }
    if (revisit >= 0) kept.length = revisit + 1;
    kept.push({ ...point });
  }
  return kept;
}

/** Ease the tail onto the joint so the corridor arrives without a sideways jump. */
function landOnJoint(center: Point[], joint: Point): Point[] {
  if (center.length < 2) return [center[0] ?? joint, joint];
  const landed = center.map((point) => ({ ...point }));
  if (dist(landed[landed.length - 1], joint) <= 1.2) {
    landed[landed.length - 1] = { ...joint };
    return landed;
  }
  const span = Math.min(landed.length - 1, 4);
  for (let i = 1; i <= span; i++) {
    const index = landed.length - span - 1 + i;
    const t = i / span;
    landed[index] = {
      x: landed[index].x + (joint.x - landed[index].x) * t,
      y: landed[index].y + (joint.y - landed[index].y) * t,
    };
  }
  landed[landed.length - 1] = { ...joint };
  return landed;
}

function straightCorridor(
  sprite: StraightSprite,
  from: Point,
  to: Point,
  heading: number,
  flip: boolean,
  usedPath: number,
  scale: number,
  pinStart: boolean,
  pinEnd: boolean
): RiverSpriteDraw["clip"] {
  const placed = straightPlacement(sprite, from, heading, flip, scale);
  const line = orientedCenter(sprite.center, flip).map((point) =>
    transformPoint(point, placed.anchor, from, placed.rotation, false, sprite.width, scale)
  );
  const joint = { ...to };
  // Follow the channel until it first reaches the far joint. A later return
  // toward that joint is a side loop, so the corridor stops at the first arrival.
  let endIndex = Math.min(1, line.length - 1);
  let traveled = 0;
  let bestIndex = endIndex;
  let bestDist = Infinity;
  const arrive = Math.max(3.2, corridorHalf(sprite.half, scale));
  for (let i = 1; i < line.length; i++) {
    traveled += dist(line[i - 1], line[i]);
    const gap = dist(line[i], joint);
    if (traveled >= usedPath * 0.5 && gap < bestDist) {
      bestDist = gap;
      bestIndex = i;
    }
    if (traveled >= usedPath * 0.62 && gap <= arrive) {
      endIndex = i;
      bestIndex = i;
      break;
    }
    // Past the joint, a sample that moves away is the start of a side hook.
    if (traveled >= usedPath * 0.72 && gap > bestDist + 1.2) {
      endIndex = bestIndex;
      break;
    }
    if (traveled > usedPath * 1.28) {
      endIndex = bestIndex;
      break;
    }
    endIndex = bestIndex;
  }
  const kept = line.slice(0, endIndex + 1);
  const raw = kept.length >= 2 ? kept.map((point) => ({ ...point })) : [from, joint];
  raw[0] = from;
  const halfWidth = corridorHalf(sprite.half, scale);
  const center = landOnJoint(dropReturns(raw, halfWidth * 0.9), joint);
  let pinned = center;
  if (pinStart) pinned = pinStretch(pinned, from, heading, true);
  else pinned = pinStretch(pinned, from, heading, true, JOINT_PIN, JOINT_EASE);
  if (pinEnd) {
    const endHeading = (heading + 180) % 360;
    pinned = pinStretch(pinned, pinned[pinned.length - 1], endHeading, true);
  } else {
    const endHeading = (heading + 180) % 360;
    pinned = pinStretch(pinned, pinned[pinned.length - 1], endHeading, true, JOINT_PIN, JOINT_EASE);
  }
  // Round caps already cover a joint. Extra end length past a bend becomes a stub.
  const padded = pinStart || pinEnd ? extendMouths(pinned, pinStart, pinEnd, 2.2) : pinned;
  return { points: ribbon(padded, halfWidth), center: pinned, halfWidth };
}

/** Lengthen only a mouth, so the opening still crosses the shared edge. */
function extendMouths(center: Point[], pinStart: boolean, pinEnd: boolean, pad: number): Point[] {
  if (center.length < 2) return center;
  const out = center.map((point) => ({ ...point }));
  if (pinStart) {
    const first = out[0];
    const second = out[1];
    const length = dist(first, second) || 1;
    out[0] = {
      x: first.x - ((second.x - first.x) / length) * pad,
      y: first.y - ((second.y - first.y) / length) * pad,
    };
  }
  if (pinEnd) {
    const last = out[out.length - 1];
    const before = out[out.length - 2];
    const length = dist(before, last) || 1;
    out[out.length - 1] = {
      x: last.x + ((last.x - before.x) / length) * pad,
      y: last.y + ((last.y - before.y) / length) * pad,
    };
  }
  return out;
}

function coverStraight(
  from: Point,
  to: Point,
  seed: string,
  draws: RiverSpriteDraw[],
  keyPrefix: string,
  scale: number,
  mouthStart: boolean,
  mouthEnd: boolean
) {
  const length = dist(from, to);
  if (length < 0.8) return;

  const dir = { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
  let cursor = 0;
  let piece = 0;
  const heading = headingOf(to.x - from.x, to.y - from.y);

  while (cursor < length - 0.4) {
    const remaining = length - cursor;
    const overlap = piece === 0 ? 0 : JOINT_OVERLAP;
    const picked = pickStraight(`${seed}:${piece}`, remaining, scale, overlap);
    const sprite = picked.sprite;
    const native = straightLength(sprite) * scale;
    // Keep the sprite's own proportions. A leftover shorter than the sprite is
    // clipped so the meander is not crushed onto a short lattice step.
    const take = Math.min(remaining, native);
    const startDist = Math.max(0, cursor - overlap);
    const start = { x: from.x + dir.x * startDist, y: from.y + dir.y * startDist };
    const flip = picked.flip;
    const usedPath = take + overlap + (cursor + take < length - 0.4 ? JOINT_OVERLAP : 0);
    const end = { x: start.x + dir.x * usedPath, y: start.y + dir.y * usedPath };
    const placed = straightPlacement(sprite, start, heading, flip, scale);
    const lastPiece = cursor + take >= length - 0.4;

    draws.push({
      key: `${keyPrefix}-s${piece}`,
      src: sprite.src,
      width: sprite.width,
      height: sprite.height,
      matrix: placed.matrix,
      clip: straightCorridor(
        sprite,
        start,
        end,
        heading,
        flip,
        usedPath,
        scale,
        mouthStart && piece === 0,
        mouthEnd && lastPiece
      ),
      role: "straight",
    });

    cursor += take;
    piece += 1;
    if (piece > 16) break;
  }
}

function placeHinge(
  bend: Point,
  inboundOut: number,
  outboundOut: number,
  seed: string,
  scale: number
): PlacedHinge | null {
  const turn = angleDelta(inboundOut, outboundOut);
  if (turn < 16) return null;

  const candidates: PlacedHinge[] = [];

  for (const hinge of HINGE_SPRITES) {
    // A hairpin hinge stays out unless this bend is sharp enough for its turn.
    if (hinge.turn > 120 && turn > 40) continue;
    for (const mirror of [false, true]) {
      for (const order of [0, 1] as const) {
        const first = hinge.ports[order];
        const second = hinge.ports[order === 0 ? 1 : 0];
        const rotation = (inboundOut - mirroredHeading(first.out, mirror) + 360) % 360;
        const error =
          angleDelta(rotateHeading(first.out, rotation, mirror), inboundOut) +
          angleDelta(rotateHeading(second.out, rotation, mirror), outboundOut);
        if (error > HINGE_TOLERANCE) continue;
        const ends = channelEnds(hinge.center, order === 1);
        candidates.push({
          hinge,
          mirror,
          rotation,
          order,
          error,
          ports: [
            transformPoint(ends[0], hinge.bend, bend, rotation, mirror, hinge.width, scale),
            transformPoint(ends[1], hinge.bend, bend, rotation, mirror, hinge.width, scale),
          ],
        });
      }
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort(
    (a, b) =>
      a.error - b.error ||
      Math.abs(180 - a.hinge.turn - turn) - Math.abs(180 - b.hinge.turn - turn)
  );
  const bestError = candidates[0].error;
  const close = candidates.filter((item) => item.error <= bestError + 6);
  return close[hashSeed(seed) % close.length];
}

function hingeFits(hinge: PlacedHinge, legIn: number, legOut: number, scale: number): boolean {
  const ends = channelEnds(hinge.hinge.center, hinge.order === 1);
  const armIn = Math.hypot(ends[0].x - hinge.hinge.bend.x, ends[0].y - hinge.hinge.bend.y) * scale;
  const armOut = Math.hypot(ends[1].x - hinge.hinge.bend.x, ends[1].y - hinge.hinge.bend.y) * scale;
  return legIn >= armIn * ARM_FIT && legOut >= armOut * ARM_FIT;
}

function distanceToPolyline(point: Point, points: Point[]): number {
  let best = Infinity;
  for (let i = 1; i < points.length; i++) {
    best = Math.min(best, closestOnSegment(point, points[i - 1], points[i]).dist);
  }
  return best;
}

/** A hinge fits when each opening can meet its arm and leaves a run in from the mouth. */
function hingeMeetsArms(placed: PlacedHinge, inbound: Point[], outbound: Point[]): boolean {
  if (inbound.length < 2 || outbound.length < 2) return false;
  return (
    distanceToPolyline(placed.ports[0], inbound) <= 10 &&
    distanceToPolyline(placed.ports[1], outbound) <= 10 &&
    dist(inbound[0], placed.ports[0]) >= 12 &&
    dist(outbound[0], placed.ports[1]) >= 12
  );
}

function hingeDraw(placed: PlacedHinge, bend: Point, key: string, scale: number): RiverSpriteDraw {
  const reverse = placed.order === 1;
  const center = orientedCenter(placed.hinge.center, reverse).map((point) =>
    transformPoint(point, placed.hinge.bend, bend, placed.rotation, placed.mirror, placed.hinge.width, scale)
  );
  if (center.length >= 2) {
    center[0] = placed.ports[0];
    center[center.length - 1] = placed.ports[1];
  }
  const halfWidth = corridorHalf(placed.hinge.half, scale);
  return {
    key,
    src: placed.hinge.src,
    width: placed.hinge.width,
    height: placed.hinge.height,
    matrix: uniformMatrix(placed.hinge.bend, bend, placed.rotation, placed.mirror, placed.hinge.width, scale),
    clip: {
      points: ribbon(center, halfWidth),
      center,
      halfWidth,
    },
    role: "hinge",
  };
}

function armFromRoute(route: Piece[], index: number, hub: Point): RouteArm | null {
  const raw = routePolyline(route, BORDER_OVERLAP);
  if (raw.length < 2) return null;
  const end = raw[raw.length - 1];
  if (dist(end, hub) > 0.8) raw.push({ ...hub });
  const points = simplifyPolyline(raw);
  const arrived = points[points.length - 1];
  const prev = points[points.length - 2];
  const outward = headingOf(prev.x - arrived.x, prev.y - arrived.y);
  return { index, points, outward };
}

function drawRoute(
  points: Point[],
  seed: string,
  draws: RiverSpriteDraw[],
  mouthStart: boolean,
  mouthEnd: boolean,
  scale = RIVER_SCALE
) {
  if (points.length < 2) return;

  const joints: Point[] = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1];
    const bend = points[i];
    const next = points[i + 1];
    const inboundOut = headingOf(prev.x - bend.x, prev.y - bend.y);
    const outboundOut = headingOf(next.x - bend.x, next.y - bend.y);
    const placed = placeHinge(bend, inboundOut, outboundOut, `${seed}:h${i}`, scale);

    if (
      placed &&
      hingeFits(placed, dist(prev, bend), dist(bend, next), scale) &&
      hingeMeetsArms(placed, [prev, bend], [bend, next])
    ) {
      draws.push(hingeDraw(placed, bend, `${seed}-h${i}`, scale));
      joints.push(placed.ports[0], placed.ports[1]);
      continue;
    }

    // The hinge is too large for this bend, so combined straights carry the corner.
    joints.push(bend);
  }
  joints.push(points[points.length - 1]);

  for (let i = 1; i < joints.length; i++) {
    const start = joints[i - 1];
    const end = joints[i];
    // Meet on the joint. Extending past a bend along each chord leaves a side stub.
    coverStraight(
      start,
      end,
      `${seed}:c${i}`,
      draws,
      `${seed}-c${i}`,
      scale,
      mouthStart && i === 1,
      mouthEnd && i === joints.length - 1
    );
  }
}

function closestOnSegment(point: Point, start: Point, end: Point): { point: Point; dist: number } {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length2 = dx * dx + dy * dy;
  const t = length2 === 0 ? 0 : Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / length2));
  const hit = { x: start.x + dx * t, y: start.y + dy * t };
  return { point: hit, dist: dist(point, hit) };
}

/**
 * Cut the arm where it reaches the join. Replacing only the hub end leaves any
 * earlier bend past that join, so the arm runs out and hooks back.
 */
function trimArmToPort(points: Point[], port: Point): Point[] {
  if (points.length < 2) return points;

  let bestDist = Infinity;
  let bestIndex = points.length - 1;
  let fromEnd = 0;
  for (let i = points.length - 1; i > 0; i--) {
    const hit = closestOnSegment(port, points[i - 1], points[i]);
    if (hit.dist + 0.15 < bestDist) {
      bestDist = hit.dist;
      bestIndex = i;
    }
    fromEnd += dist(points[i - 1], points[i]);
    // The join sits near the hub. Once the walk has left that neighborhood,
    // an earlier pass near the join is the route wandering, not the arrival.
    if (fromEnd > 28 && bestDist < 6) break;
  }

  // Keep the arm up to the segment that reaches the join, then end on the join.
  // The projection itself sits beside the join, and keeping it adds a sideways hook.
  const kept = points.slice(0, bestIndex);
  if (kept.length === 0) kept.push(points[0]);
  if (dist(kept[kept.length - 1], port) > 0.35) kept.push({ ...port });
  else kept[kept.length - 1] = { ...port };
  return collapseCollinear(kept);
}

function joinThroughHub(a: Point[], b: Point[]): Point[] {
  return collapseCollinear([...a, ...[...b].reverse().slice(1)]);
}

function offsetJoin(arm: RouteArm, hub: Point, seed: string): Point {
  const end = arm.points[arm.points.length - 1];
  const prev = arm.points[arm.points.length - 2] ?? hub;
  const length = dist(prev, end) || 1;
  const dir = { x: (end.x - prev.x) / length, y: (end.y - prev.y) / length };
  const perp = { x: -dir.y, y: dir.x };
  const hash = hashSeed(seed);
  const back = Math.min(length * 0.35, HUB_SHIFT + (hash % 3) * 0.6);
  const side = (((hash >> 3) % 5) - 2) * 0.7;
  return {
    x: hub.x - dir.x * back + perp.x * side,
    y: hub.y - dir.y * back + perp.y * side,
  };
}

function drawHubRun(joins: Point[], hub: Point, seed: string, draws: RiverSpriteDraw[]) {
  if (joins.length < 2) return;
  const ordered = joins
    .map((point, index) => ({ point, index, angle: headingOf(point.x - hub.x, point.y - hub.y) }))
    .sort((a, b) => a.angle - b.angle);
  for (let i = 1; i < ordered.length; i++) {
    coverStraight(
      ordered[i - 1].point,
      ordered[i].point,
      `${seed}:hub${i}`,
      draws,
      `${seed}-hub${i}`,
      RIVER_SCALE,
      false,
      false
    );
  }
}

export function planRiverSprites(layers: Layer[] | undefined, seedPrefix: string): RiverSpriteDraw[] {
  if (!layers?.length) return [];

  const draws: RiverSpriteDraw[] = [];

  layers.forEach((layer, layerIndex) => {
    const arms = layer.routes
      .map((route, index) => armFromRoute(route, index, layer.hub))
      .filter((arm): arm is RouteArm => arm !== null);

    const seed = `${seedPrefix}:${layer.kind}:${layerIndex}`;

    if (layer.edges.length === 2 && arms.length === 2) {
      const inbound = arms[0];
      const outbound = arms[1];
      const placed = placeHinge(layer.hub, inbound.outward, outbound.outward, `${seed}:hub`, RIVER_SCALE);
      if (
        placed &&
        hingeFits(placed, polylineLength(inbound.points), polylineLength(outbound.points), RIVER_SCALE) &&
        hingeMeetsArms(placed, inbound.points, outbound.points)
      ) {
        draws.push(hingeDraw(placed, layer.hub, `${seed}-hub`, RIVER_SCALE));
        drawRoute(trimArmToPort(inbound.points, placed.ports[0]), `${seed}-r0`, draws, true, false);
        drawRoute(trimArmToPort(outbound.points, placed.ports[1]), `${seed}-r1`, draws, true, false);
        return;
      }

      // No hinge fits the hub, so one combined run carries both edges through it.
      drawRoute(simplifyPolyline(joinThroughHub(inbound.points, outbound.points)), `${seed}-through`, draws, true, true);
      return;
    }

    // A single edge ends at the hub. Offsetting it would pull the river short of the center.
    if (arms.length < 3) {
      arms.forEach((arm) => {
        drawRoute(arm.points, `${seed}-r${arm.index}`, draws, true, false);
      });
      return;
    }

    // A junction offsets each arm around the hub, then a short run joins those points.
    const joins = arms.map((arm) => offsetJoin(arm, layer.hub, `${seed}:join${arm.index}`));
    arms.forEach((arm, index) => {
      // Pin the hub end too, so each arm arrives on its own join instead of curling across the others.
      drawRoute(trimArmToPort(arm.points, joins[index]), `${seed}-r${arm.index}`, draws, true, true);
    });
    drawHubRun(joins, layer.hub, seed, draws);
  });

  return draws;
}
