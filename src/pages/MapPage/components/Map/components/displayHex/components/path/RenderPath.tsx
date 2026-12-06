import type { PathTypes } from "../../../../../../interfaces/HexInfo";
import Bridge from "./components/Bridge";
import Hinge from "./components/Hinge";
import Junction from "./components/Junction";
import { StraightShort, StraightMedium, StraightLong } from "./components/Straight";
import { HEX_APOTHEM, type Layer, type Piece } from "./utils/pathGeometry";

interface Props {
  pathType?: PathTypes;
  /** This type's layers, from `buildHexPaths`. */
  layers: Layer[] | undefined;
  hexIndex?: string;
  strokeWidth?: number;
}

const colors: Record<PathTypes, string> = {
  rivers: "#425f73",
  roads: "#C2B280",
};

const STRAIGHTS = { 1: StraightShort, 2: StraightMedium, 3: StraightLong } as const;

/** Room around the hex so stroke ends at the border aren't clipped. */
const EXTENT = HEX_APOTHEM + 10;

export default function RenderPath({ pathType = "rivers", layers, hexIndex, strokeWidth = 6 }: Props) {
  if (!layers || layers.length === 0) {
    return null;
  }

  const color = colors[pathType];
  const pieceClass = hexIndex ? `hex-path-${hexIndex}` : undefined;

  const renderPiece = (piece: Piece, key: string) => {
    const common = { x: piece.x, y: piece.y, color, width: strokeWidth, className: pieceClass };
    if (piece.kind === "hinge") {
      return <Hinge key={key} {...common} />;
    }
    const StraightPiece = STRAIGHTS[piece.size];
    return <StraightPiece key={key} angle={piece.angle} {...common} />;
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
        {layers.map(({ kind, edges, routes, hub, hubIsJunction, bridges }) => {
          const HubPiece = hubIsJunction ? Junction : Hinge;
          return (
            <g key={kind} className={`path-kind-${kind}`}>
              {routes.map((route, r) => route.map((piece, i) => renderPiece(piece, `${edges[r]}-${i}`)))}
              <HubPiece x={hub.x} y={hub.y} color={color} width={strokeWidth} className={pieceClass} />
              {bridges.map((b, i) => (
                <Bridge key={`bridge-${i}`} x={b.x} y={b.y} angle={b.angle} width={strokeWidth} className={pieceClass} />
              ))}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
