import { STRAIGHT_LENGTH, type StraightSize } from "../../../../../../../../../../../backend/server/controllers/render/workhorses/paths/pathGeometry";

export interface PieceProps {
  x: number;
  y: number;
  color: string;
  width: number;
  className?: string;
}

export interface StraightProps extends PieceProps {
  /** Degrees clockwise from "up", same convention as the hex edge directions. */
  angle: number;
  /** Extra length (px) drawn backwards past the start, e.g. to overlap the neighbouring hex. */
  extendStart?: number;
  /** Exact span in px. Used when a map exit is not a whole lattice step. */
  length?: number;
}

function Straight({
  size,
  x,
  y,
  angle,
  color,
  width,
  className,
  extendStart = 0,
  length,
}: StraightProps & { size: StraightSize }) {
  return (
    <line
      className={"path-straight" + (className ? ` ${className}` : "")}
      x1={0}
      y1={extendStart}
      x2={0}
      y2={-(length ?? STRAIGHT_LENGTH[size])}
      transform={`translate(${x} ${y}) rotate(${angle})`}
      stroke={color}
      strokeWidth={width}
      strokeLinecap="butt"
    />
  );
}

export function StraightShort(props: StraightProps) {
  return <Straight size={1} {...props} />;
}

export function StraightMedium(props: StraightProps) {
  return <Straight size={2} {...props} />;
}

export function StraightLong(props: StraightProps) {
  return <Straight size={3} {...props} />;
}