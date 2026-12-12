/**
 * Pure scene planning: turns path layers into a flat, render-ready description.
 * The React layer only maps these items onto components.
 */
import type { PathTypes } from "@hexforge/common/interfaces/hex";
import { HEX_APOTHEM, PathLayers, PathScene, PlanOptions, SceneBridge, SceneItem, SceneKind, SceneType, type Layer, type Piece } from "@hexforge/common/interfaces/render/pathTypes";

export const PATH_COLORS: Record<PathTypes, string> = {
  rivers: "#425f73",
  roads: "#C2B280",
};

export const DEFAULT_PATH_ORDER: PathTypes[] = ["rivers", "roads"];
export const DEFAULT_STROKE_WIDTH = 6;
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

function planKind(layer: Layer, color: string, width: number): SceneKind {
  const { kind, edges, routes, hub, hubIsJunction } = layer;

  const items: SceneItem[] = routes.flatMap((route, r) =>
    route.map((piece, i) => planPiece(piece, `${edges[r]}-${i}`, color, width, i === 0))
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

/** Returns null when there is nothing to draw. */
export function planPathScene(layers: PathLayers, options: PlanOptions = {}): PathScene | null {
  const { order = DEFAULT_PATH_ORDER, strokeWidth = DEFAULT_STROKE_WIDTH } = options;

  const drawn = order.filter((type) => (layers[type]?.length ?? 0) > 0);
  if (drawn.length === 0) {
    return null;
  }

  const types: SceneType[] = drawn.map((type) => ({
    type,
    kinds: layers[type]!.map((layer) => planKind(layer, PATH_COLORS[type], strokeWidth)),
  }));

  const bridges: SceneBridge[] = drawn.flatMap((type) =>
    layers[type]!.flatMap((layer) =>
      layer.bridges.map((b, i) => ({
        key: `${type}-${layer.kind}-${i}`,
        x: b.x,
        y: b.y,
        angle: b.angle,
        width: strokeWidth,
      }))
    )
  );

  return { extent: HEX_APOTHEM + EXTENT_PADDING, types, bridges };
}
