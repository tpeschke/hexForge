/**
 * A river or road that stops on a border hex continues off the map.
 * Flat-top sides have no due-west or due-east edge: protruding side hexes
 * leave across a diagonal edge, and indented side hexes leave through the
 * outer vertex.
 */
import { hexEdgeNeighborIndices, getHexCell } from "@hexforge/common/utilities/hexGrid";
import {
  HEX_APOTHEM,
  type Layer,
  type Piece,
  type Point,
} from "@hexforge/common/interfaces/render/pathTypes";

/** How far past the hex edge or side vertex the centerline runs, in px. */
export const MAP_EXIT_PAST = 72;

/** Layer edge id for a side-vertex exit. Real hex edges stay 0–5. */
export const SIDE_EXIT_EDGE = 6;

/** Centre to vertex on this flat-top hex. */
const HEX_VERTEX = HEX_APOTHEM / Math.cos(Math.PI / 6);

export type BorderExit =
  | { kind: "edge"; edge: number }
  | { kind: "vertex"; side: "west" | "east" };

const EXIT_KINDS = [1, 2];

function angleDiff(a: number, b: number) {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

function exitAngle(exit: BorderExit) {
  return exit.kind === "edge" ? exit.edge * 60 : exit.side === "east" ? 90 : 270;
}

/**
 * Border exits for a hex, closest first to the direction that continues
 * `incoming`. Empty when the hex does not touch the map border.
 */
export function rankedBorderExits(
  index: number,
  hexesPerRow: number,
  hexCount: number,
  incoming: number,
  facings: readonly number[]
): BorderExit[] {
  const neighbors = hexEdgeNeighborIndices(index, hexesPerRow, hexCount);
  const { col } = getHexCell(index, hexesPerRow);
  const exits: BorderExit[] = [];

  for (let edge = 0; edge < 6; edge++) {
    if (neighbors[edge] != null) continue;
    // Another path already uses this edge. Leave that stroke alone.
    if (facings[edge]) continue;
    exits.push({ kind: "edge", edge });
  }

  // Indented side hexes have neighbours on both diagonal edges, so the side
  // itself is a vertex aimed at the map border.
  if (col === 0 && neighbors[4] != null && neighbors[5] != null) {
    exits.push({ kind: "vertex", side: "west" });
  }
  if (col === hexesPerRow - 1 && neighbors[1] != null && neighbors[2] != null) {
    exits.push({ kind: "vertex", side: "east" });
  }

  const prefer = ((incoming + 3) % 6) * 60;
  return exits.sort((a, b) => {
    const byHeading = angleDiff(exitAngle(a), prefer) - angleDiff(exitAngle(b), prefer);
    if (byHeading !== 0) return byHeading;
    return exitAngle(a) - exitAngle(b);
  });
}

function cloneFacings(facings: readonly unknown[] | undefined): number[] {
  const out = [0, 0, 0, 0, 0, 0];
  (facings ?? []).forEach((value, edge) => {
    if (edge < 6) out[edge] = Number(value) || 0;
  });
  return out;
}

export interface PlannedExit {
  kind: number;
  exit: BorderExit;
}

/**
 * Copy of `facings` with an extra edge when a terminating path should leave
 * across an open border edge. Vertex exits are applied after the routes exist.
 */
export function facingsWithBorderExits(
  facings: readonly unknown[] | undefined,
  index: number,
  hexesPerRow: number,
  hexCount: number
): { facings: number[]; exits: PlannedExit[] } {
  const next = cloneFacings(facings);
  const exits: PlannedExit[] = [];

  for (const kind of EXIT_KINDS) {
    const edges = next.flatMap((value, edge) => (value === kind ? [edge] : []));
    if (edges.length !== 1) continue;
    const exit = rankedBorderExits(index, hexesPerRow, hexCount, edges[0], next)[0];
    if (!exit) continue;
    if (exit.kind === "edge") next[exit.edge] = kind;
    exits.push({ kind, exit });
  }

  return { facings: next, exits };
}

function angleOf(from: Point, to: Point) {
  return (Math.atan2(to.x - from.x, -(to.y - from.y)) * 180) / Math.PI;
}

function routeThrough(points: Point[]): Piece[] {
  const pieces: Piece[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const from = points[i];
    const to = points[i + 1];
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    if (length < 1e-6) continue;
    if (pieces.length > 0) pieces.push({ kind: "hinge", x: from.x, y: from.y });
    pieces.push({
      kind: "straight",
      size: 3,
      length,
      x: from.x,
      y: from.y,
      angle: angleOf(from, to),
    });
  }
  return pieces;
}

function direction(angleDeg: number): Point {
  const rad = (angleDeg * Math.PI) / 180;
  return { x: Math.sin(rad), y: -Math.cos(rad) };
}

function extendEdgeRoute(route: Piece[], edge: number): Piece[] {
  const start = route.find((piece) => piece.kind === "straight");
  if (!start || start.kind !== "straight") return route;
  const outward = direction(edge * 60);
  const tip = {
    x: start.x + outward.x * MAP_EXIT_PAST,
    y: start.y + outward.y * MAP_EXIT_PAST,
  };
  const lead = routeThrough([tip, { x: start.x, y: start.y }]);
  if (lead.length === 0) return route;
  return [...lead, { kind: "hinge", x: start.x, y: start.y }, ...route];
}

function vertexRoute(hub: Point, side: "west" | "east"): Piece[] {
  const sign = side === "east" ? 1 : -1;
  const vertex = { x: sign * HEX_VERTEX, y: 0 };
  const tip = { x: vertex.x + sign * MAP_EXIT_PAST, y: 0 };
  return routeThrough([tip, vertex, hub]);
}

/** Stretch planned exits past the hex so the rectangular map clip cuts them. */
export function applyBorderExits(layers: Layer[] | undefined, exits: PlannedExit[]): Layer[] | undefined {
  if (!layers || exits.length === 0) return layers;

  return layers.map((layer) => {
    const planned = exits.find((item) => item.kind === layer.kind);
    if (!planned) return layer;

    if (planned.exit.kind === "edge") {
      const edge = planned.exit.edge;
      const routeIndex = layer.edges.indexOf(edge);
      if (routeIndex < 0 || !layer.routes[routeIndex]) return layer;
      const routes = layer.routes.map((route, i) =>
        i === routeIndex ? extendEdgeRoute(route, edge) : route
      );
      return { ...layer, routes };
    }

    const side = planned.exit.side;
    return {
      ...layer,
      edges: [...layer.edges, SIDE_EXIT_EDGE],
      routes: [...layer.routes, vertexRoute(layer.hub, side)],
    };
  });
}
