import { PathFacingOptions, PathTypeObject } from "@hexforge/common/interfaces/hex";
import {
  PAINT_PATH_COLORS,
  PAINT_ROAD_STROKE_WIDTH,
  ROAD_DASHARRAY,
} from "@hexforge/common/utilities/path/pathScene";

interface Props {
  paths: PathFacingOptions[] | undefined;
  pathType: keyof PathTypeObject;
  hexIndex?: string;
  /** Fixed world-space shift so this path type always sits in the same lane. */
  offset?: number;
  /** Override stroke width (island-chain links match the paint-view marker). */
  strokeWidth?: number;
  /** Override paint colour (e.g. island-chain tinted by nested land cover). */
  color?: string;
}

/** Degrees clockwise from up — same facing order as path connection data. */
const FACING_ANGLES = [0, 60, 120, 180, 240, 300] as const;

/** Reach just past the hex edge so neighbouring segments meet cleanly. */
const EDGE_LENGTH = 42;
const STROKE_WIDTH = 5;
/** Wide land bridges for Large Island links; leave a water ring around the mass. */
const ISLAND_CHAIN_STROKE = 26;
/**
 * Center → hex vertex. Two adjacent links meet a third hex here; without a
 * fill, the inset stroke leaves a water triangle in closed masses.
 */
const VERTEX_LENGTH = EDGE_LENGTH / Math.cos(Math.PI / 6);

function edgePoint(angleDeg: number, length: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: Math.sin(rad) * length,
    y: -Math.cos(rad) * length,
  };
}

/**
 * When two neighbouring facings are linked, three island hexes meet at the
 * vertex between them. Fill that sector so closed shapes stay solid land,
 * while exterior edges (no adjacent pair) keep their water ring.
 */
function closedIslandVertexPaths(
  paths: PathFacingOptions[],
  color: string,
  pieceClass: string
) {
  return FACING_ANGLES.flatMap((a0, i) => {
    const j = (i + 1) % 6;
    if (!(paths[i] > 0 && paths[j] > 0)) return [];
    const a1 = FACING_ANGLES[j];
    const e0 = edgePoint(a0, EDGE_LENGTH);
    const e1 = edgePoint(a1, EDGE_LENGTH);
    const v = edgePoint(a0 + 30, VERTEX_LENGTH);
    return [
      <path
        key={`island-vertex-${i}`}
        className={"path-island-vertex" + pieceClass}
        d={`M 0 0 L ${e0.x} ${e0.y} L ${v.x} ${v.y} L ${e1.x} ${e1.y} Z`}
        fill={color}
        stroke="none"
      />,
    ];
  });
}

export default function PathDot({
  paths,
  pathType,
  hexIndex,
  offset = 0,
  strokeWidth,
  color: colorOverride,
}: Props) {
  if (!paths) {
    return null;
  }

  const active = paths.flatMap((path, index) => (path > 0 ? [index] : []));
  if (active.length === 0) {
    return null;
  }

  const width =
    strokeWidth ??
    (pathType === "islands"
      ? ISLAND_CHAIN_STROKE
      : pathType === "roads"
        ? PAINT_ROAD_STROKE_WIDTH
        : STROKE_WIDTH);
  const isIslandChain = pathType === "islands";
  const isRoad = pathType === "roads";
  const dasharray = isRoad ? ROAD_DASHARRAY : undefined;
  const extent = Math.max(EDGE_LENGTH + width / 2 + 4, VERTEX_LENGTH + 2);
  const color = colorOverride ?? PAINT_PATH_COLORS[pathType];
  const pieceClass = hexIndex ? ` hex-path-${hexIndex}` : "";
  const ends = active.map((index) => edgePoint(FACING_ANGLES[index], EDGE_LENGTH));
  const vertexFills =
    isIslandChain ? closedIslandVertexPaths(paths, color, pieceClass) : [];

  // Round caps/joins fill outer bends on thick island strokes. A same-colour
  // hub disk (no CSS marker border) does not read as a circle stamp — that was
  // the bordered `.island-chain-marker` stacked on every linked hex.
  return (
    <div
      className="path-dot"
      style={offset ? { transform: `translate(${offset}px, ${offset * 0.35}px)` } : undefined}
    >
      <svg
        className="path-svg path-svg-paint"
        width={extent * 2}
        height={extent * 2}
        viewBox={`${-extent} ${-extent} ${extent * 2} ${extent * 2}`}
        style={{
          position: "absolute",
          left: -extent,
          top: -extent,
          overflow: "visible",
          pointerEvents: "none",
        }}
      >
        <g className={`path-type-${pathType}`}>
          {vertexFills}
          {ends.length >= 3 ? (
            <>
              {ends.map((end, i) => (
                <line
                  key={active[i]}
                  className={"path-straight" + pieceClass}
                  x1={0}
                  y1={0}
                  x2={end.x}
                  y2={end.y}
                  stroke={color}
                  strokeWidth={width}
                  strokeLinecap="round"
                  strokeDasharray={dasharray}
                />
              ))}
              {!isRoad && (
                <circle
                  className={"path-junction" + pieceClass}
                  cx={0}
                  cy={0}
                  r={width * 0.5}
                  fill={color}
                />
              )}
            </>
          ) : (
            <path
              className={"path-straight" + pieceClass}
              d={
                ends.length === 1
                  ? `M 0 0 L ${ends[0].x} ${ends[0].y}`
                  : `M ${ends[0].x} ${ends[0].y} L 0 0 L ${ends[1].x} ${ends[1].y}`
              }
              fill="none"
              stroke={color}
              strokeWidth={width}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={dasharray}
            />
          )}
        </g>
      </svg>
    </div>
  );
}
