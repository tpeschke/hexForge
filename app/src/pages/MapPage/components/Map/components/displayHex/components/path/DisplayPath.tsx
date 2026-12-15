import { useMemo } from "react";
import "../../../Hex.css";
import type { RenderedHex } from "@hexforge/common/interfaces/hex";
import { MOUNTAINS } from "@hexforge/common/interfaces/hexInnards/terrain";
import { getPathPlacement } from "@hexforge/common/utilities/path/pathPlacement";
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

export default function DisplayPath({ hex, hexes, hexesPerRow, seed, mountainPlan }: Props) {
  const { index } = hex;

  const paths = useMemo(() => {
    if (hex.groundCover.background !== MOUNTAINS) {
      return hex.paths;
    }

    const facings =
      mountainPlan?.[index] ?? planMountainRidges(hexes, hexesPerRow, seed)[index];
    const generated = getPaths(hex, hexesPerRow, seed, hexes, facings);
    if (!generated) {
      return hex.paths;
    }

    // Always prefer the sparse ridge plan for mountains (keeps rivers/roads).
    return { ...hex.paths, ...generated };
  }, [hex, hexes, hexesPerRow, seed, mountainPlan, index]);

  if (!paths) {
    return null;
  }

  const { left, top } = getPathPlacement(index, hexesPerRow);

  return (
    <div
      className="square path"
      style={{ left: `${left}px`, top: `${top}px`, zIndex: 2, overflow: "visible" }}
    >
      <RenderPath layers={paths} hexIndex={`${index}`} />
    </div>
  );
}
