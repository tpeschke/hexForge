import { useEffect, useState } from "react";
import { useMapLoadUnit } from "./useMapLoadUnit";
import { HEX_TERRAIN_TEXTURE_URL } from "./mapLoadSteps";

const UNIT_KEY = "hex-terrain-texture";

/** Preloads the shared hex mask/texture and marks the terrain unit complete. */
export default function TerrainTextureLoader() {
  const [ready, setReady] = useState(false);

  useMapLoadUnit("terrain", UNIT_KEY, ready);

  useEffect(() => {
    let live = true;
    const img = new Image();
    const finish = () => {
      if (live) setReady(true);
    };
    img.onload = finish;
    img.onerror = finish; // Don't block reveal if the CDN fails
    img.src = HEX_TERRAIN_TEXTURE_URL;
    if (img.complete) finish();
    return () => {
      live = false;
    };
  }, []);

  return null;
}
