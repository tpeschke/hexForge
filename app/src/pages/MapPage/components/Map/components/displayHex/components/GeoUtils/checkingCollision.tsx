import { useCallback, useLayoutEffect, useRef, useState } from "react";

export type Point = { x: number; y: number };
type Frame = { cx: number; cy: number; m: DOMMatrix; w: number; h: number };
type AlphaMask = { w: number; h: number; data: Uint8ClampedArray };

const ALPHA_THRESHOLD = 32; // alpha (0-255) that counts as "solid"
const SAMPLE_STEP = 2;      // CSS px between samples on a sprite
const ZERO: Point = { x: 0, y: 0 };

// ---------- One page-wide observer ----------

const listeners = new Set<() => void>();
let observer: MutationObserver | null = null;
let pendingFrame = 0;

function styleWithout(style: string, props: string[]): string {
  return style
    .split(";")
    .map(part => part.trim())
    .filter(part => part && !props.some(prop => part.toLowerCase().startsWith(prop + ":")))
    .sort()
    .join(";");
}

/** Depth writes z-index, and zoom only scales an ancestor. Neither should move sprites. */
function isIgnorableMutation(record: MutationRecord): boolean {
  if (record.type !== "attributes" || record.attributeName !== "style") return false;
  const el = record.target as HTMLElement;
  const next = el.getAttribute("style") ?? "";
  const prev = record.oldValue ?? "";
  if (styleWithout(prev, ["z-index"]) === styleWithout(next, ["z-index"])) return true;
  const map = document.getElementById("map");
  return !!map
    && el.contains(map)
    && styleWithout(prev, ["transform", "transform-origin"]) === styleWithout(next, ["transform", "transform-origin"]);
}

/** Schedules every subscribed check to re-run on the next animation frame. */
function notify(records?: MutationRecord[]) {
  if (records?.length && records.every(isIgnorableMutation)) return;
  if (pendingFrame) return;
  pendingFrame = requestAnimationFrame(() => {
    pendingFrame = 0;
    listeners.forEach(fn => fn());
  });
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  if (!observer) {
    observer = new MutationObserver(notify);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeOldValue: true,
      attributeFilter: ["style", "class", "src"],
    });
  }
  return () => {
    listeners.delete(fn);
    if (listeners.size === 0) {
      observer?.disconnect();
      observer = null;
    }
  };
}

// Every element carrying at least one of the classes, each listed once
function elementsWithAnyClass(classNames: string[]): Element[] {
  const found = new Set<Element>();
  for (const name of classNames) {
    for (const el of Array.from(document.getElementsByClassName(name))) found.add(el);
  }
  return Array.from(found);
}

// ---------- Geometry ----------

const applyLinear = (m: DOMMatrix, x: number, y: number): Point => ({
  x: m.a * x + m.c * y,
  y: m.b * x + m.d * y,
});

const applyInverseLinear = (m: DOMMatrix, x: number, y: number): Point => {
  const det = m.a * m.d - m.b * m.c || 1;
  return { x: (m.d * x - m.c * y) / det, y: (-m.b * x + m.a * y) / det };
};

function project(poly: Point[], ax: number, ay: number): [min: number, max: number] {
  let min = Infinity;
  let max = -Infinity;
  for (const p of poly) {
    const d = p.x * ax + p.y * ay;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return [min, max];
}

// Separating Axis Theorem for convex polygons
function polygonsOverlap(a: Point[], b: Point[]): boolean {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p1 = poly[i];
      const p2 = poly[(i + 1) % poly.length];
      const ax = p2.y - p1.y;
      const ay = p1.x - p2.x;
      const [minA, maxA] = project(a, ax, ay);
      const [minB, maxB] = project(b, ax, ay);
      if (maxA <= minB || maxB <= minA) return false;
    }
  }
  return true;
}

function rectsOverlap(a: DOMRect, b: DOMRect): boolean {
  return !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
}

// All 2D transforms from the element up through its ancestors, combined
function combinedTransform(el: Element): DOMMatrix {
  let m = new DOMMatrix();
  for (let node: Element | null = el; node; node = node.parentElement) {
    const t = getComputedStyle(node).transform;
    if (t && t !== "none") m = new DOMMatrix(t).multiply(m);
  }
  return m;
}

// Center, combined 2D transform, and untransformed size of an element
function getFrame(el: Element): Frame {
  const box = el.getBoundingClientRect();
  const { offsetWidth, offsetHeight } = el as HTMLElement; // undefined on SVG elements
  return {
    cx: box.left + box.width / 2,
    cy: box.top + box.height / 2,
    m: combinedTransform(el),
    w: offsetWidth ?? box.width,
    h: offsetHeight ?? box.height,
  };
}

// Local point (0..w, 0..h) -> screen point
function toScreen(f: Frame, lx: number, ly: number): Point {
  const v = applyLinear(f.m, lx - f.w / 2, ly - f.h / 2);
  return { x: f.cx + v.x, y: f.cy + v.y };
}

// Screen point -> local point (0..w, 0..h). Inverse of toScreen.
function toLocal(f: Frame, sx: number, sy: number): Point {
  const v = applyInverseLinear(f.m, sx - f.cx, sy - f.cy);
  return { x: v.x + f.w / 2, y: v.y + f.h / 2 };
}

function getCorners(el: Element): Point[] {
  if (!(el instanceof HTMLElement)) {
    // SVG: getBoundingClientRect is already in screen space
    const r = el.getBoundingClientRect();
    return [
      { x: r.left, y: r.top },
      { x: r.right, y: r.top },
      { x: r.right, y: r.bottom },
      { x: r.left, y: r.bottom },
    ];
  }
  const f = getFrame(el);
  return [toScreen(f, 0, 0), toScreen(f, f.w, 0), toScreen(f, f.w, f.h), toScreen(f, 0, f.h)];
}

