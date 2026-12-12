import { BRIDGE_LENGTH } from "../../../../../../../../../../../backend/server/controllers/render/workhorses/paths/pathGeometry";

interface Props {
  /** Centre of the crossing. */
  x: number;
  y: number;
  /** Direction the path runs across, in degrees clockwise from "up". */
  angle: number;
  /** The path's stroke width; the deck is a little wider. */
  width: number;
  deckColor?: string;
  railColor?: string;
  className?: string;
}

/** The section of a path where it crosses a river: a grey deck with rails. */
export default function Bridge({
  x,
  y,
  angle,
  width,
  deckColor = "#8f8f8f",
  railColor = "#5c5c5c",
  className,
}: Props) {
  const half = BRIDGE_LENGTH / 2;
  const deck = width + 2;

  return (
    <g
      className={"path-bridge" + (className ? ` ${className}` : "")}
      transform={`translate(${x} ${y}) rotate(${angle})`}
    >
      <rect x={-deck / 2} y={-half} width={deck} height={BRIDGE_LENGTH} fill={deckColor} />
      <line x1={-deck / 2} y1={-half} x2={-deck / 2} y2={half} stroke={railColor} strokeWidth={1.2} />
      <line x1={deck / 2} y1={-half} x2={deck / 2} y2={half} stroke={railColor} strokeWidth={1.2} />
    </g>
  );
}