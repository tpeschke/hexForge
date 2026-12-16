/**
 * Facing index (0 = up, then clockwise) from a pointer position inside a hex.
 * Same order as path connections / hexEdgeNeighborIndices.
 */
export default function facingFromPointer(
  clientX: number,
  clientY: number,
  hexEl: HTMLElement
): number {
  const rect = hexEl.getBoundingClientRect();
  const dx = clientX - (rect.left + rect.width / 2);
  const dy = clientY - (rect.top + rect.height / 2);
  // atan2(x, -y): 0 at up, increasing clockwise in screen coords.
  let deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
  if (deg < 0) deg += 360;
  return Math.round(deg / 60) % 6;
}
