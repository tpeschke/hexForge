import { useMemo } from "react";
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
}

/** Rivers/roads stay as SVG strokes; mountains are sprites sent from the backend. */
function strokeLayers(paths: PathLayers): PathLayers {
  const { mountains: _omit, ...rest } = paths;
  return rest;
}

export default function DisplayPath({ hex, hexesPerRow }: Props) {
  const { index, neighbors, paths, decorations } = hex;

  const drawable = useMemo(
    () => (paths ? strokeLayers(paths) : undefined),
    [paths]
  );

  const mountainSprites = useMemo(
    () => decorations.filter((d): d is Mountain => d.type === "mountain"),
    [decorations]
  );

  const hasStrokes =
    !!drawable && Object.values(drawable).some((layers) => layers?.length);
  const hasMountains = mountainSprites.length > 0;

  useMapLoadUnit("paths", `path-strokes-${index}`, true, hasStrokes);

  if (!hasStrokes && !hasMountains) {
    return null;
  }

  const { left, top } = getPathPlacement(index, hexesPerRow);

  return (
    <div
      className="square path"
      style={{ left: `${left}px`, top: `${top}px`, zIndex: 2, overflow: "visible" }}
    >
      {hasStrokes && drawable ? (
        <RenderPath layers={drawable} hexIndex={`${index}`} />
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
