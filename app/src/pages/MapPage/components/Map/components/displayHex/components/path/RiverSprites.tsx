import { useEffect, useMemo, useRef, useState } from "react";
import type { Layer } from "@hexforge/common/interfaces/render/pathTypes";
import { PATH_COLORS } from "@hexforge/common/utilities/path/pathScene";
import { invalidateCanvasMask } from "../GeoUtils/checkingCollision";
import { planRiverSprites, type RiverSpriteDraw } from "./planRiverSprites";
import { RIVER_SPRITE_SOURCES } from "./riverSpriteCatalog";

const imageCache = new Map<string, Promise<HTMLImageElement>>();

/** Water outline ink, from the lake shore stroke. */
const RIVER_OUTLINE = "#696969";
/** Map pixels. Matches the lake outline closely enough to read as the same shore line. */
const OUTLINE_RADIUS = 1.25;
/** Solid channel only. The SVG's 40% shadow would otherwise thicken the rim. */
const BODY_ALPHA = 160;
const EXTENT = 84;

function loadImage(src: string): Promise<HTMLImageElement> {
  let result = imageCache.get(src);
  if (!result) {
    result = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
    imageCache.set(src, result);
  }
  return result;
}

function parseColor(color: string): [number, number, number] {
  const hex = color.replace("#", "");
  const n = parseInt(hex.length === 3 ? hex.split("").map((c) => c + c).join("") : hex, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function parseMatrix(matrix: string): [number, number, number, number, number, number] {
  const values = matrix.slice(matrix.indexOf("(") + 1, -1).split(",").map((part) => Number(part.trim()));
  return [values[0], values[1], values[2], values[3], values[4], values[5]];
}

function clipRiver(ctx: CanvasRenderingContext2D, draw: RiverSpriteDraw) {
  if (!draw.clip) return;
  const { x, y, heading, length, halfWidth } = draw.clip;
  const rad = (heading * Math.PI) / 180;
  const dir = { x: Math.sin(rad), y: -Math.cos(rad) };
  const perp = { x: -dir.y, y: dir.x };
  const corner = (along: number, side: number) => ({
    x: x + dir.x * along + perp.x * side + EXTENT,
    y: y + dir.y * along + perp.y * side + EXTENT,
  });
  const points = [corner(-1.5, halfWidth), corner(length, halfWidth), corner(length, -halfWidth), corner(-1.5, -halfWidth)];
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
  ctx.clip();
}

/** Paint every river piece, then ink one outline around the joined channel. */
function paintRivers(
  canvas: HTMLCanvasElement,
  draws: RiverSpriteDraw[],
  images: Record<string, HTMLImageElement>
) {
  const size = EXTENT * 2;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.clearRect(0, 0, size, size);
  for (const draw of draws) {
    const image = images[draw.src];
    if (!image) continue;
    const [a, b, c, d, e, f] = parseMatrix(draw.matrix);
    ctx.save();
    clipRiver(ctx, draw);
    ctx.setTransform(a, b, c, d, e + EXTENT, f + EXTENT);
    ctx.drawImage(image, 0, 0, draw.width, draw.height);
    ctx.restore();
  }

  const pixels = ctx.getImageData(0, 0, size, size);
  const body = new Uint8Array(size * size);
  for (let i = 0; i < body.length; i++) {
    body[i] = pixels.data[i * 4 + 3] >= BODY_ALPHA ? 1 : 0;
  }

  const fill = parseColor(PATH_COLORS.rivers);
  const ink = parseColor(RIVER_OUTLINE);
  const radius = Math.ceil(OUTLINE_RADIUS);
  const radius2 = OUTLINE_RADIUS * OUTLINE_RADIUS;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const index = y * size + x;
      const offset = index * 4;
      if (body[index]) {
        pixels.data[offset] = fill[0];
        pixels.data[offset + 1] = fill[1];
        pixels.data[offset + 2] = fill[2];
        pixels.data[offset + 3] = 255;
        continue;
      }

      let rim = false;
      for (let dy = -radius; dy <= radius && !rim; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= size) continue;
        for (let dx = -radius; dx <= radius; dx++) {
          if (dx * dx + dy * dy > radius2) continue;
          const xx = x + dx;
          if (xx < 0 || xx >= size) continue;
          if (body[yy * size + xx]) {
            rim = true;
            break;
          }
        }
      }

      if (rim) {
        pixels.data[offset] = ink[0];
        pixels.data[offset + 1] = ink[1];
        pixels.data[offset + 2] = ink[2];
        pixels.data[offset + 3] = 255;
      } else {
        pixels.data[offset + 3] = 0;
      }
    }
  }

  ctx.putImageData(pixels, 0, 0);
  invalidateCanvasMask(canvas);
}

interface Props {
  layers: Layer[] | undefined;
  seed: string;
  hexIndex?: string;
  onReady?: (ready: boolean) => void;
}

export default function RiverSprites({ layers, seed, hexIndex, onReady }: Props) {
  const draws = useMemo(() => planRiverSprites(layers, seed), [layers, seed]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [images, setImages] = useState<Record<string, HTMLImageElement>>({});

  useEffect(() => {
    let live = true;
    Promise.all(
      RIVER_SPRITE_SOURCES.map((src) =>
        loadImage(src)
          .then((img) => [src, img] as const)
          .catch(() => null)
      )
    ).then((pairs) => {
      if (!live) return;
      setImages(Object.fromEntries(pairs.filter((pair): pair is readonly [string, HTMLImageElement] => pair !== null)));
    });
    return () => {
      live = false;
    };
  }, []);

  const sourcesReady = draws.length === 0 || RIVER_SPRITE_SOURCES.every((src) => images[src]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !sourcesReady || draws.length === 0) {
      onReady?.(draws.length === 0 || sourcesReady);
      return;
    }
    paintRivers(canvas, draws, images);
    onReady?.(true);
  }, [draws, images, onReady, sourcesReady]);

  if (!draws.length) return null;

  const pieceClass = hexIndex ? ` hex-path-${hexIndex}` : "";

  return (
    <canvas
      ref={canvasRef}
      className={`river-sprite path-straight${pieceClass}`}
      width={EXTENT * 2}
      height={EXTENT * 2}
      style={{
        position: "absolute",
        left: -EXTENT,
        top: -EXTENT,
        width: EXTENT * 2,
        height: EXTENT * 2,
        pointerEvents: "none",
      }}
    />
  );
}
