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
 * Paint-hex geometry matches lakeGeometry flat-top sizes: width 72 (=2·36),
 * height ≈62 (=2·31). Marks are authored in this space so they aren't squashed
 * by the hex's non-square aspect ratio.
 */
const HEX_W = 36;
const HEX_H = 31;

/** Flat-top corners clockwise from east (right). */
const CORNERS: [number, number][] = [
  [HEX_W, 0],
  [HEX_W / 2, HEX_H],
  [-HEX_W / 2, HEX_H],
  [-HEX_W, 0],
  [-HEX_W / 2, -HEX_H],
  [HEX_W / 2, -HEX_H],
];

/**
 * Facing 0 = up, then clockwise — same as facingFromPointer / neighbour order.
 * Poly edge `k` faces neighbour `(k + 2) % 6`, so facing `f` uses edge `(f + 4) % 6`.
 */
function facingEdge(facing: number): {
  mid: [number, number];
  tx: number;
  ty: number;
  nx: number;
  ny: number;
} {
  const k = (facing + 4) % 6;
  const a = CORNERS[k];
  const b = CORNERS[(k + 1) % 6];
  const mid: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  const tx = dx / len;
  const ty = dy / len;
  // Inward normal (toward hex centre): mid points outward, so -mid direction.
  const ml = Math.hypot(mid[0], mid[1]) || 1;
  const nx = -mid[0] / ml;
  const ny = -mid[1] / ml;
  return { mid, tx, ty, nx, ny };
}

/** Jagged/smooth coastline sigil along a facing edge (or island centre). */
function markPath(
  level: number,
  origin: [number, number],
  tx: number,
  ty: number,
  nx: number,
  ny: number,
  halfSpan: number
): string {
  const t = coastlineAmount(level);
  const pt = (along: number, out: number): [number, number] => [
    origin[0] + tx * along + nx * out,
    origin[1] + ty * along + ny * out,
  ];

  const left = pt(-halfSpan, 0);
  const right = pt(halfSpan, 0);

  if (t < 0.12) {
    return `M ${left[0]} ${left[1]} L ${right[0]} ${right[1]}`;
  }

  const amp = 2 + 7 * t;
  const mid = pt(0, 0);
  const inward = pt(0, -amp);
  const outward = pt(0, amp * 0.55);
  const q1 = pt(-halfSpan * 0.45, -amp * 0.35);
  const q2 = pt(halfSpan * 0.45, amp * 0.25);

  if (t < 0.45) {
    return `M ${left[0]} ${left[1]} Q ${mid[0]} ${mid[1]} ${right[0]} ${right[1]}`;
  }

  return `M ${left[0]} ${left[1]} L ${q1[0]} ${q1[1]} L ${inward[0]} ${inward[1]} L ${q2[0]} ${q2[1]} L ${outward[0]} ${outward[1]} L ${right[0]} ${right[1]}`;
}

function facingMarkPath(facing: number, level: number): string {
  const { mid, tx, ty, nx, ny } = facingEdge(facing);
  // Pull slightly inward so the stroke sits inside the hex border.
  const origin: [number, number] = [mid[0] + nx * 4, mid[1] + ny * 4];
  return markPath(level, origin, tx, ty, nx, ny, 11);
}

function islandMarkPath(level: number): string {
  // Horizontal chord through the island centre (same language as facing marks).
  return markPath(level, [0, 0], 1, 0, 0, -1, 10);
}

const VIEW_W = HEX_W * 2;
const VIEW_H = HEX_H * 2;

export default function CoastlineDisplay({
  facings,
  coastalMask,
  island,
  showIsland = false,
}: Props) {
  const hasFacings = facings != null;
  const hasIsland = showIsland && island != null;

  if (!hasFacings && !hasIsland) return null;

  return (
    <div className="coastline-display" aria-hidden="true">
      {hasFacings && (
        <svg
          className="coastline-facing-svg"
          viewBox={`${-HEX_W} ${-HEX_H} ${VIEW_W} ${VIEW_H}`}
          preserveAspectRatio="none"
        >
          {([0, 1, 2, 3, 4, 5] as const).map((facing) => {
            const level = facings![facing];
            if (level == null || level === 0) return null;
            if (coastalMask && !coastalMask[facing]) return null;
            return (
              <path
                key={facing}
                className="coastline-facing-mark"
                d={facingMarkPath(facing, level)}
                fill="none"
                strokeWidth={1.6 + coastlineAmount(level) * 1.4}
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            );
          })}
        </svg>
      )}
      {hasIsland && (
        <svg
          className="coastline-island-mark"
          viewBox={`${-HEX_W} ${-HEX_H} ${VIEW_W} ${VIEW_H}`}
          preserveAspectRatio="none"
        >
          <title>{`Island coastline ${island}`}</title>
          <path
            className="coastline-facing-mark"
            d={islandMarkPath(island!)}
            fill="none"
            strokeWidth={1.6 + coastlineAmount(island!) * 1.4}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      )}
    </div>
  );
}
