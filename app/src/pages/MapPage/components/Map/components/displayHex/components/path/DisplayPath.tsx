import { useMemo } from "react";
import "../../../Hex.css";
import type { RenderedHex } from "@hexforge/common/interfaces/hex";
import { MOUNTAINS } from "@hexforge/common/interfaces/hexInnards/terrain";
import { getPathPlacement } from "@hexforge/common/utilities/path/pathPlacement";
import { getPaths } from "../../../../../../../../../../backend/server/controllers/render/workhorses/getPaths";
import RenderPath from "./RenderPath";

interface Props {
  hex: RenderedHex;
  hexes: RenderedHex[];
  hexesPerRow: number;
  seed: number;
}

export default function DisplayPath({ hex, hexes, hexesPerRow, seed }: Props) {
  const { index } = hex;

  const paths = useMemo(() => {
    const existing = hex.paths;
    const needsMountains =
      hex.groundCover.background === MOUNTAINS && !(existing?.mountains?.length);

    if (!needsMountains) {
      return existing;
    }

    const generated = getPaths(hex, hexesPerRow, seed, hexes);
    if (!generated) {
      return existing;
    }

    return { ...existing, ...generated };
  }, [hex, hexes, hexesPerRow, seed]);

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
