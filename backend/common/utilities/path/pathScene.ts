import { PathTypes } from "../../interfaces/hex";
import { Piece, Point, SceneItem, ScenePolyline, Layer, SceneKind, PathLayers, PlanOptions, PathScene, SceneType, SceneBridge, HEX_APOTHEM, STRAIGHT_LENGTH } from "../../interfaces/render/pathTypes";

export const PATH_COLORS: Record<PathTypes, string> = {
  // Mountains are drawn as decorations, not strokes — color kept for completeness.
  mountains: "#2a2a2a",
  rivers: "#425f73",
  roads: "#ffffff",
};

/** Paint-view stroke colors for user-editable path overlays (includes large island). */
export const PAINT_PATH_COLORS: Record<"rivers" | "roads" | "islands", string> = {
  rivers: PATH_COLORS.rivers,
  roads: PATH_COLORS.roads,
  // Match the island land marker so chain links read as land, not water paths.
  islands: "#9aca67",
};

/** Stroke path types only; mountain ridges render as decorations along the path. */
export const DEFAULT_PATH_ORDER: PathTypes[] = ["rivers", "roads"];
export const DEFAULT_STROKE_WIDTH = 6;
export const PATH_STROKE_WIDTH: Record<PathTypes, number> = {
  mountains: 9,
  rivers: DEFAULT_STROKE_WIDTH,
  roads: 4,
};
/** Paint-view road stroke; matches the rendered road width. */
export const PAINT_ROAD_STROKE_WIDTH = 4;
/** Dash/gap lengths for road strokes, in px. Gap stays wider than the stroke so round caps do not merge. */
export const ROAD_DASHARRAY = "8 7";
const BORDER_OVERLAP = 3;
const EXTENT_PADDING = 10;

function planPiece(piece: Piece, key: string, color: string, width: number, atBorder: boolean): SceneItem {
  const base = { key, x: piece.x, y: piece.y, color, width };
  if (piece.kind === "hinge") {
    return { ...base, shape: "hinge" };
  }
  return {
    ...base,
    shape: "straight",
    size: piece.size,
    angle: piece.angle,
    extendStart: atBorder ? BORDER_OVERLAP : 0,
  };
}

function directionFromAngle(angle: number): Point {
  const rad = (angle * Math.PI) / 180;
  return { x: Math.sin(rad), y: -Math.cos(rad) };
}

/** Walk a route's straights into one polyline so a dash pattern can run the full length. */
function routePolyline(route: Piece[], extendStart: number): Point[] {
  const points: Point[] = [];

  for (const piece of route) {
    if (piece.kind !== "straight") {
      continue;
    }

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

  return points;
}

function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function near(a: Point, b: Point): boolean {
  return Math.hypot(a.x - b.x, a.y - b.y) < 0.2;
}

/** Samples along each rounded corner. Enough for the road dash to follow the curve. */
const ROAD_CURVE_SAMPLES = 8;

/**
 * Round a road's lattice corners into a curve. Endpoints stay put, and the
 * first and last half-segments stay straight so neighbouring hexes still meet
 * and a junction arm still arrives at the hub.
 */
function smoothRoadCurve(points: Point[]): Point[] {
  if (points.length < 3) {
    return points;
  }

  const out: Point[] = [points[0], midpoint(points[0], points[1])];

  for (let i = 1; i < points.length - 1; i++) {
    const start = midpoint(points[i - 1], points[i]);
    const ctrl = points[i];
    const end = midpoint(points[i], points[i + 1]);

    for (let s = 1; s <= ROAD_CURVE_SAMPLES; s++) {
      const t = s / ROAD_CURVE_SAMPLES;
      const u = 1 - t;
      out.push({
        x: u * u * start.x + 2 * u * t * ctrl.x + t * t * end.x,
        y: u * u * start.y + 2 * u * t * ctrl.y + t * t * end.y,
      });
    }
  }

  const last = points[points.length - 1];
  const tail = out[out.length - 1];
  if (Math.hypot(tail.x - last.x, tail.y - last.y) > 1e-4) {
    out.push(last);
  }

  return out;
}

/**
 * A road that enters and leaves joins its two halves into one stroke, so the
 * bend at the hub curves instead of meeting as two separate corners.
 */
function roadPolylines(layer: Layer): Point[][] {
  const lines = [
    ...layer.routes.map((route) => routePolyline(route, BORDER_OVERLAP)),
    ...(layer.spurs ?? []).map((route) => routePolyline(route, 0)),
  ].filter((points) => points.length >= 2);

  if (layer.edges.length === 2 && layer.routes.length === 2 && lines.length >= 2) {
    const [inbound, outbound] = lines;
    if (near(inbound[inbound.length - 1], layer.hub) && near(outbound[outbound.length - 1], layer.hub)) {
      const through = [...inbound, ...[...outbound].reverse().slice(1)];
      return [smoothRoadCurve(through), ...lines.slice(2).map(smoothRoadCurve)];
    }
  }

  return lines.map(smoothRoadCurve);
}

function planDashedKind(
  layer: Layer,
  color: string,
  width: number,
  dasharray: string
): SceneKind {
  const polylines: ScenePolyline[] = roadPolylines(layer).map((points, i) => ({
    key: `road-${i}-poly`,
    points,
    color,
    width,
    dasharray,
  }));

  return { kind: layer.kind, items: [], polylines };
}

function planKind(layer: Layer, color: string, width: number, dasharray?: string): SceneKind {
  if (dasharray) {
    return planDashedKind(layer, color, width, dasharray);
  }

  const { kind, edges, routes, spurs = [], hub, hubIsJunction } = layer;

  const items: SceneItem[] = routes.flatMap((route, r) =>
    route.map((piece, i) => planPiece(piece, `${edges[r]}-${i}`, color, width, i === 0))
  );

  items.push(
    ...spurs.flatMap((route, r) =>
      route.map((piece, i) => planPiece(piece, `spur-${r}-${i}`, color, width, false))
    )
  );

  items.push({
    key: `hub-${kind}`,
    shape: hubIsJunction ? "junction" : "hinge",
    x: hub.x,
    y: hub.y,
    color,
    width,
  });

  return { kind, items };
}

export function planPathScene(layers: PathLayers, options: PlanOptions = {}): PathScene | null {
  const { order = DEFAULT_PATH_ORDER, strokeWidth } = options;

  const drawn = order.filter((type) => (layers[type]?.length ?? 0) > 0);
  if (drawn.length === 0) {
    return null;
  }

  const widthFor = (type: PathTypes) => strokeWidth ?? PATH_STROKE_WIDTH[type] ?? DEFAULT_STROKE_WIDTH;

  const types: SceneType[] = drawn.map((type) => ({
    type,
    kinds: layers[type]!.map((layer) =>
      planKind(
        layer,
        PATH_COLORS[type],
        widthFor(type),
        // Roads are dashed, and planDashedKind rounds their corners into curves.
        type === "roads" ? ROAD_DASHARRAY : undefined
      )
    ),
  }));

  const bridges: SceneBridge[] = drawn.flatMap((type) =>
    layers[type]!.flatMap((layer) =>
      layer.bridges.map((b, i) => ({
        key: `${type}-${layer.kind}-${i}`,
        x: b.x,
        y: b.y,
        angle: b.angle,
        width: widthFor(type),
      }))
    )
  );

  return { extent: HEX_APOTHEM + EXTENT_PADDING, types, bridges };
}
