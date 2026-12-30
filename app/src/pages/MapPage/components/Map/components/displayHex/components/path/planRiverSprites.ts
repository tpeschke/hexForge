import type { Layer, Piece, Point } from "@hexforge/common/interfaces/render/pathTypes";
import { STRAIGHT_LENGTH } from "@hexforge/common/interfaces/render/pathTypes";
import {
  HINGE_SPRITES,
  RIVER_SCALE,
  STRAIGHT_SPRITES,
  straightLength,
  type HingeSprite,
  type SpritePort,
  type StraightSprite,
} from "./riverSpriteCatalog";

const BORDER_OVERLAP = 5.5;
const JOINT_OVERLAP = 4.5;
const HINGE_TOLERANCE = 38;
const ARM_FIT = 0.82;

export interface RiverSpriteDraw {
  key: string;
  src: string;
  width: number;
  height: number;
  matrix: string;
  /** Clip in path coordinates. The sprite itself stays unclipped so its transform can place it. */
  clip?: { x: number; y: number; heading: number; length: number; halfWidth: number };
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

function straightPlacement(
  sprite: StraightSprite,
  from: Point,
  heading: number,
  flip: boolean,
  scale: number
): string {
  const start = flip ? sprite.end : sprite.start;
  const end = flip ? sprite.start : sprite.end;
  const spriteHeading = headingOf(end.x - start.x, end.y - start.y);
  const rotation = (heading - spriteHeading + 360) % 360;
  return uniformMatrix(start, from, rotation, false, sprite.width, scale);
}

function straightClip(
  sprite: StraightSprite,
  from: Point,
  heading: number,
  usedPath: number,
  fullPath: number,
  scale: number
): RiverSpriteDraw["clip"] {
  // Clip past the end port so a leftover curl cannot stick out as a snare.
  const length = Math.min(usedPath, fullPath) + 1.4;
  return {
    x: from.x,
    y: from.y,
    heading,
    length,
    halfWidth: Math.max(12, sprite.width * scale),
  };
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

function channelX(sprite: StraightSprite, y: number): number {
  const samples = sprite.center;
  if (y <= samples[0][0]) return samples[0][1];
  const last = samples[samples.length - 1];
  if (y >= last[0]) return last[1];
  for (let i = 1; i < samples.length; i++) {
    const [y1, x1] = samples[i];
    if (y > y1) continue;
    const [y0, x0] = samples[i - 1];
    const t = (y - y0) / (y1 - y0 || 1);
    return x0 + (x1 - x0) * t;
  }
  return last[1];
}

/** How far the drawn channel sits from the port chord after this much path. */
function joinOffset(sprite: StraightSprite, flip: boolean, usedPath: number, scale: number): number {
  const chord = straightLength(sprite) || 1;
  const native = Math.min(chord, Math.max(0, usedPath / scale));
  const t = native / chord;
  const y = flip
    ? sprite.end.y - t * (sprite.end.y - sprite.start.y)
    : sprite.start.y + t * (sprite.end.y - sprite.start.y);
  const chordX = flip
    ? sprite.end.x - t * (sprite.end.x - sprite.start.x)
    : sprite.start.x + t * (sprite.end.x - sprite.start.x);
  return Math.abs(channelX(sprite, y) - chordX) * scale;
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
    return [false, true].map((flip) => ({
      sprite,
      flip,
      score: joinOffset(sprite, flip, joinAt, scale) * 4 + Math.abs(native - remaining) * 0.12,
    }));
  });
  candidates.sort((a, b) => a.score - b.score);
  const close = candidates.filter((item) => item.score <= candidates[0].score + 2.4);
  return close[hashSeed(seed) % close.length];
}

function coverStraight(
  from: Point,
  to: Point,
  seed: string,
  draws: RiverSpriteDraw[],
  keyPrefix: string,
  scale: number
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

    draws.push({
      key: `${keyPrefix}-s${piece}`,
      src: sprite.src,
      width: sprite.width,
      height: sprite.height,
      matrix: straightPlacement(sprite, start, heading, flip, scale),
      clip: straightClip(sprite, start, heading, usedPath, straightLength(sprite) * scale, scale),
      role: "straight",
    });

    cursor += take;
    piece += 1;
    if (piece > 16) break;
  }
}

