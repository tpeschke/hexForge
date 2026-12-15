import { PathFacingOptions, PathTypeObject } from "@hexforge/common/interfaces/hex";
import { PATH_COLORS } from "@hexforge/common/utilities/path/pathScene";

interface Props {
  paths: PathFacingOptions[] | undefined;
  pathType: keyof PathTypeObject;
  hexIndex?: string;
  /** Shifts this whole path so roads and rivers can share a hex without covering each other. */
  offset?: number;
}

/** Degrees clockwise from up — same facing order as path connection data. */
const FACING_ANGLES = [0, 60, 120, 180, 240, 300] as const;

/** Reach just past the hex edge so neighbouring segments meet cleanly. */
const EDGE_LENGTH = 42;
const STROKE_WIDTH = 5;
const EXTENT = EDGE_LENGTH + STROKE_WIDTH + 4;

function edgePoint(angleDeg: number, length: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: Math.sin(rad) * length,
    y: -Math.cos(rad) * length,
  };
}

export default function PathDot({ paths, pathType, hexIndex, offset = 0 }: Props) {
  if (!paths) {
    return null;
  }

  const active = paths.flatMap((path, index) => (path > 0 ? [index] : []));
  if (active.length === 0) {
    return null;
  }

  const color = PATH_COLORS[pathType];
  const pieceClass = hexIndex ? ` hex-path-${hexIndex}` : "";
  const ends = active.map((index) => edgePoint(FACING_ANGLES[index], EDGE_LENGTH));

  return (
    <div
      className="path-dot"
      style={offset ? { transform: `translate(${offset}px, ${offset * 0.35}px)` } : undefined}
    >
      <svg
        className="path-svg path-svg-paint"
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
                  strokeWidth={STROKE_WIDTH}
                  strokeLinecap="butt"
                />
              ))}
              <circle
                className={"path-junction" + pieceClass}
                cx={0}
                cy={0}
                r={STROKE_WIDTH * 0.9}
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
              strokeWidth={STROKE_WIDTH}
              strokeLinecap="butt"
              strokeLinejoin="round"
            />
          )}
        </g>
      </svg>
    </div>
  );
}
