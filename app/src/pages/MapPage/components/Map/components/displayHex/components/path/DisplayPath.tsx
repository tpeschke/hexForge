import { useMemo } from "react";
import "../../../Hex.css";
import type { RenderedHex } from "@hexforge/common/interfaces/hex";
import { MOUNTAINS } from "@hexforge/common/interfaces/hexInnards/terrain";
import { getPathPlacement } from "@hexforge/common/utilities/path/pathPlacement";
import type { PathLayers } from "@hexforge/common/interfaces/render/pathTypes";
import {
  getPaths,
  planMountainRidges,
} from "../../../../../../../../../../backend/server/controllers/render/workhorses/getPaths";
import { mountainsFromPathLayers } from "../../../../../../../../../../backend/server/controllers/render/workhorses/paths/mountainPathDecor";
import { createRng } from "../../../../../../../../../../backend/server/controllers/render/utils/getRandom";
import { MountainComponent } from "../decorations/terrainDecor/getMountainsDecor";
import RenderPath from "./RenderPath";

interface Props {
  hex: RenderedHex;
  hexes: RenderedHex[];
  hexesPerRow: number;
  seed: number;
  mountainColor?: string;
  /** Shared ridge plan for the whole map; avoids recomputing per hex. */
  mountainPlan?: number[][];
}

/** Rivers/roads stay as SVG strokes; mountains are drawn as sprites along the ridge. */
function strokeLayers(paths: PathLayers): PathLayers {
  const { mountains: _omit, ...rest } = paths;
  return rest;
}

export function resolveMountainPaths(
  hex: RenderedHex,
  hexes: RenderedHex[],
  hexesPerRow: number,
  seed: number,
  mountainPlan?: number[][]
): PathLayers | undefined {
  if (hex.groundCover.background !== MOUNTAINS) {
    return hex.paths;
  }

  const facings =
    mountainPlan?.[hex.index] ?? planMountainRidges(hexes, hexesPerRow, seed)[hex.index];
  const generated = getPaths(hex, hexesPerRow, seed, hexes, facings);
  if (!generated) {
    return hex.paths;
  }

  return { ...hex.paths, ...generated };
}

export default function DisplayPath({
  hex,
  hexes,
  hexesPerRow,
  seed,
  mountainColor,
  mountainPlan,
}: Props) {
  const { index, neighbors } = hex;

  const paths = useMemo(
    () => resolveMountainPaths(hex, hexes, hexesPerRow, seed, mountainPlan),
    [hex, hexes, hexesPerRow, seed, mountainPlan]
  );

  const drawable = useMemo(() => (paths ? strokeLayers(paths) : undefined), [paths]);

  const mountainSprites = useMemo(() => {
    if (!paths?.mountains?.length) {
      return [];
    }
    return mountainsFromPathLayers(
      paths.mountains,
      index,
      createRng(seed * 10007 + index),
      mountainColor ?? "#808080"
    );
  }, [paths, index, seed, mountainColor]);

  const hasStrokes =
    !!drawable && Object.values(drawable).some((layers) => layers?.length);
  const hasMountains = mountainSprites.length > 0;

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
