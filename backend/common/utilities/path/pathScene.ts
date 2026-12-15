import { PathTypes } from "../../interfaces/hex";
import { Piece, SceneItem, Layer, SceneKind, PathLayers, PlanOptions, PathScene, SceneType, SceneBridge, HEX_APOTHEM } from "../../interfaces/render/pathTypes";

export const PATH_COLORS: Record<PathTypes, string> = {
  rivers: "#425f73",
  roads: "#C2B280",
  // Darker than stone blur greys so ridges stay visible on mountain hexes.
  mountains: "#2a2a2a",
};

export const DEFAULT_PATH_ORDER: PathTypes[] = ["rivers", "roads", "mountains"];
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
  const { kind, edges, routes, spurs = [], hub, hubIsJunction } = layer;

  const items: SceneItem[] = routes.flatMap((route, r) =>
    route.map((piece, i) => planPiece(piece, `${edges[r]}-${i}`, color, width, i === 0))
  );

  // Spurs stay inside the hex, so they never need the border overlap.
  items.push(
    ...spurs.flatMap((route, s) =>
      route.map((piece, i) => planPiece(piece, `spur-${s}-${i}`, color, width, false))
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
