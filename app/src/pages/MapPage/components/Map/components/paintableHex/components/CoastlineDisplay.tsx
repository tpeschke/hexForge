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
 * Facing 0 = up, then clockwise — same as PathDot / facingFromPointer.
 * Marks are authored in square CSS pixels and centred (never stretched into
 * the hex box), with chords built along the true edge tangent.
 */
const FACING_ANGLES = [0, 60, 120, 180, 240, 300] as const;
/** Centre → edge mid; sits just inside the paint-hex rim (~apothem 31). */
const EDGE_LENGTH = 26;
/** Half-length of the sigil along the edge. */
const EDGE_HALF = 12;
/** Compact island sigil (top-right badge slot). */
const ISLAND_HALF = 7;
const ISLAND_VIEW = 20;

function markPath(
  level: number,
  ox: number,
  oy: number,
  tx: number,
  ty: number,
  nx: number,
  ny: number,
  half: number
): string {
  const t = coastlineAmount(level);
  const pt = (along: number, out: number) => ({
    x: ox + tx * along + nx * out,
    y: oy + ty * along + ny * out,
  });

  const left = pt(-half, 0);
  const right = pt(half, 0);

  if (t < 0.12) {
    return `M ${left.x} ${left.y} L ${right.x} ${right.y}`;
  }

  const amp = 1.5 + 5.5 * t;
  const mid = pt(0, 0);
  const inward = pt(0, -amp);
  const outward = pt(0, amp * 0.5);
  const q1 = pt(-half * 0.4, -amp * 0.35);
  const q2 = pt(half * 0.4, amp * 0.25);

  if (t < 0.45) {
    return `M ${left.x} ${left.y} Q ${mid.x} ${mid.y} ${right.x} ${right.y}`;
  }

  return (
    `M ${left.x} ${left.y}` +
    ` L ${q1.x} ${q1.y}` +
    ` L ${inward.x} ${inward.y}` +
    ` L ${q2.x} ${q2.y}` +
    ` L ${outward.x} ${outward.y}` +
    ` L ${right.x} ${right.y}`
  );
}

/** Sigil along a facing edge: tangent ⊥ outward normal. */
function facingMarkPath(angleDeg: number, level: number): string {
  const rad = (angleDeg * Math.PI) / 180;
  const nx = Math.sin(rad);
  const ny = -Math.cos(rad);
  // Edge tangent (perpendicular to outward).
  const tx = Math.cos(rad);
  const ty = Math.sin(rad);
  // Pull slightly inward so the stroke stays inside the border.
  const ox = nx * (EDGE_LENGTH - 1);
  const oy = ny * (EDGE_LENGTH - 1);
  return markPath(level, ox, oy, tx, ty, nx, ny, EDGE_HALF);
}

/** Same sigil language, horizontal, for the island badge slot. */
function islandMarkPath(level: number): string {
  return markPath(level, 0, 0, 1, 0, 0, -1, ISLAND_HALF);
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

  const extent = EDGE_LENGTH + EDGE_HALF + 4;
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
                d={facingMarkPath(angle, level)}
                fill="none"
                strokeWidth={1.5 + coastlineAmount(level) * 1.2}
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
          width={ISLAND_VIEW}
          height={ISLAND_VIEW}
          viewBox={`${-ISLAND_VIEW / 2} ${-ISLAND_VIEW / 2} ${ISLAND_VIEW} ${ISLAND_VIEW}`}
        >
          <title>{`Island coastline ${island}`}</title>
          <path
            className="coastline-facing-mark"
            d={islandMarkPath(island!)}
            fill="none"
            strokeWidth={1.5 + coastlineAmount(island!) * 1.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </div>
  );
}
