import { useLayoutEffect, useRef, useState } from "react";

export type Point = { x: number; y: number };
type Frame = { cx: number; cy: number; m: DOMMatrix; w: number; h: number };
type AlphaMask = { w: number; h: number; data: Uint8ClampedArray };

// ---------- Geometry ----------

// Separating Axis Theorem for convex polygons
function polygonsOverlap(a: Point[], b: Point[]): boolean {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p1 = poly[i];
      const p2 = poly[(i + 1) % poly.length];
      const ax = p2.y - p1.y;
      const ay = p1.x - p2.x;
      let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
      for (const p of a) { const d = p.x * ax + p.y * ay; minA = Math.min(minA, d); maxA = Math.max(maxA, d); }
      for (const p of b) { const d = p.x * ax + p.y * ay; minB = Math.min(minB, d); maxB = Math.max(maxB, d); }
      if (maxA <= minB || maxB <= minA) return false;
    }
  }
  return true;
}

function rectsOverlap(a: DOMRect, b: DOMRect): boolean {
  return !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
}

// Center, combined 2D transform, and untransformed size of an element
function getFrame(el: Element): Frame {
  const box = el.getBoundingClientRect();
  let m = new DOMMatrix();
  for (let node: Element | null = el; node; node = node.parentElement) {
    const t = getComputedStyle(node).transform;
    if (t && t !== "none") m = new DOMMatrix(t).multiply(m);
  }
  const html = el as HTMLElement;
  return {
    cx: box.left + box.width / 2,
    cy: box.top + box.height / 2,
    m,
    w: html.offsetWidth ?? box.width,
    h: html.offsetHeight ?? box.height,
  };
}

// Local point (0..w, 0..h) -> screen point
function toScreen(f: Frame, lx: number, ly: number): Point {
  const x = lx - f.w / 2;
  const y = ly - f.h / 2;
  return { x: f.cx + f.m.a * x + f.m.c * y, y: f.cy + f.m.b * x + f.m.d * y };
}

