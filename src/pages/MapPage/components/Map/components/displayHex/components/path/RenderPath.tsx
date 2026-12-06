import type { PathTypes } from "../../../../../../interfaces/HexInfo";
import Bridge from "./components/Bridge";
import Hinge from "./components/Hinge";
import Junction from "./components/Junction";
import { StraightShort, StraightMedium, StraightLong } from "./components/Straight";
import { HEX_APOTHEM, type Layer, type Piece } from "./utils/pathGeometry";

interface Props {
  /** Every path type's layers for this hex, from `buildHexPaths`. */
  layers: Partial<Record<PathTypes, Layer[]>>;
  /** Drawing order; later types sit on top where paths cross. */
  order?: PathTypes[];
  hexIndex?: string;
  strokeWidth?: number;
}

const colors: Record<PathTypes, string> = {
  rivers: "#425f73",
  roads: "#C2B280",
};

const STRAIGHTS = { 1: StraightShort, 2: StraightMedium, 3: StraightLong } as const;

/** How far (px) each path pokes past the hex border, so neighbouring halves overlap instead of leaving a seam. */
const BORDER_OVERLAP = 3;

/** Room around the hex so stroke ends at the border aren't clipped. */
const EXTENT = HEX_APOTHEM + 10;

/**
 * Draws all of a hex's paths in one SVG, so rivers, roads and bridges share
 * one coordinate space. Bridges go last, on top of everything.
 */
export default function RenderPath({
  layers,
  order = ["rivers", "roads"],
  hexIndex,
  strokeWidth = 6,
}: Props) {
  const drawn = order.filter((type) => (layers[type]?.length ?? 0) > 0);
  if (drawn.length === 0) {
    return null;
  }

  const pieceClass = hexIndex ? `hex-path-${hexIndex}` : undefined;

  const renderPiece = (piece: Piece, key: string, color: string, atBorder: boolean) => {
    const common = { x: piece.x, y: piece.y, color, width: strokeWidth, className: pieceClass };
    if (piece.kind === "hinge") {
      return <Hinge key={key} {...common} />;
    }
    const StraightPiece = STRAIGHTS[piece.size];
    return (
      <StraightPiece
        key={key}
        angle={piece.angle}
        extendStart={atBorder ? BORDER_OVERLAP : 0}
        {...common}
      />
    );
  };

  return (
    <div className="path-dot">
      <svg
        className="path-svg"
        width={EXTENT * 2}
        height={EXTENT * 2}
        viewBox={`${-EXTENT} ${-EXTENT} ${EXTENT * 2} ${EXTENT * 2}`}
        style={{
          position: "absolute",
          left: -EXTENT,
          top: -EXTENT,
          overflow: "visible",
          pointerEvents: "none",
        }}
      >
        {drawn.map((type) => (
          <g key={type} className={`path-type-${type}`}>
            {layers[type]!.map(({ kind, edges, routes, hub, hubIsJunction }) => {
              const color = colors[type];
              const HubPiece = hubIsJunction ? Junction : Hinge;
              return (
                <g key={kind} className={`path-kind-${kind}`}>
                  {routes.map((route, r) =>
                    route.map((piece, i) => renderPiece(piece, `${edges[r]}-${i}`, color, i === 0))
                  )}
                  <HubPiece x={hub.x} y={hub.y} color={color} width={strokeWidth} className={pieceClass} />
                </g>
              );
            })}
          </g>
        ))}

        <g className="path-bridges">
          {drawn.flatMap((type) =>
            layers[type]!.flatMap((layer) =>
              layer.bridges.map((b, i) => (
                <Bridge
                  key={`${type}-${layer.kind}-${i}`}
                  x={b.x}
                  y={b.y}
                  angle={b.angle}
                  width={strokeWidth}
                  className={pieceClass}
                />
              ))
            )
          )}
        </g>
      </svg>
    </div>
  );
}