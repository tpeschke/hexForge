import { useCallback, useMemo, useState } from "react";
import "../../../Hex.css";
import type { RenderedHex } from "@hexforge/common/interfaces/hex";
import type { Mountain } from "@hexforge/common/interfaces/render/decor";
import { getPathPlacement } from "@hexforge/common/utilities/path/pathPlacement";
import type { PathLayers } from "@hexforge/common/interfaces/render/pathTypes";
import { MountainComponent } from "../decorations/terrainDecor/getMountainsDecor";
import RenderPath from "./RenderPath";
import { useMapLoadUnit } from "../../mapLoad";

interface Props {
  hex: RenderedHex;
  hexesPerRow: number;
  /**
   * `belowWater` draws rivers and mountain sprites under the lake canvas.
   * `roads` draws road strokes and their river bridges above the water.
   * Omit to draw every stroke and mountain together.
   */
  pass?: "belowWater" | "roads";
}

/** Rivers are sprites, roads stay SVG strokes, and mountains are sprites sent from the backend. */
function strokeLayers(paths: PathLayers): PathLayers {
  const { mountains: _omit, ...rest } = paths;
  return rest;
}

function layersForPass(paths: PathLayers | undefined, pass: Props["pass"]): PathLayers | undefined {
  if (!paths) return undefined;
  const strokes = strokeLayers(paths);
  if (pass === "roads") {
    return strokes.roads?.length ? { roads: strokes.roads } : undefined;
  }
  if (pass === "belowWater") {
    const { roads: _roads, ...rest } = strokes;
    return rest;
  }
  return strokes;
}

function hasLayers(layers: PathLayers | undefined): boolean {
  return !!layers && Object.values(layers).some((items) => items?.length);
}

export default function DisplayPath({ hex, hexesPerRow, pass }: Props) {
  const { index, neighbors, paths, decorations } = hex;

  const drawable = useMemo(
    () => layersForPass(paths, pass),
    [paths, pass]
  );

  const mountainSprites = useMemo(
    () => (pass === "roads" ? [] : decorations.filter((d): d is Mountain => d.type === "mountain")),
    [decorations, pass]
  );

  const hasStrokes = hasLayers(drawable);
  const hasMountains = mountainSprites.length > 0;
  const hasRivers = pass !== "roads" && !!drawable?.rivers?.length;
  const [riversReady, setRiversReady] = useState(false);
  const onRiversReady = useCallback((ready: boolean) => setRiversReady(ready), []);
  // Road-only hexes still need a paths unit; the road pass mounts in the same commit.
  const tracksLoad = pass !== "roads" && hasLayers(paths ? strokeLayers(paths) : undefined);

  useMapLoadUnit("paths", `path-strokes-${index}`, !hasRivers || riversReady, tracksLoad);

  if (!hasStrokes && !hasMountains) {
    return null;
  }

  const { left, top } = getPathPlacement(index, hexesPerRow);

  return (
    <div
      className={"square path" + (pass === "roads" ? " path-roads" : "")}
      style={{ left: `${left}px`, top: `${top}px`, overflow: "visible" }}
    >
      {hasStrokes && drawable ? (
        <RenderPath layers={drawable} hexIndex={`${index}`} onRiversReady={hasRivers ? onRiversReady : undefined} />
      ) : null}
      {mountainSprites.map((mountain, i) => (
        <MountainComponent
          key={`hex-${index}-mountain-${i}`}
          neighbors={neighbors}
          {...mountain}
        />
      ))}
    </div>
  );
}
