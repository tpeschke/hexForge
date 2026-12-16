import {
  coastlineAmount,
  type CoastlineFacings,
  type CoastlineRoughness,
} from "@hexforge/common/interfaces/hexInnards/coastline";

interface Props {
  /** Per-facing values for plain water / swamp. */
  facings?: CoastlineFacings;
  /**
   * When set, only facings with `true` are shown (land-facing / map-border).
   * Water–water edges stay unmarked even if a stale value is stored.
   */
  coastalMask?: boolean[];
  /** Whole-body roughness (island or landmark lake). */
  island?: CoastlineRoughness;
  /** Show the body mark (island / large island / archipelago / landmark lake). */
  showIsland?: boolean;
  /** Tooltip noun for the body mark. */
  bodyLabel?: string;
}

/** Degrees clockwise from up — same facing order as path connections. */
const FACING_ANGLES = [0, 60, 120, 180, 240, 300] as const;
/** Bottom edge — where island / lake body coastline is shown. */
const BODY_MARK_ANGLE = 180;
const EDGE_LENGTH = 30;

function edgePoint(angleDeg: number, length: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: Math.sin(rad) * length,
    y: -Math.cos(rad) * length,
  };
}

function edgePath(angleDeg: number, level: number): string {
  const mid = edgePoint(angleDeg, EDGE_LENGTH);
  const left = edgePoint(angleDeg - 18, EDGE_LENGTH - 2);
  const right = edgePoint(angleDeg + 18, EDGE_LENGTH - 2);
  const t = coastlineAmount(level);

  if (t < 0.12) {
    // Smooth: nearly straight chord along the edge.
    return `M ${left.x} ${left.y} L ${right.x} ${right.y}`;
  }

  // Jagged polyline; amplitude grows with roughness.
  const amp = 2 + 7 * t;
  const inward = edgePoint(angleDeg, EDGE_LENGTH - amp);
  const outward = edgePoint(angleDeg, EDGE_LENGTH + amp * 0.55);
  const q1 = edgePoint(angleDeg - 9, EDGE_LENGTH - amp * 0.35);
  const q2 = edgePoint(angleDeg + 9, EDGE_LENGTH + amp * 0.25);

  if (t < 0.45) {
    return `M ${left.x} ${left.y} Q ${mid.x} ${mid.y} ${right.x} ${right.y}`;
  }

  return `M ${left.x} ${left.y} L ${q1.x} ${q1.y} L ${inward.x} ${inward.y} L ${q2.x} ${q2.y} L ${outward.x} ${outward.y} L ${right.x} ${right.y}`;
}

export default function CoastlineDisplay({
  facings,
  coastalMask,
  island,
  showIsland = false,
  bodyLabel = "Island",
}: Props) {
  const hasFacings = facings != null;
  const hasIsland = showIsland && island != null;

  if (!hasFacings && !hasIsland) return null;

  const extent = EDGE_LENGTH + 12;

  return (
    <div className="coastline-display" aria-hidden="true">
      <svg
        className="coastline-facing-svg"
        width={extent * 2}
        height={extent * 2}
        viewBox={`${-extent} ${-extent} ${extent * 2} ${extent * 2}`}
      >
        {hasFacings &&
          FACING_ANGLES.map((angle, i) => {
            const level = facings![i];
            // 0 / missing = unset — hide so a first edge click doesn't imply
            // the rest of the hex was painted at the default.
            if (level == null || level === 0) return null;
            // Water–water edges are not coastal — never show a mark there.
            if (coastalMask && !coastalMask[i]) return null;
            return (
              <path
                key={i}
                className="coastline-facing-mark"
                d={edgePath(angle, level)}
                fill="none"
                strokeWidth={1.6 + coastlineAmount(level) * 1.4}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            );
          })}
        {hasIsland && (
          <path
            className="coastline-facing-mark"
            d={edgePath(BODY_MARK_ANGLE, island!)}
            fill="none"
            strokeWidth={1.6 + coastlineAmount(island!) * 1.4}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <title>{`${bodyLabel} coastline ${island}`}</title>
          </path>
        )}
      </svg>
    </div>
  );
}
