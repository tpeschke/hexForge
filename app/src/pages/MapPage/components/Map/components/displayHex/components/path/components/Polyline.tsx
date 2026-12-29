interface Props {
  points: { x: number; y: number }[];
  color: string;
  width: number;
  dasharray: string;
  className?: string;
}

/** One route drawn as a single dashed stroke. */
export default function Polyline({ points, color, width, dasharray, className }: Props) {
  return (
    <polyline
      className={"path-polyline" + (className ? ` ${className}` : "")}
      points={points.map((p) => `${p.x},${p.y}`).join(" ")}
      fill="none"
      stroke={color}
      strokeWidth={width}
      strokeDasharray={dasharray}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}
