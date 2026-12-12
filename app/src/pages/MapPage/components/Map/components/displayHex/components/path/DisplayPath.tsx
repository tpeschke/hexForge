import "../../../Hex.css";
import type { RenderedHex } from "@hexforge/common/interfaces/hex";
import RenderPath from "./RenderPath";
import { getPathPlacement } from "@hexforge/common/utilities/path/pathPlacement";

interface Props {
  hex: RenderedHex;
  hexesPerRow: number;
}

export default function DisplayPath({ hex, hexesPerRow }: Props) {
  const { index, paths } = hex;

  if (!paths) {
    return null;
  }

  const { left, top } = getPathPlacement(index, hexesPerRow);

  return (
    <div className="square path" style={{ left: `${left}px`, top: `${top}px`, zIndex: 1 }}>
      <RenderPath layers={paths} hexIndex={`${index}`} />
    </div>
  );
}
