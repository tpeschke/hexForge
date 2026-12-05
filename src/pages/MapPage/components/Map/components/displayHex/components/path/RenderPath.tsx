import { useLayoutEffect, useMemo } from "react";
import type { PathTypes } from "../../../../../../interfaces/HexInfo";
import Hinge from "./components/Hinge";
import Junction from "./components/Junction";
import { StraightShort, StraightMedium, StraightLong } from "./components/Straight";
import { buildLayer, HEX_APOTHEM, type Piece } from "./utils/pathGeometry";

interface Props {
  paths: PathTypes[] | undefined;
  hexIndex?: string;
  /**
   * One key per edge (0–5). Both hexes that share an edge must give it the
   * same key, e.g. `[hexA, hexB].sort().join("|")`. With keys, paths cross
   * edges off-centre and at an angle; without them, they cross the midpoint
   * head-on.
   */
  edgeKeys?: (string | undefined)[];
  strokeWidth?: number;
}

const colors = ["transparent", "#425f73", "#C2B280"];

/** Drawn in this order, so later kinds (roads) sit on top of earlier ones (rivers). */
const KINDS = [1, 2];

const STRAIGHTS = { 1: StraightShort, 2: StraightMedium, 3: StraightLong } as const;

/** Room around the hex so stroke ends at the border aren't clipped. */
const EXTENT = HEX_APOTHEM + 10;

export default function RenderPath({ paths, hexIndex, edgeKeys, strokeWidth = 6 }: Props) {
  useLayoutEffect(() => {
    window.dispatchEvent(new Event("river-drawn"));
  });

  const layers = useMemo(() => {
    if (!paths) return [];
    return KINDS.map((kind) => {
      const edges = paths.flatMap((p, i) => (Number(p) === kind ? [i] : []));
      return { kind, edges, ...buildLayer(kind, edges, hexIndex, edgeKeys) };
    }).filter((layer) => layer.edges.length > 0);
  }, [paths, hexIndex, edgeKeys]);

  if (!paths || layers.length === 0) {
    return <></>;
  }

  const pieceClass = hexIndex ? `hex-path-${hexIndex}` : undefined;

  const renderPiece = (piece: Piece, key: string, color: string) => {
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
        {layers.map(({ kind, edges, routes, hub, hubIsJunction }) => {
          const color = colors[kind];
          const HubPiece = hubIsJunction ? Junction : Hinge;
          return (
            <g key={kind} className={`path-kind-${kind}`}>
              {routes.map((route, r) =>
                route.map((piece, i) => renderPiece(piece, `${edges[r]}-${i}`, color))
              )}
              <HubPiece
                x={hub.x}
                y={hub.y}
                color={color}
                width={strokeWidth}
                className={pieceClass}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}