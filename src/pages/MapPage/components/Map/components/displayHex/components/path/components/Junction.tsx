import { type PieceProps } from "./Straight";

/** Where three or more paths of the same kind meet (a confluence or crossroads). */
export default function Junction({ x, y, color, width, className }: PieceProps) {
  return (
    <circle
      className={"path-junction" + (className ? ` ${className}` : "")}
      cx={x}
      cy={y}
      r={width * 0.9}
      fill={color}
    />
  );
}