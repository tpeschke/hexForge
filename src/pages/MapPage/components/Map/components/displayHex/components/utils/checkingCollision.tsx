import { useLayoutEffect, useState } from "react";

type Point = { x: number; y: number };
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
  const f = getFrame(el);
  return [toScreen(f, 0, 0), toScreen(f, f.w, 0), toScreen(f, f.w, f.h), toScreen(f, 0, f.h)];
}

function elementsOverlap(a: Element, b: Element): boolean {
  if (!rectsOverlap(a.getBoundingClientRect(), b.getBoundingClientRect())) return false;
  return polygonsOverlap(getCorners(a), getCorners(b));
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

// Does any part of the sprite sit on an opaque pixel of the target image?
// Assumes the image is stretched to fill the target element (no object-fit: contain/cover).
function spriteOnOpaquePixels(
  sprite: Element,
  target: Element,
  mask: AlphaMask,
  step = 2,       // CSS px between samples on the sprite
  threshold = 32  // alpha 0-255 that counts as "solid"
): boolean {
  const s = getFrame(sprite);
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

/**
 * Returns [ref, overlaps, ready].
 * `overlaps` is true when the element sits on an opaque pixel of any element
 * carrying at least one of `classNames`.
 * `ready` is false until every relevant image has loaded; don't trust `overlaps` before then.
 */
export function useOverlapsClasses<T extends HTMLElement = HTMLDivElement>(
  classNames: string[]
): [(node: T | null) => void, boolean, boolean] {
  const [node, setNode] = useState<T | null>(null);
  const [state, setState] = useState({ overlaps: false, ready: false });

  // A new array arrives on every render, so key the effect on its contents.
  // Class names can't contain whitespace, so a space-joined key is unambiguous.
  const key = classNames.filter(Boolean).join(" ");

  useLayoutEffect(() => {
    if (!node || !key) return;
    const names = key.split(" ");

    const check = () => {
      let hit = false;
      let ready = true;
      for (const el of elementsWithAnyClass(names)) {
        if (el === node || el.contains(node) || !elementsOverlap(node, el)) continue;
        const src = maskSrcOf(el);
        if (!src) { hit = true; break; }               // not an image: box test is all we have
        const mask = getMaskSync(src);
        if (mask === undefined) { ready = false; continue; } // loading; notify() re-runs us
        if (mask === null || spriteOnOpaquePixels(node, el, mask)) { hit = true; break; }
      }
      if (hit) ready = true;
      setState(s => (s.overlaps === hit && s.ready === ready ? s : { overlaps: hit, ready }));
    };

    check();
    const unsubscribe = subscribe(check);
    const ro = new ResizeObserver(check);
    ro.observe(node);
    return () => { unsubscribe(); ro.disconnect(); };
  }, [node, key]);

  return [setNode, state.overlaps, state.ready];
}