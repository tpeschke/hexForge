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

/**
 * Same facing angles as PathDot / facingFromPointer (0 = up, clockwise).
 * Authored in a square pixel space and centred in the hex — never stretched
 * to the hex's non-square box, or the strokes squash.
 */
const FACING_ANGLES = [0, 60, 120, 180, 240, 300] as const;
/** Distance from centre to the edge mid — sits just inside the paint hex rim. */
const EDGE_LENGTH = 28;

function edgePoint(angleDeg: number, length: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: Math.sin(rad) * length,
    y: -Math.cos(rad) * length,
  };
}

/**
 * Jagged / smooth coastline sigil along a local tangent.
 * `angleDeg` aims outward (facing direction); the chord runs perpendicular.
 */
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

/** Same mark language as a facing edge, as a short horizontal chord through centre. */
function islandMarkPath(level: number): string {
  const t = coastlineAmount(level);
  const half = 10;

  if (t < 0.12) {
    return `M ${-half} 0 L ${half} 0`;
  }

  const amp = 2 + 7 * t;
  if (t < 0.45) {
    return `M ${-half} 0 Q 0 0 ${half} 0`;
  }

  return (
    `M ${-half} 0` +
    ` L ${-half * 0.45} ${-amp * 0.35}` +
    ` L 0 ${-amp}` +
    ` L ${half * 0.45} ${amp * 0.25}` +
    ` L ${half * 0.55} ${amp * 0.55}` +
    ` L ${half} 0`
  );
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

  // Square SVG sized in CSS pixels (PathDot pattern) so aspect stays 1:1.
  const extent = EDGE_LENGTH + 12;
  const size = extent * 2;

  return (
    <div className="coastline-display" aria-hidden="true">
      {hasFacings && (
        <svg
          className="coastline-facing-svg"
          width={size}
          height={size}
          viewBox={`${-extent} ${-extent} ${size} ${size}`}
        >
          {FACING_ANGLES.map((angle, i) => {
            const level = facings![i];
            if (level == null || level === 0) return null;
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
          width={size}
          height={size}
          viewBox={`${-extent} ${-extent} ${size} ${size}`}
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
