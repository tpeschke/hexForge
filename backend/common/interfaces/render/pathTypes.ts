/**
 * Shared path types and constants. Pure data, so it can live in
 * @hexforge/common and be imported by both the server and the client.
 */

import { PathTypes } from "../hex";

/** Distance from the hex centre to an edge midpoint, in px (half the centre-to-centre spacing). */
export const HEX_APOTHEM = 31;

/** Lattice steps from the centre to an edge midpoint. */
export const STEPS_TO_EDGE = 6;

/** Length of one lattice step in px. */
export const UNIT = HEX_APOTHEM / STEPS_TO_EDGE;

/** 1 = short, 2 = medium, 3 = long. */
export type StraightSize = 1 | 2 | 3;

export const STRAIGHT_LENGTH: Record<StraightSize, number> = {
  1: UNIT,
  2: UNIT * 2,
  3: UNIT * 3,
};

/** Drawn length of a straight. Map exits use `length` when the span is not a lattice step. */
export function straightLength(piece: { size: StraightSize; length?: number }): number {
  return piece.length ?? STRAIGHT_LENGTH[piece.size];
}

export interface Point {
  x: number;
  y: number;
}

export type Piece =
  | { kind: "straight"; size: StraightSize; x: number; y: number; angle: number; length?: number }
  | { kind: "hinge"; x: number; y: number };

export interface Layer {
  /** The facings value this layer was built from. */
  kind: number;
  /** Edges (0–5) this layer touches, in the same order as `routes`. */
  edges: number[];
  routes: Piece[][];
  /** Dead-end branches off the hub or a bend. Empty unless the group asked for spurs. */
  spurs: Piece[][];
  hub: Point;
  hubIsJunction: boolean;
}

export interface PathGroup<T extends string> {
  type: T;
  /** One value per edge (0–5); 0 or missing means no path on that edge. */
  facings: readonly unknown[] | undefined;
  /**
   * Grow dead-end spurs off the hub and off bends. A group with no edges at all
   * still gets one layer: a hub near the middle with 1–3 branches that stop
   * short of the border.
   *
   * `"ridge"` grows straighter hub-only spurs (more of them on linked hexes) so
   * a mountain spine reads as one path with clean side branches.
   */
  spurs?: boolean | "ridge";
  /** Prefer calmer, less wander-y routes (mountain ridges). */
  calm?: boolean;
}

interface BaseItem {
  key: string;
  x: number;
  y: number;
  color: string;
  width: number;
}

export type SceneItem =
  | (BaseItem & { shape: "hinge" })
  | (BaseItem & { shape: "junction" })
  | (BaseItem & { shape: "straight"; size: 1 | 2 | 3; angle: number; extendStart: number; length?: number });

/** A continuous stroke along one route or spur, used when the path is dashed. */
export interface ScenePolyline {
  key: string;
  points: Point[];
  color: string;
  width: number;
  dasharray: string;
}

export interface SceneKind {
  kind: number;
  items: SceneItem[];
  /** Present for dashed path types so the dash pattern runs along the whole route. */
  polylines?: ScenePolyline[];
}

export interface SceneType {
  type: PathTypes;
  kinds: SceneKind[];
}

export interface PathScene {
  extent: number;
  types: SceneType[];
}

export interface PlanOptions {
  order?: PathTypes[];
  strokeWidth?: number;
}

export type PathLayers = Partial<Record<PathTypes, Layer[]>>;