// Screen point -> local point (0..w, 0..h). Inverse of toScreen.
function toLocal(f: Frame, sx: number, sy: number): Point {
  const { a, b, c, d } = f.m;
  const det = a * d - b * c || 1;
  const dx = sx - f.cx;
  const dy = sy - f.cy;
  return {
    x: (d * dx - c * dy) / det + f.w / 2,
    y: (-b * dx + a * dy) / det + f.h / 2,
  };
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

function spriteHitsSvgShape(sprite: Element, shape: SVGGeometryElement, shift: Point, step = 2): boolean {
  const svg = shape.ownerSVGElement;
  const ctm = shape.getScreenCTM();
  if (!svg || !ctm) return false;
  const inv = ctm.inverse();
  const s = getFrame(sprite);
  for (let ly = 0; ly <= s.h; ly += Math.min(step, s.h)) {
    for (let lx = 0; lx <= s.w; lx += Math.min(step, s.w)) {
      const p = toScreen(s, lx, ly);
      const pt = new DOMPoint(p.x + shift.x, p.y + shift.y).matrixTransform(inv);
      if (shape.isPointInFill(pt)) return true;
    }
  }
  return false;
}

// `shift` tests `a` as if it were moved by that many screen px
function elementsOverlap(a: Element, b: Element, shift: Point = { x: 0, y: 0 }): boolean {
  const ra = a.getBoundingClientRect();
  const shifted = new DOMRect(ra.x + shift.x, ra.y + shift.y, ra.width, ra.height);
  if (!rectsOverlap(shifted, b.getBoundingClientRect())) return false;
  const ca = getCorners(a).map(p => ({ x: p.x + shift.x, y: p.y + shift.y }));
  return polygonsOverlap(ca, getCorners(b));
}

// ---------- Alpha masks of the TARGET images (the magenta PNGs) ----------

const maskCache = new Map<string, Promise<AlphaMask | null>>();
const resolvedMasks = new Map<string, AlphaMask | null>();

function loadMask(src: string): Promise<AlphaMask | null> {
  let p = maskCache.get(src);
  if (!p) {
    p = new Promise<AlphaMask | null>(resolve => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        try {
          const c = document.createElement("canvas");
          c.width = img.naturalWidth;
          c.height = img.naturalHeight;
          const ctx = c.getContext("2d", { willReadFrequently: true })!;
          ctx.drawImage(img, 0, 0);
          const rgba = ctx.getImageData(0, 0, c.width, c.height).data;
          const alpha = new Uint8ClampedArray(c.width * c.height);
          for (let i = 0; i < alpha.length; i++) alpha[i] = rgba[i * 4 + 3];
          resolve({ w: c.width, h: c.height, data: alpha });
        } catch {
          console.warn(`useOverlapsClass: can't read pixels of ${src} (CORS). Falling back to box test.`);
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = src;
    });
    p.then(m => { resolvedMasks.set(src, m); notify(); }); // re-run every check once loaded
    maskCache.set(src, p);
  }
  return p;
}

// undefined = still loading, null = unreadable (use box test)
function getMaskSync(src: string): AlphaMask | null | undefined {
  if (resolvedMasks.has(src)) return resolvedMasks.get(src);
  loadMask(src);
  return undefined;
}

// The image a target element displays: <img src> or CSS background-image
function maskSrcOf(el: Element): string | null {
  if (el instanceof HTMLImageElement) return el.currentSrc || el.src || null;
  const bg = getComputedStyle(el).backgroundImage;
  const m = bg && bg.match(/url\(["']?(.*?)["']?\)/);
  return m ? m[1] : null;
}

// ---------- Alpha masks of <canvas> targets (read live from the canvas) ----------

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
    const rgba = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const alpha = new Uint8ClampedArray(canvas.width * canvas.height);
    let any = false;
    for (let i = 0; i < alpha.length; i++) {
      const a = rgba[i * 4 + 3];
      alpha[i] = a;
      if (a) any = true;
    }
    const mask = { w: canvas.width, h: canvas.height, data: alpha };
    if (any) canvasMasks.set(canvas, mask); // a still-blank canvas isn't painted yet; don't keep it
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
  return src ? getMaskSync(src) : null;
}

// Does any part of the sprite sit on an opaque pixel of the target image?
// Assumes the image is stretched to fill the target element (no object-fit: contain/cover).
function spriteOnOpaquePixels(
  sprite: Element,
  target: Element,
  mask: AlphaMask,
  step = 2,       // CSS px between samples on the sprite
  threshold = 32, // alpha 0-255 that counts as "solid"
  shift?: Point   // screen px to test the sprite at, instead of where it is
): boolean {
  const s0 = getFrame(sprite);
  const s = shift ? { ...s0, cx: s0.cx + shift.x, cy: s0.cy + shift.y } : s0;
  const t = getFrame(target);
  if (!s.w || !s.h || !t.w || !t.h) return false;

  const sample = (lx: number, ly: number) => {
    const p = toScreen(s, lx, ly);
    const q = toLocal(t, p.x, p.y);
    if (q.x < 0 || q.y < 0 || q.x >= t.w || q.y >= t.h) return false;
    const ix = Math.min(mask.w - 1, Math.floor((q.x / t.w) * mask.w));
    const iy = Math.min(mask.h - 1, Math.floor((q.y / t.h) * mask.h));
    return mask.data[iy * mask.w + ix] >= threshold;
  };

  for (let ly = 0; ly <= s.h; ly += Math.min(step, s.h)) {
    for (let lx = 0; lx <= s.w; lx += Math.min(step, s.w)) {
      if (sample(lx, ly)) return true;
    }
  }
  return false;
}

// ---------- One page-wide observer ----------

const listeners = new Set<() => void>();
let observer: MutationObserver | null = null;
let frame = 0;

function notify() {
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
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

// ---------- Hook ----------

export type OffsetOptions = {
  /**
   * The element you will move to clear the collision. Its position is
   * what the returned offset is added to (as `left`/`top`).
   * Defaults to the ref element's parent.
   */
  moveTarget?: (node: HTMLElement) => HTMLElement | null;
  /** Farthest to search, in screen px. Default 60. */
  maxDistance?: number;
  /** Search resolution in screen px. Default 2. */
  step?: number;
};

const ZERO: Point = { x: 0, y: 0 };

// 16 directions, starting straight down the screen
const SEARCH_DIRECTIONS: Point[] = Array.from({ length: 16 }, (_, i) => {
  const t = Math.PI / 2 + (i * 2 * Math.PI) / 16;
  return { x: Math.cos(t), y: Math.sin(t) };
});

// Screen-space delta -> the coordinate space `el`'s left/top live in (its parent's)
function screenDeltaToParentSpace(el: HTMLElement, dx: number, dy: number): Point {
  const parent = el.parentElement;
  if (!parent) return { x: dx, y: dy };
  const { a, b, c, d } = getFrame(parent).m;
  const det = a * d - b * c || 1;
  return { x: (d * dx - c * dy) / det, y: (-b * dx + a * dy) / det };
}

// Inverse of the above
function parentSpaceToScreenDelta(el: HTMLElement, lx: number, ly: number): Point {
  const parent = el.parentElement;
  if (!parent) return { x: lx, y: ly };
  const { a, b, c, d } = getFrame(parent).m;
  return { x: a * lx + c * ly, y: b * lx + d * ly };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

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

      // Where the offset we returned earlier has the object sitting now
      const applied = mover
        ? parentSpaceToScreenDelta(mover, committedRef.current.x, committedRef.current.y)
        : ZERO;

      // true / false, or undefined while a needed image is still loading
      const collidesAt = (shift: Point): boolean | undefined => {
        let loading = false;
        for (const el of targets) {
          if (!elementsOverlap(node, el, shift)) continue;
          if (el instanceof SVGGeometryElement) {
            if (spriteHitsSvgShape(node, el, shift)) return true;
            continue;
          }
          const mask = maskOf(el); // null: not an image or unreadable, so the box test is all we have
          if (mask === undefined) { loading = true; continue; } // notify() re-runs us
          if (mask === null || spriteOnOpaquePixels(node, el, mask, 2, 32, shift)) return true;
        }
        return loading ? undefined : false;
      };

      // Test the object where it would naturally be, without our own offset
      const atNatural = collidesAt({ x: -applied.x, y: -applied.y });
      const hit = atNatural === true;
      let ready = atNatural !== undefined;
      let offset: Point | null = ZERO;

      if (hit && mover) {
        offset = null;
        search: for (let r = step; r <= maxDistance; r += step) {
          for (const dir of SEARCH_DIRECTIONS) {
            const ox = dir.x * r, oy = dir.y * r; // candidate offset from the natural spot
            const free = collidesAt({ x: ox - applied.x, y: oy - applied.y });
            if (free === undefined) { ready = false; break search; }
            if (!free) {
              const local = screenDeltaToParentSpace(mover, ox, oy);
              offset = { x: round2(local.x), y: round2(local.y) };
              break search;
            }
          }
        }
      }
      if (hit) ready = ready || atNatural === true;

      setState(s => {
        const same =
          s.overlaps === hit &&
          s.ready === ready &&
          (s.offset === offset || (!!s.offset && !!offset && s.offset.x === offset.x && s.offset.y === offset.y));
        return same ? s : { overlaps: hit, ready, offset };
      });
    };

    check();
    const unsubscribe = subscribe(check);
    const ro = new ResizeObserver(check);
    ro.observe(node);
    return () => { unsubscribe(); ro.disconnect(); };
  }, [node, key, findOffset, maxDistance, step]);

  return [setNode, state.overlaps, state.ready, state.offset];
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

// Fraction (0..1) down the image where its lowest visible pixel row ends
const opaqueBottomCache = new WeakMap<AlphaMask, number>();
function opaqueBottomFraction(mask: AlphaMask, threshold = 32): number {
  let f = opaqueBottomCache.get(mask);
  if (f === undefined) {
    f = 1;
    rows: for (let y = mask.h - 1; y >= 0; y--) {
      for (let x = 0; x < mask.w; x++) {
        if (mask.data[y * mask.w + x] >= threshold) { f = (y + 1) / mask.h; break rows; }
      }
    }
    opaqueBottomCache.set(mask, f);
  }
  return f;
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

// Per column of the image: fraction (0..1) down where its lowest visible pixel ends, or -1 if empty
const columnBottomCache = new WeakMap<AlphaMask, Float32Array>();
function columnBottoms(mask: AlphaMask, threshold = 32): Float32Array {
  let cols = columnBottomCache.get(mask);
  if (!cols) {
    cols = new Float32Array(mask.w).fill(-1);
    for (let x = 0; x < mask.w; x++) {
      for (let y = mask.h - 1; y >= 0; y--) {
        if (mask.data[y * mask.w + x] >= threshold) { cols[x] = (y + 1) / mask.h; break; }
      }
    }
    columnBottomCache.set(mask, cols);
  }
  return cols;
}

type DepthInfo = {
  target: HTMLElement;
  rect: DOMRect;                   // on-screen box of the visible picture
  baseZ: number;                   // z from the object's lowest point
  footX: number;                   // screen x of the lowest point of the hit shape
  footY: number;                   // map-space y of that point
  groundAt: (screenX: number) => number; // map-space y of the object's ground at this screen x
};

// Screen points along the bottom of the red hit shape ([] if it has no readable shape)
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
    groundAt = (x: number) => {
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
    baseZ: Math.max(0, Math.round(footY + base)),
    footX,
    footY,
    groundAt,
  };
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
      const small = info[s], large = info[l];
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
  for (let count = 0; count < n; count++) {
    let pick = -1;
    for (let i = 0; i < n; i++) {
      if (done[i] || !behind[i].every(k => done[k])) continue;
      if (pick < 0 || info[i].baseZ < info[pick].baseZ) pick = i;
    }
    if (pick < 0) {
      // Cycle (rare, odd shapes): place the lowest remaining object and carry on
      for (let i = 0; i < n; i++) {
        if (!done[i] && (pick < 0 || info[i].baseZ < info[pick].baseZ)) pick = i;
      }
    }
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