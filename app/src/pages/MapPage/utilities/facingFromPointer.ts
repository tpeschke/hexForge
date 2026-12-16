/**
 * Facing index (0 = up, then clockwise) from a pointer position inside a hex.
 * Same order as path connections / hexEdgeNeighborIndices.
 *
 * Near the hex centre the angle is noisy — bias toward the previous facing
 * when provided so coastline strokes don't flicker across adjacent edges.
 */
export default function facingFromPointer(
  clientX: number,
  clientY: number,
  hexEl: HTMLElement,
  stickyFacing?: number | null
): number {
  const rect = hexEl.getBoundingClientRect();
  const dx = clientX - (rect.left + rect.width / 2);
  const dy = clientY - (rect.top + rect.height / 2);
  const dist = Math.hypot(dx, dy);
  // atan2(x, -y): 0 at up, increasing clockwise in screen coords.
  let deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
  if (deg < 0) deg += 360;

  // Very near centre: keep sticky facing if we have one.
  const radius = Math.min(rect.width, rect.height) * 0.5;
  if (
    stickyFacing != null &&
    stickyFacing >= 0 &&
    stickyFacing <= 5 &&
    dist < radius * 0.22
  ) {
    return stickyFacing;
  }

  // Soft sticky hysteresis: stay on the previous facing until the pointer
  // is clearly into a neighbour sector (~±22° instead of ±30°).
  if (stickyFacing != null && stickyFacing >= 0 && stickyFacing <= 5) {
    const stickyCenter = stickyFacing * 60;
    let delta = deg - stickyCenter;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    if (Math.abs(delta) < 38) return stickyFacing;
  }

  return Math.round(deg / 60) % 6;
}
