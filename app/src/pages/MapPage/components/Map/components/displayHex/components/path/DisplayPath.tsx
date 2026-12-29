import { useMemo } from "react";
import "../../../Hex.css";
import type { RenderedHex } from "@hexforge/common/interfaces/hex";
import type { Mountain } from "@hexforge/common/interfaces/render/decor";
import { getPathPlacement } from "@hexforge/common/utilities/path/pathPlacement";
import { ROAD_PAINT_OFFSET } from "@hexforge/common/utilities/path/pathScene";
import type { PathLayers } from "@hexforge/common/interfaces/render/pathTypes";
import PathDot from "../../../paintableHex/components/PathDot";
import { MountainComponent } from "../decorations/terrainDecor/getMountainsDecor";
import RenderPath from "./RenderPath";
import { useMapLoadUnit } from "../../mapLoad";

interface Props {
  hex: RenderedHex;
  hexesPerRow: number;
}

/** Rivers stay as generated SVG strokes; roads use the same overlay as paint view. */
function riverLayers(paths: PathLayers): PathLayers {
  return paths.rivers?.length ? { rivers: paths.rivers } : {};
}

export default function DisplayPath({ hex, hexesPerRow }: Props) {
  const { index, neighbors, paths, decorations, groundCover } = hex;

  const rivers = useMemo(
    () => (paths ? riverLayers(paths) : undefined),
    [paths]
  );

  const mountainSprites = useMemo(
    () => decorations.filter((d): d is Mountain => d.type === "mountain"),
    [decorations]
  );

  const roadFacings = groundCover.paths?.roads;
  const hasRivers = !!rivers?.rivers?.length;
  const hasRoads = !!roadFacings?.some((facing) => facing > 0);
  const hasMountains = mountainSprites.length > 0;

  useMapLoadUnit("paths", `path-strokes-${index}`, true, hasRivers || hasRoads);

  if (!hasRivers && !hasRoads && !hasMountains) {
    return null;
  }

  const { left, top } = getPathPlacement(index, hexesPerRow);

  return (
    <div
      className="square path"
      style={{ left: `${left}px`, top: `${top}px`, overflow: "visible" }}
    >
      {hasRivers && rivers ? (
        <RenderPath layers={rivers} hexIndex={`${index}`} />
      ) : null}
      {hasRoads ? (
        <div className="display-road-overlay">
          <PathDot
            paths={roadFacings}
            pathType="roads"
            offset={ROAD_PAINT_OFFSET}
            hexIndex={`${index}`}
          />
        </div>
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