// Runs `test` on a grid of screen points covering the sprite; true as soon as one passes
function anySpritePoint(sprite: Frame, test: (screenPoint: Point) => boolean, step = SAMPLE_STEP): boolean {
  if (!sprite.w || !sprite.h) return false;
  const dx = Math.min(step, sprite.w);
  const dy = Math.min(step, sprite.h);
  for (let ly = 0; ly <= sprite.h; ly += dy) {
    for (let lx = 0; lx <= sprite.w; lx += dx) {
      if (test(toScreen(sprite, lx, ly))) return true;
    }
  }
  return false;
}

type ScreenRect = { left: number; top: number; right: number; bottom: number };
type ScreenSeg = { ax: number; ay: number; bx: number; by: number };
type SvgHitShape = { fill: boolean; inv: DOMMatrix | null; segs: ScreenSeg[]; radius: number };

const STROKE_CLEARANCE = 1.5; // map px of gap kept between a sprite and a path stroke

function shiftedRect(el: Element, shift: Point): ScreenRect {
  const r = el.getBoundingClientRect();
  return {
    left: r.left + shift.x,
    top: r.top + shift.y,
    right: r.right + shift.x,
    bottom: r.bottom + shift.y,
  };
}

function pointRectDistance(px: number, py: number, r: ScreenRect): number {
  const dx = px < r.left ? r.left - px : px > r.right ? px - r.right : 0;
  const dy = py < r.top ? r.top - py : py > r.bottom ? py - r.bottom : 0;
  return Math.hypot(dx, dy);
}

function pointSegmentDistance(px: number, py: number, s: ScreenSeg): number {
  const dx = s.bx - s.ax;
  const dy = s.by - s.ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - s.ax) * dx + (py - s.ay) * dy) / len2));
  return Math.hypot(px - (s.ax + dx * t), py - (s.ay + dy * t));
}

