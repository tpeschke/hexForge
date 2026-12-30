import type { Layer, Piece, Point } from "@hexforge/common/interfaces/render/pathTypes";
import { STRAIGHT_LENGTH } from "@hexforge/common/interfaces/render/pathTypes";
import {
  FORK_SPRITE,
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
const FORK_TOLERANCE = 34;
const HINGE_TOLERANCE = 38;
const ARM_FIT = 0.82;

/** An edge crossing where this hex's river continues into a neighbour. */
export interface RiverMouth {
  x: number;
  y: number;
  /** Outward direction, degrees clockwise from up. */
  heading: number;
}

export interface RiverSpriteDraw {
  key: string;
  src: string;
  width: number;
  height: number;
  matrix: string;
  /** Clip in path coordinates. The sprite itself stays unclipped so its transform can place it. */
  clip?: { x: number; y: number; heading: number; length: number; halfWidth: number };
  role: "straight" | "hinge" | "junction";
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

interface ForkFit {
  rotation: number;
  mirror: boolean;
  /** Route index for each fork port, or -1 when that port is unused. */
  assignment: number[];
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

function meanAngle(angles: number[]): number {
  let sin = 0;
  let cos = 0;
  for (const angle of angles) {
    const rad = (angle * Math.PI) / 180;
    sin += Math.sin(rad);
    cos += Math.cos(rad);
  }
  let deg = (Math.atan2(sin, cos) * 180) / Math.PI;
  if (deg < 0) deg += 360;
  return deg;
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

function pickStraight(seed: string, remaining: number, scale: number): StraightSprite {
  const ranked = [...STRAIGHT_SPRITES].sort(
    (a, b) =>
      Math.abs(straightLength(a) * scale - remaining) -
      Math.abs(straightLength(b) * scale - remaining)
  );
  const window = ranked.slice(0, Math.min(3, ranked.length));
  return window[hashSeed(seed) % window.length];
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
    const sprite = pickStraight(`${seed}:${piece}`, remaining, scale);
    const native = straightLength(sprite) * scale;
    // Keep the sprite's own proportions. A leftover shorter than the sprite is
    // clipped so the meander is not crushed onto a short lattice step.
    const take = Math.min(remaining, native);
    const overlap = piece === 0 ? 0 : JOINT_OVERLAP;
    const startDist = Math.max(0, cursor - overlap);
    const start = { x: from.x + dir.x * startDist, y: from.y + dir.y * startDist };
    const flip = hashSeed(`${seed}:flip:${piece}`) % 2 === 1;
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

function combinations(count: number, choose: number): number[][] {
  const out: number[][] = [];
  const walk = (start: number, acc: number[]) => {
    if (acc.length === choose) {
      out.push([...acc]);
      return;
    }
    for (let i = start; i < count; i++) {
      acc.push(i);
      walk(i + 1, acc);
      acc.pop();
    }
  };
  walk(0, []);
  return out;
}

const PORT_ORDERS = [
  [0, 1, 2],
  [0, 2, 1],
  [1, 0, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0],
];

function fitFork(arms: RouteArm[]): ForkFit | null {
  if (arms.length < 3) return null;

  let best: ForkFit | null = null;

  for (const chosen of combinations(arms.length, 3)) {
    for (const mirror of [false, true]) {
      for (const order of PORT_ORDERS) {
        const rotations = order.map((portIndex, i) => {
          const portOut = mirroredHeading(FORK_SPRITE.ports[portIndex].out, mirror);
          return (arms[chosen[i]].outward - portOut + 360) % 360;
        });
        const rotation = meanAngle(rotations);
        let error = 0;
        for (let i = 0; i < 3; i++) {
          const heading = rotateHeading(FORK_SPRITE.ports[order[i]].out, rotation, mirror);
          error = Math.max(error, angleDelta(heading, arms[chosen[i]].outward));
        }
        if (!best || error < best.error) {
          const assignment = [-1, -1, -1];
          for (let i = 0; i < 3; i++) assignment[order[i]] = chosen[i];
          best = { rotation, mirror, assignment, error };
        }
      }
    }
  }

  if (!best || best.error > FORK_TOLERANCE) return null;
  return best;
}

const MIN_FORK_SCALE = 0.3;
/** Slide the branch point off the hub so nearby forks do not share one origin. */
const FORK_OFFSET = 4.5;
const FORK_OFFSET_SIDE = 2.2;

function forkPort(fit: ForkFit, portIndex: number, center: Point, scale: number): Point {
  return transformPoint(
    FORK_SPRITE.ports[portIndex],
    FORK_SPRITE.junction,
    center,
    fit.rotation,
    fit.mirror,
    FORK_SPRITE.width,
    scale
  );
}

/** Shrink the fork just enough that each arm stays inside its route after the offset. */
function forkScale(arms: RouteArm[], fit: ForkFit, center: Point): number | null {
  let scale = RIVER_SCALE;
  for (let portIndex = 0; portIndex < 3; portIndex++) {
    const arm = arms.find((item) => item.index === fit.assignment[portIndex]);
    if (!arm) return null;
    const reach = dist(FORK_SPRITE.ports[portIndex], FORK_SPRITE.junction);
    const available = dist(center, arm.points[0]) - 3;
    if (reach < 1 || available < 8) return null;
    scale = Math.min(scale, available / reach);
  }
  return scale >= MIN_FORK_SCALE ? scale : null;
}

/**
 * Place the fork a little upstream of the hub, with a seeded sideways nudge.
 * The branch still meets every arm, just not at the exact hub point.
 */
function forkCenter(hub: Point, fit: ForkFit, seed: string): Point {
  const stemOut = rotateHeading(FORK_SPRITE.ports[0].out, fit.rotation, fit.mirror);
  const upstream = directionFromAngle((stemOut + 180) % 360);
  const side = { x: -upstream.y, y: upstream.x };
  const sign = hashSeed(`${seed}:side`) % 2 === 0 ? 1 : -1;
  return {
    x: hub.x + upstream.x * FORK_OFFSET + side.x * FORK_OFFSET_SIDE * sign,
    y: hub.y + upstream.y * FORK_OFFSET + side.y * FORK_OFFSET_SIDE * sign,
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

/** Each drawn run, from its outer end to the hub it feeds. */
export function riverRuns(layers: Layer[] | undefined): { from: Point; to: Point }[] {
  if (!layers?.length) return [];
  const runs: { from: Point; to: Point }[] = [];
  for (const layer of layers) {
    for (const route of layer.routes) {
      const raw = routePolyline(route, BORDER_OVERLAP);
      if (raw.length < 2) continue;
      const end = raw[raw.length - 1];
      runs.push({
        from: raw[0],
        to: dist(end, layer.hub) < 1.2 ? layer.hub : end,
      });
    }
  }
  return runs;
}

/** Edge mouths only. Inland spur tips stay closed and keep their outline. */
export function riverMouths(layers: Layer[] | undefined): RiverMouth[] {
  if (!layers?.length) return [];
  const mouths: RiverMouth[] = [];
  for (const layer of layers) {
    for (const route of layer.routes) {
      const raw = routePolyline(route, BORDER_OVERLAP);
      if (raw.length < 2) continue;
      const start = raw[0];
      if (Math.hypot(start.x, start.y) < 26) continue;
      const next = raw[1];
      mouths.push({
        x: start.x,
        y: start.y,
        heading: headingOf(start.x - next.x, start.y - next.y),
      });
    }
  }
  return mouths;
}

export function planRiverSprites(layers: Layer[] | undefined, seedPrefix: string): RiverSpriteDraw[] {
  if (!layers?.length) return [];

  const draws: RiverSpriteDraw[] = [];

  layers.forEach((layer, layerIndex) => {
    const arms = layer.routes
      .map((route, index) => armFromRoute(route, index, layer.hub))
      .filter((arm): arm is RouteArm => arm !== null);

    const seed = `${seedPrefix}:${layer.kind}:${layerIndex}`;
    // One fork sprite covers three arms. Extra arms, or a junction the fork
    // cannot match, stay combined straights into the hub.
    const fork = layer.hubIsJunction && arms.length === 3 ? fitFork(arms) : null;
    const center = fork ? forkCenter(layer.hub, fork, seed) : null;
    const scale = fork && center ? forkScale(arms, fork, center) : null;

    if (fork && center && scale) {
      draws.push({
        key: `${seed}-fork`,
        src: FORK_SPRITE.src,
        width: FORK_SPRITE.width,
        height: FORK_SPRITE.height,
        matrix: uniformMatrix(
          FORK_SPRITE.junction,
          center,
          fork.rotation,
          fork.mirror,
          FORK_SPRITE.width,
          scale
        ),
        role: "junction",
      });

      arms.forEach((arm) => {
        const portIndex = fork.assignment.indexOf(arm.index);
        let points = arm.points;
        if (portIndex >= 0) {
          const port = forkPort(fork, portIndex, center, scale);
          points = trimArmToPort(points, port);
        }
        drawRoute(points, `${seed}-r${arm.index}`, draws, scale);
      });
      return;
    }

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

    // A junction the fork cannot cover keeps every arm as combined straights into the hub.
    arms.forEach((arm) => {
      drawRoute(arm.points, `${seed}-r${arm.index}`, draws);
    });
  });

  return draws;
}