function hingeArm(hinge: HingeSprite, port: SpritePort, scale: number): number {
  return Math.hypot(port.x - hinge.bend.x, port.y - hinge.bend.y) * scale;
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
    if (hinge.turn > 120) continue;
    for (const mirror of [false, true]) {
      for (const order of [0, 1] as const) {
        const first = hinge.ports[order];
        const second = hinge.ports[order === 0 ? 1 : 0];
        const rotation = (inboundOut - mirroredHeading(first.out, mirror) + 360) % 360;
        const error =
          angleDelta(rotateHeading(first.out, rotation, mirror), inboundOut) +
          angleDelta(rotateHeading(second.out, rotation, mirror), outboundOut);
        if (error > HINGE_TOLERANCE) continue;
        candidates.push({
          hinge,
          mirror,
          rotation,
          error,
          ports: [
            transformPoint(first, hinge.bend, bend, rotation, mirror, hinge.width, scale),
            transformPoint(second, hinge.bend, bend, rotation, mirror, hinge.width, scale),
          ],
        });
      }
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.error - b.error || Math.abs(a.hinge.turn - turn) - Math.abs(b.hinge.turn - turn));
  const bestError = candidates[0].error;
  const close = candidates.filter((item) => item.error <= bestError + 6);
  return close[hashSeed(seed) % close.length];
}

function hingeFits(hinge: PlacedHinge, legIn: number, legOut: number, scale: number): boolean {
  const armIn = hingeArm(hinge.hinge, hinge.hinge.ports[0], scale);
  const armOut = hingeArm(hinge.hinge, hinge.hinge.ports[1], scale);
  const needed = Math.max(armIn, armOut) * ARM_FIT;
  return legIn >= needed && legOut >= needed;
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

function drawRoute(points: Point[], seed: string, draws: RiverSpriteDraw[], scale = RIVER_SCALE) {
  if (points.length < 2) return;

  const joints: Point[] = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1];
    const bend = points[i];
    const next = points[i + 1];
    const inboundOut = headingOf(prev.x - bend.x, prev.y - bend.y);
    const outboundOut = headingOf(next.x - bend.x, next.y - bend.y);
    const placed = placeHinge(bend, inboundOut, outboundOut, `${seed}:h${i}`, scale);

    if (placed && hingeFits(placed, dist(prev, bend), dist(bend, next), scale)) {
      draws.push({
        key: `${seed}-h${i}`,
        src: placed.hinge.src,
        width: placed.hinge.width,
        height: placed.hinge.height,
        matrix: uniformMatrix(placed.hinge.bend, bend, placed.rotation, placed.mirror, placed.hinge.width, scale),
        role: "hinge",
      });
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
    const overlapStart = i > 1 ? JOINT_OVERLAP : 0;
    const overlapEnd = i < joints.length - 1 ? JOINT_OVERLAP : 0;
    const length = dist(start, end) || 1;
    const dir = { x: (end.x - start.x) / length, y: (end.y - start.y) / length };
    const from = { x: start.x - dir.x * overlapStart, y: start.y - dir.y * overlapStart };
    const to = { x: end.x + dir.x * overlapEnd, y: end.y + dir.y * overlapEnd };
    coverStraight(from, to, `${seed}:c${i}`, draws, `${seed}-c${i}`, scale);
  }
}

function trimArmToPort(points: Point[], port: Point): Point[] {
  if (points.length < 2) return points;
  const next = points.slice(0, -1);
  next.push(port);
  return collapseCollinear(next);
}

function joinThroughHub(a: Point[], b: Point[]): Point[] {
  return collapseCollinear([...a, ...[...b].reverse().slice(1)]);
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
        hingeFits(placed, polylineLength(inbound.points), polylineLength(outbound.points), RIVER_SCALE)
      ) {
        draws.push({
          key: `${seed}-hub`,
          src: placed.hinge.src,
          width: placed.hinge.width,
          height: placed.hinge.height,
          matrix: uniformMatrix(
            placed.hinge.bend,
            layer.hub,
            placed.rotation,
            placed.mirror,
            placed.hinge.width
          ),
          role: "hinge",
        });
        drawRoute(trimArmToPort(inbound.points, placed.ports[0]), `${seed}-r0`, draws);
        drawRoute(trimArmToPort(outbound.points, placed.ports[1]), `${seed}-r1`, draws);
        return;
      }

      // No hinge fits the hub, so one combined run carries both edges through it.
      drawRoute(simplifyPolyline(joinThroughHub(inbound.points, outbound.points)), `${seed}-through`, draws);
      return;
    }

    // A junction keeps every arm as combined straights into the hub.
    arms.forEach((arm) => {
      drawRoute(arm.points, `${seed}-r${arm.index}`, draws);
    });
  });

  return draws;
}