function segmentsIntersect(a: ScreenSeg, b: ScreenSeg): boolean {
  const cross = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) =>
    (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const d1 = cross(a.ax, a.ay, a.bx, a.by, b.ax, b.ay);
  const d2 = cross(a.ax, a.ay, a.bx, a.by, b.bx, b.by);
  const d3 = cross(b.ax, b.ay, b.bx, b.by, a.ax, a.ay);
  const d4 = cross(b.ax, b.ay, b.bx, b.by, a.bx, a.by);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

function segmentHitsRect(s: ScreenSeg, r: ScreenRect): boolean {
  const inside = (x: number, y: number) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  if (inside(s.ax, s.ay) || inside(s.bx, s.by)) return true;
  const edges: ScreenSeg[] = [
    { ax: r.left, ay: r.top, bx: r.right, by: r.top },
    { ax: r.right, ay: r.top, bx: r.right, by: r.bottom },
    { ax: r.right, ay: r.bottom, bx: r.left, by: r.bottom },
    { ax: r.left, ay: r.bottom, bx: r.left, by: r.top },
  ];
  return edges.some(edge => segmentsIntersect(s, edge));
}

function segmentRectDistance(s: ScreenSeg, r: ScreenRect): number {
  if (segmentHitsRect(s, r)) return 0;
  return Math.min(
    pointRectDistance(s.ax, s.ay, r),
    pointRectDistance(s.bx, s.by, r),
    pointSegmentDistance(r.left, r.top, s),
    pointSegmentDistance(r.right, r.top, s),
    pointSegmentDistance(r.right, r.bottom, s),
    pointSegmentDistance(r.left, r.bottom, s),
  );
}

function screenPoint(ctm: DOMMatrix, x: number, y: number): Point {
  const p = new DOMPoint(x, y).matrixTransform(ctm);
  return { x: p.x, y: p.y };
}

// Path geometry in screen space. Dash gaps are ignored so a road is a solid corridor.
function strokeSegments(shape: SVGGeometryElement, ctm: DOMMatrix): ScreenSeg[] {
  const points: Point[] = [];
  if (shape instanceof SVGLineElement) {
    points.push(screenPoint(ctm, shape.x1.baseVal.value, shape.y1.baseVal.value));
    points.push(screenPoint(ctm, shape.x2.baseVal.value, shape.y2.baseVal.value));
  } else if (shape instanceof SVGPolylineElement || shape instanceof SVGPolygonElement) {
    for (const p of Array.from(shape.points)) points.push(screenPoint(ctm, p.x, p.y));
  } else {
    const length = shape.getTotalLength();
    const steps = Math.max(2, Math.ceil(length / 2));
    for (let i = 0; i <= steps; i++) {
      const p = shape.getPointAtLength((i / steps) * length);
      points.push(screenPoint(ctm, p.x, p.y));
    }
  }
  const segs: ScreenSeg[] = [];
  for (let i = 1; i < points.length; i++) {
    segs.push({ ax: points[i - 1].x, ay: points[i - 1].y, bx: points[i].x, by: points[i].y });
  }
  return segs;
}

function svgHitShape(shape: SVGGeometryElement): SvgHitShape | null {
  const ctm = shape.getScreenCTM();
  if (!ctm) return null;
  const style = getComputedStyle(shape);
  const strokeWidth = parseFloat(style.strokeWidth) || 0;
  const scale = Math.hypot(ctm.a, ctm.b) || 1;
  const stroked = style.stroke !== "none" && strokeWidth > 0;
  const strokeOnly = shape instanceof SVGLineElement || shape instanceof SVGPolylineElement;
  const filled = !strokeOnly && style.fill !== "none";
  return {
    fill: filled,
    inv: filled ? ctm.inverse() : null,
    segs: stroked ? strokeSegments(shape, ctm) : [],
    radius: stroked ? (strokeWidth / 2 + STROKE_CLEARANCE) * scale : 0,
  };
}

function spriteHitsSvgShape(
  sprite: Element,
  shape: SVGGeometryElement,
  shift: Point,
  cached?: SvgHitShape | null,
): boolean {
  const hit = cached === undefined ? svgHitShape(shape) : cached;
  if (!hit) return false;
  if (hit.segs.length) {
    const box = shiftedRect(sprite, shift);
    if (hit.segs.some(seg => segmentRectDistance(seg, box) <= hit.radius)) return true;
  }
  if (!hit.fill || !hit.inv) return false;
  const inv = hit.inv;
  return anySpritePoint(getFrame(sprite), p =>
    shape.isPointInFill(new DOMPoint(p.x + shift.x, p.y + shift.y).matrixTransform(inv))
  );
}

function isMountainFoot(sprite: Element): boolean {
  return sprite.classList.contains("overlap-area") && sprite.classList.contains("mountain");
}

function mountainImages(sprite: Element): HTMLImageElement[] {
  return Array.from(sprite.parentElement?.querySelectorAll("img") ?? [])
    .filter((img): img is HTMLImageElement => img instanceof HTMLImageElement);
}

const opaqueSampleCache = new WeakMap<AlphaMask, Point[]>();

// Mask-pixel samples of opaque art. Mountain masks are much larger than the
// sprite on screen, so stride follows the mask size instead of every pixel.
function opaqueSamples(mask: AlphaMask): Point[] {
  const cached = opaqueSampleCache.get(mask);
  if (cached) return cached;
  const samples: Point[] = [];
  const stride = Math.max(2, Math.round(Math.max(mask.w, mask.h) / 48));
  for (let y = 0; y < mask.h; y += stride) {
    for (let x = 0; x < mask.w; x += stride) {
      if (mask.data[y * mask.w + x] >= ALPHA_THRESHOLD) samples.push({ x, y });
    }
  }
  opaqueSampleCache.set(mask, samples);
  return samples;
}

type MountainPaint = { img: HTMLImageElement; mask: AlphaMask | null };

// The foot is the first stacked image. Peaks may cover a path; only the foot has to clear it.
// undefined = the foot image or its pixels are not ready yet
function mountainFootPaintOf(sprite: Element): MountainPaint | undefined {
  const img = mountainImages(sprite)[0];
  if (!img) return undefined;
  const mask = maskOf(img);
  if (mask === undefined) return undefined;
  return { img, mask };
}

function shiftedRectOf(el: Element, shift: Point): ScreenRect {
  const r = el.getBoundingClientRect();
  return {
    left: r.left + shift.x,
    top: r.top + shift.y,
    right: r.right + shift.x,
    bottom: r.bottom + shift.y,
  };
}

function rectsSeparated(box: ScreenRect, other: DOMRect, pad: number): boolean {
  return box.right <= other.left - pad
    || box.left >= other.right + pad
    || box.bottom <= other.top - pad
    || box.top >= other.bottom + pad;
}

function mountainHitsSvg(
  paint: MountainPaint,
  shape: SVGGeometryElement,
  shift: Point,
  hit: SvgHitShape,
): boolean {
  const { img, mask } = paint;
  const shapeBox = shape.getBoundingClientRect();
  const box = shiftedRectOf(img, shift);
  if (rectsSeparated(box, shapeBox, hit.radius || 1)) return false;
  if (!mask) {
    // Pixels unreadable: keep the foot image box off the stroke.
    return hit.segs.some(seg => segmentRectDistance(seg, box) <= (hit.radius || 1));
  }
  const frame = getFrame(img);
  frame.cx += shift.x;
  frame.cy += shift.y;
  if (!frame.w || !frame.h) return false;
  // Samples are spaced across the mask. A thin foot can cross a stroke between
  // two samples, so the hit radius includes that gap.
  const stride = Math.max(2, Math.round(Math.max(mask.w, mask.h) / 48));
  const spacing = Math.hypot((stride / mask.w) * frame.w, (stride / mask.h) * frame.h);
  const reach = hit.radius + spacing;
  for (const sample of opaqueSamples(mask)) {
    const p = toScreen(frame, ((sample.x + 0.5) / mask.w) * frame.w, ((sample.y + 0.5) / mask.h) * frame.h);
    if (hit.segs.some(seg => pointSegmentDistance(p.x, p.y, seg) <= reach)) return true;
    if (
      hit.fill && hit.inv &&
      p.x >= shapeBox.left && p.x <= shapeBox.right &&
      p.y >= shapeBox.top && p.y <= shapeBox.bottom &&
      shape.isPointInFill(new DOMPoint(p.x, p.y).matrixTransform(hit.inv))
    ) return true;
  }
  return false;
}

function mountainHitsBridge(paint: MountainPaint, bridge: Element, shift: Point): boolean {
  return !rectsSeparated(shiftedRectOf(paint.img, shift), bridge.getBoundingClientRect(), 1);
}

/**
 * Cheap reject before the stroke test. A line or polyline bbox often excludes
 * the stroke, so a foot sitting on the painted road can miss a raw box overlap.
 */
function svgMayOverlap(sprite: Element, shape: SVGGeometryElement, shift: Point, hit: SvgHitShape): boolean {
  if (hit.segs.length) {
    const box = shiftedRect(sprite, shift);
    const shapeBox = shape.getBoundingClientRect();
    const pad = hit.radius;
    const separated =
      box.right <= shapeBox.left - pad ||
      box.left >= shapeBox.right + pad ||
      box.bottom <= shapeBox.top - pad ||
      box.top >= shapeBox.bottom + pad;
    if (!separated) return true;
    if (!hit.fill) return false;
  }
  return elementsOverlap(sprite, shape, shift);
}

// `shift` tests `a` as if it were moved by that many screen px
function elementsOverlap(a: Element, b: Element, shift: Point = ZERO): boolean {
  const ra = a.getBoundingClientRect();
  const shifted = new DOMRect(ra.x + shift.x, ra.y + shift.y, ra.width, ra.height);
  if (!rectsOverlap(shifted, b.getBoundingClientRect())) return false;
  const ca = getCorners(a).map(p => ({ x: p.x + shift.x, y: p.y + shift.y }));
  return polygonsOverlap(ca, getCorners(b));
}

// ---------- Alpha masks ----------

function readAlpha(ctx: CanvasRenderingContext2D, w: number, h: number): AlphaMask {
  const rgba = ctx.getImageData(0, 0, w, h).data;
  const data = new Uint8ClampedArray(w * h);
  for (let i = 0; i < data.length; i++) data[i] = rgba[i * 4 + 3];
  return { w, h, data };
}

// Masks of image files. null = unreadable (CORS, load error), so callers use the box test.
const imageMasks = new Map<string, AlphaMask | null>();
const loadingMasks = new Set<string>();

function loadImageMask(src: string): Promise<AlphaMask | null> {
  return new Promise(resolve => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const c = document.createElement("canvas");
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const ctx = c.getContext("2d", { willReadFrequently: true })!;
        ctx.drawImage(img, 0, 0);
        resolve(readAlpha(ctx, c.width, c.height));
      } catch {
        console.warn(`useOverlapsClasses: can't read pixels of ${src} (CORS). Falling back to box test.`);
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

// undefined = still loading, null = unreadable (use box test)
function getImageMask(src: string): AlphaMask | null | undefined {
  if (imageMasks.has(src)) return imageMasks.get(src);
  if (!loadingMasks.has(src)) {
    loadingMasks.add(src);
    loadImageMask(src).then(mask => {
      imageMasks.set(src, mask);
      loadingMasks.delete(src);
      notify(); // re-run every check now that the pixels are known
    });
  }
  return undefined;
}

// The image an element displays: <img src> or CSS background-image
function maskSrcOf(el: Element): string | null {
  if (el instanceof HTMLImageElement) return el.currentSrc || el.src || null;
  const bg = getComputedStyle(el).backgroundImage;
  const m = bg && bg.match(/url\(["']?(.*?)["']?\)/);
  return m ? m[1] : null;
}

// <canvas> masks are read live from the canvas
const canvasMasks = new WeakMap<HTMLCanvasElement, AlphaMask>();

/**
 * Call after you (re)paint a canvas that other objects collide with, so the
 * collision and depth code re-reads its pixels.
 */
export function invalidateCanvasMask(canvas: HTMLCanvasElement) {
  canvasMasks.delete(canvas);
  notify();
}

function canvasMaskOf(canvas: HTMLCanvasElement): AlphaMask | null {
  const cached = canvasMasks.get(canvas);
  if (cached && cached.w === canvas.width && cached.h === canvas.height) return cached;
  if (!canvas.width || !canvas.height) return null;
  try {
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const mask = readAlpha(ctx, canvas.width, canvas.height);
    if (mask.data.some(a => a)) canvasMasks.set(canvas, mask); // a still-blank canvas isn't painted yet; don't keep it
    return mask;
  } catch {
    return null; // tainted canvas: fall back to the box test
  }
}

// Does this element show pixels we can read (an image, background image or canvas)?
function hasPixels(el: Element): boolean {
  return el instanceof HTMLCanvasElement || !!maskSrcOf(el);
}

// undefined = still loading, null = nothing readable (use box test)
function maskOf(el: Element): AlphaMask | null | undefined {
  if (el instanceof HTMLCanvasElement) return canvasMaskOf(el);
  const src = maskSrcOf(el);
  return src ? getImageMask(src) : null;
}

// Does any part of the sprite sit on an opaque pixel of the target?
// Assumes the image is stretched to fill the target element (no object-fit: contain/cover).
function spriteOnOpaquePixels(sprite: Element, target: Element, mask: AlphaMask, shift: Point = ZERO): boolean {
  const s = getFrame(sprite);
  s.cx += shift.x;
  s.cy += shift.y;
  const t = getFrame(target);
  if (!t.w || !t.h) return false;

  return anySpritePoint(s, p => {
    const q = toLocal(t, p.x, p.y);
    if (q.x < 0 || q.y < 0 || q.x >= t.w || q.y >= t.h) return false;
    const ix = Math.min(mask.w - 1, Math.floor((q.x / t.w) * mask.w));
    const iy = Math.min(mask.h - 1, Math.floor((q.y / t.h) * mask.h));
    return mask.data[iy * mask.w + ix] >= ALPHA_THRESHOLD;
  });
}

// ---------- Overlap hook ----------

export type OffsetOptions = {
  /**
   * The element you will move to clear the collision. Its position is
   * what the returned offset is added to (as `left`/`top`).
   * Defaults to the ref element's parent.
   */
  moveTarget?: (node: HTMLElement) => HTMLElement | null;
  /** Farthest to search, in the moved element's parent px. Default 60. */
  maxDistance?: number;
  /** Search resolution in the moved element's parent px. Default 2. */
  step?: number;
};

// 16 directions, starting straight down the screen
const SEARCH_DIRECTIONS: Point[] = Array.from({ length: 16 }, (_, i) => {
  const t = Math.PI / 2 + (i * 2 * Math.PI) / 16;
  return { x: Math.cos(t), y: Math.sin(t) };
});

// The matrix of the space `el`'s left/top live in (its parent's)
const parentMatrix = (el: HTMLElement): DOMMatrix | null =>
  el.parentElement ? combinedTransform(el.parentElement) : null;

// `el`'s left/top space -> screen-space delta
function parentSpaceToScreenDelta(el: HTMLElement, lx: number, ly: number): Point {
  const m = parentMatrix(el);
  return m ? applyLinear(m, lx, ly) : { x: lx, y: ly };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

const samePoint = (a: Point | null, b: Point | null) =>
  a === b || (!!a && !!b && a.x === b.x && a.y === b.y);

/**
 * Returns [ref, overlaps, ready, offset].
 * `overlaps` is true when the element sits on an opaque pixel of any element
 * carrying at least one of `classNames`.
 * `ready` is false until every relevant image has loaded; don't trust `overlaps` before then.
 *
 * `offset` is how far the object must move to stop colliding, in the coordinate
 * space of `left`/`top` for the moved element:
 * - `{x: 0, y: 0}` when nothing collides, or when `options` is not passed
 * - the nearest collision-free offset when it collides
 * - `null` when `options` is passed and no free spot exists within `maxDistance`
 *   (the caller can hide the object)
 *
 * Add the offset to the object's position. The hook accounts for the offset you
 * have applied, so `overlaps` and `offset` describe the object's natural spot and
 * don't flip back and forth once you've moved it.
 */
export function useOverlapsClasses<T extends HTMLElement = HTMLDivElement>(
  classNames: string[],
  options?: OffsetOptions
): [(node: T | null) => void, boolean, boolean, Point | null] {
  const [node, setNode] = useState<T | null>(null);
  const [state, setState] = useState<{ overlaps: boolean; ready: boolean; offset: Point | null }>(
    { overlaps: false, ready: false, offset: ZERO }
  );

  // A new array arrives on every render, so key the effect on its contents.
  // Class names can't contain whitespace, so a space-joined key is unambiguous.
  const key = classNames.filter(Boolean).join(" ");

  const findOffset = !!options;
  const maxDistance = options?.maxDistance ?? 60;
  const step = Math.max(0.5, options?.step ?? 2);
  const moveTargetRef = useRef(options?.moveTarget);
  moveTargetRef.current = options?.moveTarget;

  // The offset the caller has actually put on screen (committed with the last render)
  const committedRef = useRef<Point>(ZERO);
  useLayoutEffect(() => {
    committedRef.current = state.offset ?? ZERO;
  }, [state.offset]);

  useLayoutEffect(() => {
    if (!node || !key) return;
    const names = key.split(" ");

    const check = () => {
      const targets = elementsWithAnyClass(names).filter(el => el !== node && !el.contains(node));
      const mover = findOffset ? (moveTargetRef.current?.(node) ?? node.parentElement) : null;
      const svgCache = new Map<SVGGeometryElement, SvgHitShape | null>();

      // Where the offset we returned earlier has the object sitting now
      const applied = mover
        ? parentSpaceToScreenDelta(mover, committedRef.current.x, committedRef.current.y)
        : ZERO;

      // true / false, or undefined while a needed image is still loading
      const collidesAt = (shift: Point): boolean | undefined => {
        let loading = false;
        const mountain = isMountainFoot(node);
        const paint = mountain ? mountainFootPaintOf(node) : null;
        if (mountain && paint === undefined && targets.some(el =>
          el instanceof SVGGeometryElement || el.classList.contains("path-bridge")
        )) return undefined;

        for (const el of targets) {
          if (mountain && paint && el.classList.contains("path-bridge")) {
            if (mountainHitsBridge(paint, el, shift)) return true;
            continue;
          }
          if (el instanceof SVGGeometryElement) {
            let hit = svgCache.get(el);
            if (hit === undefined) {
              hit = svgHitShape(el);
              svgCache.set(el, hit);
            }
            if (!hit) continue;
            if (mountain && paint) {
              if (mountainHitsSvg(paint, el, shift, hit)) return true;
              continue;
            }
            if (!svgMayOverlap(node, el, shift, hit)) continue;
            if (spriteHitsSvgShape(node, el, shift, hit)) return true;
            continue;
          }
          if (!elementsOverlap(node, el, shift)) continue;
          const mask = maskOf(el);
          if (mask === undefined) { loading = true; continue; } // notify() re-runs us
          if (mask === null || spriteOnOpaquePixels(node, el, mask, shift)) return true; // null: box test is all we have
        }
        return loading ? undefined : false;
      };

      // Nearest collision-free offset from the natural spot, or null if none (or images still loading).
      // Search in parent px so zooming the map does not change how far a sprite may move.
      const searchFreeOffset = (movable: HTMLElement): Point | null | undefined => {
        for (let r = step; r <= maxDistance; r += step) {
          for (const dir of SEARCH_DIRECTIONS) {
            const local = { x: dir.x * r, y: dir.y * r };
            const screen = parentSpaceToScreenDelta(movable, local.x, local.y);
            const free = collidesAt({ x: screen.x - applied.x, y: screen.y - applied.y });
            if (free === undefined) return undefined;
            if (free) continue;
            return { x: round2(local.x), y: round2(local.y) };
          }
        }
        return null;
      };

      // Test the object where it would naturally be, without our own offset
      const atNatural = collidesAt({ x: -applied.x, y: -applied.y });
      const overlaps = atNatural === true;
      const searched = overlaps && mover ? searchFreeOffset(mover) : ZERO;
      const ready = atNatural !== undefined && searched !== undefined;
      const offset = searched === undefined ? ZERO : searched;

      setState(s =>
        s.overlaps === overlaps && s.ready === ready && samePoint(s.offset, offset)
          ? s
          : { overlaps, ready, offset }
      );
    };

    check();
    const unsubscribe = subscribe(check);
    const ro = new ResizeObserver(check);
    ro.observe(node);
    return () => { unsubscribe(); ro.disconnect(); };
  }, [node, key, findOffset, maxDistance, step]);

  return [setNode, state.overlaps, state.ready, state.offset];
}

// ---------- Placement (collision-free position + visibility) ----------

export type Range = { min: number; max: number };
export type Bounds = { x?: Range; y?: Range };

/** Map-wide limits (exclusive) on where an object may be shown. */
export const MAP_BOUNDS: Bounds = {
  x: { min: 27, max: 98 },
  y: { min: 12, max: 74 },
};

const inRange = (v: number, r?: Range) => !r || (v > r.min && v < r.max);

export type PlacementOptions = OffsetOptions & {
  /** Natural position, in the same units as the moved element's left/top. */
  left: number;
  top: number;
  /** Overrides MAP_BOUNDS for this object. */
  bounds?: Bounds;
};

/**
 * Wraps useOverlapsClasses: finds a collision-free spot near (left, top) and
 * decides whether the object should be shown there. Passing options always
 * turns on the offset search, so `visible` is false when no free spot exists
 * within `maxDistance`.
 */
export function usePlacement<T extends HTMLElement = HTMLDivElement>(
  classNames: string[],
  { left, top, bounds = MAP_BOUNDS, ...offsetOptions }: PlacementOptions
) {
  const [ref, overlaps, ready, offset] = useOverlapsClasses<T>(classNames, offsetOptions);

  const x = left + (offset?.x ?? 0);
  const y = top + (offset?.y ?? 0);
  const visible = ready && offset !== null && inRange(x, bounds.x) && inRange(y, bounds.y);

  return { ref, left: x, top: y, visible, overlaps, ready, offset };
}

/**
 * usePlacement with this map's obstacles: water, plus the landmarks and paths
 * of the object's own hex and its neighbors.
 *
 * Water overlaps hide immediately (no nudge) so island scatter can place
 * freely and drop anything that lands in the lake. Landmarks/paths still
 * search for a free offset as before.
 */
export function useHexPlacement<T extends HTMLElement = HTMLDivElement>(
  hexIndex: number,
  neighbors: number[],
  options: PlacementOptions & {
    /** Mountains are wide enough to cover a path outside the neighboring hexes. */
    allPaths?: boolean;
  }
) {
  const { allPaths, ...placement } = options;
  const landmarkClasses = [
    ...[hexIndex, ...neighbors].map(h => `hex-${h}-landmark`),
    ...(allPaths
      ? ["path-straight", "path-polyline", "path-hinge", "path-junction", "path-bridge"]
      : [hexIndex, ...neighbors].map(h => `hex-path-${h}`)),
  ];
  const amongDecor = usePlacement<T>(landmarkClasses, placement);
  // Hide-only water test (maxDistance 0): no shore-nudging back into clumps.
  const [waterRef, waterOverlaps, waterReady, waterOffset] = useOverlapsClasses<T>(
    ["hex-water"],
    { maxDistance: 0 }
  );

  // Stable callback — a new inline ref each render would remount collision effects.
  const ref = useCallback(
    (node: T | null) => {
      amongDecor.ref(node);
      waterRef(node);
    },
    [amongDecor.ref, waterRef]
  );

  const clearOfWater = waterReady && waterOffset !== null;

  return {
    ref,
    left: amongDecor.left,
    top: amongDecor.top,
    visible: amongDecor.visible && clearOfWater,
    overlaps: amongDecor.overlaps || waterOverlaps,
    ready: amongDecor.ready && waterReady,
    offset: amongDecor.offset,
  };
}

// ---------- Depth sorting (z-index) ----------

export type DepthOptions = {
  /** Class of the base div marking an object's feet. */
  anchorClass?: string;
  /**
   * The map element. Depth is measured in its local coordinates, so values stay
   * the same while the map is panned or zoomed, and match across every hex.
   * A CSS selector or an element; falls back to the page if not found.
   */
  root?: string | Element;
  /** Added to every z-index, to keep objects above the map's own layers. */
  base?: number;
};

// Bottom-center of the element on screen (its "feet"), rotation included
function footOf(el: Element): Point {
  const c = getCorners(el);
  return {
    x: (c[0].x + c[1].x + c[2].x + c[3].x) / 4,
    y: Math.max(c[0].y, c[1].y, c[2].y, c[3].y),
  };
}

// Per column of the image: fraction (0..1) down where its lowest visible pixel ends, or -1 if empty
const columnBottomCache = new WeakMap<AlphaMask, Float32Array>();
function columnBottoms(mask: AlphaMask): Float32Array {
  let cols = columnBottomCache.get(mask);
  if (!cols) {
    cols = new Float32Array(mask.w).fill(-1);
    for (let x = 0; x < mask.w; x++) {
      for (let y = mask.h - 1; y >= 0; y--) {
        if (mask.data[y * mask.w + x] >= ALPHA_THRESHOLD) { cols[x] = (y + 1) / mask.h; break; }
      }
    }
    columnBottomCache.set(mask, cols);
  }
  return cols;
}

// Fraction (0..1) down the image where its lowest visible pixel row ends (1 if fully transparent)
function opaqueBottomFraction(mask: AlphaMask): number {
  let lowest = 0;
  for (const bottom of columnBottoms(mask)) if (bottom > lowest) lowest = bottom;
  return lowest || 1;
}

// What actually shows on screen for an object: itself if it's an image, else its first <img>
function pictureOf(el: Element): Element {
  return hasPixels(el) ? el : el.querySelector("img") ?? el;
}

/**
 * Feet of an object with no base div: bottom-center of the lowest visible pixel
 * row of its image, so transparent padding below the art is ignored.
 * Falls back to the box bottom while the image loads (it re-runs once loaded)
 * or if its pixels can't be read.
 * Assumes the image fills its element (no object-fit letterboxing).
 */
function visibleFootOf(el: Element): Point {
  const pic = pictureOf(el);
  const mask = maskOf(pic);
  if (!mask) return footOf(pic);
  const f = getFrame(pic);
  const y = opaqueBottomFraction(mask) * f.h;
  const a = toScreen(f, 0, y);
  const b = toScreen(f, f.w, y);
  return { x: (a.x + b.x) / 2, y: Math.max(a.y, b.y) };
}

type DepthObject = { el: HTMLElement; anchor: Element | null };

/**
 * Turns the matched elements into objects to sort:
 * - a matched base div (carries `anchorClass`) stands for its parent, the
 *   positioned wrapper; the base div is that object's feet
 * - any other matched element is the object itself, with feet from a
 *   descendant base div if it has one
 * Each object appears once.
 */
function resolveObjects(matched: Element[], anchorClass: string): DepthObject[] {
  const byEl = new Map<HTMLElement, DepthObject>();
  for (const m of matched) {
    const isAnchor = m.classList.contains(anchorClass);
    const el = isAnchor ? m.parentElement : m;
    if (!(el instanceof HTMLElement) || byEl.has(el)) continue;
    byEl.set(el, { el, anchor: isAnchor ? m : el.getElementsByClassName(anchorClass)[0] ?? null });
  }
  return Array.from(byEl.values());
}

function resolveRoot(root: string | Element | undefined): Element {
  if (root instanceof Element) return root;
  return (root && document.querySelector(root)) || document.documentElement;
}

/**
 * The element whose z-index actually orders this object on the map. z-index does
 * nothing on a static element, so if the class sits on e.g. an <img> inside a
 * positioned wrapper, the wrapper is the one to set.
 */
function layerOf(el: HTMLElement, root: Element): HTMLElement {
  for (let n: HTMLElement | null = el; n && n !== root; n = n.parentElement) {
    if (getComputedStyle(n).position !== "static") return n;
  }
  return el;
}

type DepthInfo = {
  target: HTMLElement;
  rect: DOMRect;                         // on-screen box of the visible picture
  baseZ: number;                         // z from the object's lowest point
  footX: number;                         // screen x of the lowest point of the hit shape
  footY: number;                         // map-space y of that point
  groundAt: (screenX: number) => number; // map-space y of the object's ground at this screen x
};

// Screen points along the bottom of the hit shape ([] if it has no readable shape)
function hitShapePoints(anchor: Element): Point[] {
  const selector = "canvas, img, path, polygon, polyline, circle, ellipse, rect";
  const el = anchor.matches(selector) || maskSrcOf(anchor)
    ? anchor
    : anchor.querySelector(selector) ?? anchor;

  if (el instanceof SVGGeometryElement) {
    const ctm = el.getScreenCTM();
    if (!ctm) return [];
    const length = el.getTotalLength();
    return Array.from({ length: 401 }, (_, i) => {
      const p = el.getPointAtLength((i / 400) * length).matrixTransform(ctm);
      return { x: p.x, y: p.y };
    });
  }

  const mask = maskOf(el);
  if (!mask) return [];
  const f = getFrame(el);
  const points: Point[] = [];
  columnBottoms(mask).forEach((bottom, ix) => {
    if (bottom >= 0) points.push(toScreen(f, ((ix + 0.5) / mask.w) * f.w, bottom * f.h));
  });
  return points;
}

function depthInfo(obj: DepthObject, rootEl: Element, rootFrame: Frame, base: number): DepthInfo {
  const { el, anchor } = obj;
  const pic = pictureOf(el);
  const toMapY = (p: Point) => toLocal(rootFrame, p.x, p.y).y;

  // With a hit area, use only its shape. Without one, use the picture.
  const points = hitShapePoints(anchor ?? pic).map(p => ({ x: p.x, y: toMapY(p) }));

  let footX: number;
  let footY: number;
  let groundAt: (screenX: number) => number;

  if (points.length) {
    footY = points.reduce((max, p) => Math.max(max, p.y), -Infinity);
    const lowest = points.filter(p => p.y >= footY - 1);
    footX = lowest.reduce((sum, p) => sum + p.x, 0) / lowest.length;

    // Bottom edge of the shape at this x (nearest edge if x is outside it)
    groundAt = x => {
      const nearest = points.reduce((d, p) => Math.min(d, Math.abs(p.x - x)), Infinity);
      return points.reduce(
        (max, p) => (Math.abs(p.x - x) <= nearest + 2 ? Math.max(max, p.y) : max),
        -Infinity
      );
    };
  } else {
    const foot = anchor ? footOf(anchor) : visibleFootOf(el);
    footX = foot.x;
    footY = toMapY(foot);
    groundAt = () => footY;
  }

  return {
    target: layerOf(el, rootEl),
    rect: pic.getBoundingClientRect(),
    baseZ: depthZIndex(footY, base),
    footX,
    footY,
    groundAt,
  };
}

// Why an element would trap its children's z-indexes inside it, or null
function stackingContextReason(el: Element): string | null {
  const cs = getComputedStyle(el);
  const parentDisplay = el.parentElement ? getComputedStyle(el.parentElement).display : "";
  const flexOrGridChild = /flex|grid/.test(parentDisplay);
  if (cs.zIndex !== "auto" && (cs.position !== "static" || flexOrGridChild)) return `z-index: ${cs.zIndex}`;
  if (cs.transform !== "none") return `transform: ${cs.transform}`;
  if (cs.filter !== "none") return `filter: ${cs.filter}`;
  if (parseFloat(cs.opacity) < 1) return `opacity: ${cs.opacity}`;
  if (cs.isolation === "isolate") return "isolation: isolate";
  if (cs.mixBlendMode !== "normal") return `mix-blend-mode: ${cs.mixBlendMode}`;
  if (/transform|opacity|filter|z-index/.test(cs.willChange)) return `will-change: ${cs.willChange}`;
  if (/paint|layout|strict|content/.test(cs.contain)) return `contain: ${cs.contain}`;
  if (cs.position === "fixed" || cs.position === "sticky") return `position: ${cs.position}`;
  return null;
}

const warned = new WeakSet<Element>();

/**
 * Logs once per container that keeps an object from being compared with the
 * rest of the map (e.g. a landmark wrapper or hex div with its own z-index).
 */
function warnIfTrapped(target: Element, root: Element) {
  for (let n = target.parentElement; n && n !== root; n = n.parentElement) {
    const reason = stackingContextReason(n);
    if (reason && !warned.has(n)) {
      warned.add(n);
      console.warn(
        `useDepthZIndex: this container has "${reason}", so objects inside it can only ` +
        `be layered against each other, not against the rest of the map.`,
        n
      );
    }
  }
}

/**
 * Sets each object's z-index so that whichever object stands lower on the map
 * draws on top.
 *
 * Each object starts from a z-index equal to how far down the map the lowest
 * point of its hit shape is, which keeps hexes consistent with each other. Then
 * every pair of overlapping objects is compared where the narrower one stands:
 * its lowest point against the wider one's hit shape at that x. Objects without
 * a hit area use the visible pixels of their image instead.
 * z-indexes are only ever raised from the starting value to satisfy those pairs.
 *
 * If the matched element isn't positioned, its nearest positioned ancestor gets
 * the z-index. Containers between the object and the map must NOT create
 * stacking contexts; any that do are logged to the console once.
 */
export function applyDepthZIndex(classNames: string[], options: DepthOptions = {}) {
  const { anchorClass = "overlap-area", root, base = 1 } = options;
  const rootEl = resolveRoot(root);
  const rootFrame = getFrame(rootEl);

  const objects = resolveObjects(elementsWithAnyClass(classNames), anchorClass);
  objects.sort((a, b) =>
    a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1
  );
  const info = objects.map(o => depthInfo(o, rootEl, rootFrame, base));
  const n = info.length;

  // behind[i] = objects that must draw under i
  const behind: number[][] = info.map(() => []);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (!rectsOverlap(info[i].rect, info[j].rect)) continue;

      // Compare where the narrower object stands
      const [s, l] = info[i].rect.width <= info[j].rect.width ? [i, j] : [j, i];
      const small = info[s];
      const large = info[l];
      const largeGround = large.groundAt(small.footX);

      // Ties fall back to the starting z, then DOM order (later = on top)
      const smallInFront =
        small.footY !== largeGround ? small.footY > largeGround :
        small.baseZ !== large.baseZ ? small.baseZ > large.baseZ :
        s > l;

      if (smallInFront) behind[s].push(l); else behind[l].push(s);
    }
  }

  // Assign in dependency order, lowest starting z first, raising only as needed
  const z = info.map(d => d.baseZ);
  const done = new Array<boolean>(n).fill(false);
  const lowestStart = (ids: number[]) =>
    ids.reduce((best, i) => (info[i].baseZ < info[best].baseZ ? i : best));

  for (let count = 0; count < n; count++) {
    const pending = info.map((_, i) => i).filter(i => !done[i]);
    const unblocked = pending.filter(i => behind[i].every(k => done[k]));
    // With a cycle (rare, odd shapes) nothing is unblocked: place the lowest remaining and carry on
    const pick = lowestStart(unblocked.length ? unblocked : pending);

    for (const k of behind[pick]) if (done[k]) z[pick] = Math.max(z[pick], z[k] + 1);
    done[pick] = true;
  }

  info.forEach((d, i) => {
    const value = String(z[i]);
    if (d.target.style.zIndex !== value) d.target.style.zIndex = value; // skip no-op writes so the observer settles
    warnIfTrapped(d.target, rootEl);
  });
}

/**
 * Keeps z-indexes up to date whenever anything on the page moves or changes.
 * Call it once per group of objects (e.g. once per hex, or once for the whole map).
 */
export function useDepthZIndex(classNames: string[], options: DepthOptions = {}) {
  const key = classNames.filter(Boolean).join(" ");
  const optionsRef = useRef(options);
  optionsRef.current = options;

  useLayoutEffect(() => {
    if (!key) return;
    const names = key.split(" ");
    const run = () => applyDepthZIndex(names, optionsRef.current);
    run();
    return subscribe(run);
  }, [key]);
}

/**
 * Pure version for when you already know positions in React: the z-index for
 * an object whose feet sit `bottomY` px down the map.
 */
export function depthZIndex(bottomY: number, base = 1): number {
  return Math.max(0, Math.round(bottomY + base));
}