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
import RenderPath from "./RenderPath";

interface Props {
  hex: RenderedHex;
  hexes: RenderedHex[];
  hexesPerRow: number;
  seed: number;
  /** Shared ridge plan for the whole map; avoids recomputing per hex. */
  mountainPlan?: number[][];
}

/** Mountains are drawn as decorations along the ridge, not as SVG strokes. */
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

export default function DisplayPath({ hex, hexes, hexesPerRow, seed, mountainPlan }: Props) {
  const { index } = hex;

  const paths = useMemo(
    () => resolveMountainPaths(hex, hexes, hexesPerRow, seed, mountainPlan),
    [hex, hexes, hexesPerRow, seed, mountainPlan]
  );

  const drawable = useMemo(() => (paths ? strokeLayers(paths) : undefined), [paths]);

  if (!drawable || Object.values(drawable).every((layers) => !layers?.length)) {
    return null;
  }

  const { left, top } = getPathPlacement(index, hexesPerRow);

  return (
    <div
      className="square path"
      style={{ left: `${left}px`, top: `${top}px`, zIndex: 2, overflow: "visible" }}
    >
      <RenderPath layers={drawable} hexIndex={`${index}`} />
    </div>
  );
}
