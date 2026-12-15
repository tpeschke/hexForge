import { PathFacingOptions, PathTypeObject } from "@hexforge/common/interfaces/hex";
import { PAINT_PATH_COLORS } from "@hexforge/common/utilities/path/pathScene";

interface Props {
  paths: PathFacingOptions[] | undefined;
  pathType: keyof PathTypeObject;
  hexIndex?: string;
  /** Fixed world-space shift so this path type always sits in the same lane. */
  offset?: number;
  /** Override stroke width (island-chain links match the paint-view marker). */
  strokeWidth?: number;
}

/** Degrees clockwise from up — same facing order as path connection data. */
const FACING_ANGLES = [0, 60, 120, 180, 240, 300] as const;

/** Reach just past the hex edge so neighbouring segments meet cleanly. */
const EDGE_LENGTH = 42;
const STROKE_WIDTH = 5;
/** Match the large-island paint marker (~40×34) so linked cores leave a water ring. */
const ISLAND_CHAIN_STROKE = 34;

function edgePoint(angleDeg: number, length: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: Math.sin(rad) * length,
    y: -Math.cos(rad) * length,
  };
}

export default function PathDot({
  paths,
  pathType,
  hexIndex,
  offset = 0,
  strokeWidth,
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
    (pathType === "islands" ? ISLAND_CHAIN_STROKE : STROKE_WIDTH);
  const extent = EDGE_LENGTH + width / 2 + 4;
  const color = PAINT_PATH_COLORS[pathType];
  const pieceClass = hexIndex ? ` hex-path-${hexIndex}` : "";
  const ends = active.map((index) => edgePoint(FACING_ANGLES[index], EDGE_LENGTH));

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
                />
              ))}
              <circle
                className={"path-junction" + pieceClass}
                cx={0}
                cy={0}
                r={width * 0.5}
                fill={color}
              />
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
            />
          )}
        </g>
      </svg>
    </div>
  );
}
