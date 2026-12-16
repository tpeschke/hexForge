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
  /** Whole-island roughness. */
  island?: CoastlineRoughness;
  /** Show the island mark (island / large island / archipelago). */
  showIsland?: boolean;
}

/** Degrees clockwise from up — same facing order as path connections. */
const FACING_ANGLES = [0, 60, 120, 180, 240, 300] as const;
const EDGE_LENGTH = 30;

function edgePoint(angleDeg: number, length: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: Math.sin(rad) * length,
    y: -Math.cos(rad) * length,
  };
}

/** Same mark language as facing edges; `angleDeg` aims the chord. */
function edgePath(angleDeg: number, level: number, length = EDGE_LENGTH): string {
  const mid = edgePoint(angleDeg, length);
  const left = edgePoint(angleDeg - 18, length - 2);
  const right = edgePoint(angleDeg + 18, length - 2);
  const t = coastlineAmount(level);

  if (t < 0.12) {
    return `M ${left.x} ${left.y} L ${right.x} ${right.y}`;
  }

  const amp = 2 + 7 * t;
  const inward = edgePoint(angleDeg, length - amp);
  const outward = edgePoint(angleDeg, length + amp * 0.55);
  const q1 = edgePoint(angleDeg - 9, length - amp * 0.35);
  const q2 = edgePoint(angleDeg + 9, length + amp * 0.25);

  if (t < 0.45) {
    return `M ${left.x} ${left.y} Q ${mid.x} ${mid.y} ${right.x} ${right.y}`;
  }

  return `M ${left.x} ${left.y} L ${q1.x} ${q1.y} L ${inward.x} ${inward.y} L ${q2.x} ${q2.y} L ${outward.x} ${outward.y} L ${right.x} ${right.y}`;
}

/**
 * Island mark: same jagged/smooth path as a facing mark, drawn as a short
 * horizontal chord through the island centre (angle 0 = top edge style).
 */
function islandMarkPath(level: number): string {
  // Pull toward centre so the mark sits on the island blob, not the hex rim.
  return edgePath(0, level, 11);
}

export default function CoastlineDisplay({
  facings,
  coastalMask,
  island,
  showIsland = false,
}: Props) {
  const hasFacings = facings != null;
  const hasIsland = showIsland && island != null;

  if (!hasFacings && !hasIsland) return null;

  const extent = EDGE_LENGTH + 12;

  return (
    <div className="coastline-display" aria-hidden="true">
      {hasFacings && (
        <svg
          className="coastline-facing-svg"
          width={extent * 2}
          height={extent * 2}
          viewBox={`${-extent} ${-extent} ${extent * 2} ${extent * 2}`}
        >
          {FACING_ANGLES.map((angle, i) => {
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
        </svg>
      )}
      {hasIsland && (
        <svg
          className="coastline-island-mark"
          width={extent * 2}
          height={extent * 2}
          viewBox={`${-extent} ${-extent} ${extent * 2} ${extent * 2}`}
        >
          <title>{`Island coastline ${island}`}</title>
          <path
            className="coastline-facing-mark"
            d={islandMarkPath(island!)}
            fill="none"
            strokeWidth={1.6 + coastlineAmount(island!) * 1.4}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </div>
  );
}
