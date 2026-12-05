import { type PieceProps } from "./Straight";

/** A bend in a path. Its round knuckle closes the gap between two angled straights. */
export default function Hinge({ x, y, color, width, className }: PieceProps) {
  return (
    <circle
      className={"path-hinge" + (className ? ` ${className}` : "")}
      cx={x}
      cy={y}
      r={width / 2}
      fill={color}
    />
  );
}