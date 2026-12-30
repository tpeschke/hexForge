import { useEffect, useMemo, useState } from "react";
import type { Layer } from "@hexforge/common/interfaces/render/pathTypes";
import { PATH_COLORS } from "@hexforge/common/utilities/path/pathScene";
import { planRiverSprites } from "./planRiverSprites";
import { RIVER_SPRITE_SOURCES } from "./riverSpriteCatalog";

const recolorCache = new Map<string, Promise<string>>();

/** River SVGs are black, so multiply-tinting cannot shift them. Recolor by alpha. */
function recolorRiver(src: string, color: string): Promise<string> {
  const key = `${src}|${color}`;
  let result = recolorCache.get(key);
  if (!result) {
    result = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("river recolor canvas"));
          return;
        }
        ctx.drawImage(img, 0, 0);
        ctx.globalCompositeOperation = "source-in";
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL());
      };
      img.onerror = reject;
      img.src = src;
    });
    recolorCache.set(key, result);
  }
  return result;
}

interface Props {
  layers: Layer[] | undefined;
  seed: string;
  hexIndex?: string;
  onReady?: (ready: boolean) => void;
}

const ROLE_CLASS = {
  straight: "path-straight",
  hinge: "path-hinge",
} as const;

export default function RiverSprites({ layers, seed, hexIndex, onReady }: Props) {
  const draws = useMemo(() => planRiverSprites(layers, seed), [layers, seed]);
  const [tints, setTints] = useState<Record<string, string>>({});

  useEffect(() => {
    let live = true;
    const color = PATH_COLORS.rivers;
    Promise.all(
      RIVER_SPRITE_SOURCES.map((src) =>
        recolorRiver(src, color)
          .then((url) => [src, url] as const)
          .catch(() => [src, src] as const)
      )
    ).then((pairs) => {
      if (live) setTints(Object.fromEntries(pairs));
    });
    return () => {
      live = false;
    };
  }, []);

  const ready = draws.length === 0 || RIVER_SPRITE_SOURCES.every((src) => tints[src]);

  useEffect(() => {
    onReady?.(ready);
  }, [onReady, ready]);

  if (!draws.length) return null;

  const pieceClass = hexIndex ? ` hex-path-${hexIndex}` : "";

  return (
    <>
      {draws.map((draw) => {
        const src = tints[draw.src];
        if (!src) return null;
        const imageStyle = {
          position: "absolute" as const,
          left: 0,
          top: 0,
          width: draw.width,
          height: draw.height,
          maxWidth: "none",
          transform: draw.matrix,
          transformOrigin: "0 0",
          pointerEvents: "none" as const,
        };

        if (!draw.clip) {
          return (
            <img
              key={draw.key}
              className={`river-sprite ${ROLE_CLASS[draw.role]}${pieceClass}`}
              src={src}
              alt=""
              draggable={false}
              width={draw.width}
              height={draw.height}
              style={imageStyle}
            />
          );
        }

        const extent = 90;
        const maskId = `river-mask-${draw.key.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
        const mask = `url(#${maskId})`;

        return (
          <span key={draw.key} style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none" }}>
            <svg width={0} height={0} style={{ position: "absolute" }} aria-hidden="true">
              <defs>
                <mask id={maskId} maskUnits="userSpaceOnUse" x={0} y={0} width={extent * 2} height={extent * 2}>
                  <polyline
                    points={draw.clip.center.map((point) => `${point.x + extent},${point.y + extent}`).join(" ")}
                    fill="none"
                    stroke="white"
                    strokeWidth={draw.clip.halfWidth * 2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </mask>
              </defs>
            </svg>
            <span
              style={{
                position: "absolute",
                display: "block",
                left: -extent,
                top: -extent,
                width: extent * 2,
                height: extent * 2,
                mask,
                WebkitMask: mask,
                pointerEvents: "none",
              }}
            >
              <img
                className={`river-sprite ${ROLE_CLASS[draw.role]}${pieceClass}`}
                src={src}
                alt=""
                draggable={false}
                width={draw.width}
                height={draw.height}
                style={{ ...imageStyle, left: extent, top: extent }}
              />
            </span>
          </span>
        );
      })}
    </>
  );
}
