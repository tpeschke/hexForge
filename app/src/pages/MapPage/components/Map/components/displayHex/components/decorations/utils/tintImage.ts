import { useEffect, useState } from "react";

const cache = new Map<string, Promise<string>>();
const resolved = new Map<string, string>();

export function tintImage(src: string, color: string): Promise<string> {
  const key = `${src}|${color}`;
  let result = cache.get(key);
  if (!result) {
    result = new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous"; // needed so the canvas can be exported
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext("2d")!;

        ctx.drawImage(img, 0, 0);                    // the image
        ctx.globalCompositeOperation = "multiply";   // same as background-blend-mode: multiply
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.globalCompositeOperation = "destination-in"; // same job as the mask:
        ctx.drawImage(img, 0, 0);                        // keep only the image's shape

        const url = canvas.toDataURL();
        resolved.set(key, url);
        resolve(url);
      };
      img.onerror = reject;
      img.src = src;
    });
    cache.set(key, result);
  }
  return result;
}

export function useTintedImage(src: string, color: string) {
  const key = `${src}|${color}`;
  const [url, setUrl] = useState<string | null>(() => resolved.get(key) ?? null);
  useEffect(() => {
    const cached = resolved.get(key);
    if (cached) {
      setUrl(cached);
      return;
    }
    let live = true;
    tintImage(src, color)
      .then((u) => live && setUrl(u))
      .catch((err) => {
        console.error(err);
        // Fall back to the untinted source so map load readiness can finish.
        if (live) setUrl(src);
      });
    return () => { live = false; };
  }, [src, color, key]);
  return url;
}