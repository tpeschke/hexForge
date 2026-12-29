import "./LandmarkLabelOverlay.css";
import type { MouseEvent } from "react";
import HexInfo from "@hexforge/common/interfaces/hex";

interface Props {
  hex: HexInfo;
  hexesPerRow: number;
  updateLandmarkLabel: (id: string, landmarkLabel: string) => void;
}

const MAX_LANDMARK_LABEL_LENGTH = 24;

export default function LandmarkLabelOverlay({
  hex,
  hexesPerRow,
  updateLandmarkLabel,
}: Props) {
  const { id, index, groundCover } = hex;

  const isOddRow = Math.ceil((index + 1) / hexesPerRow) % 2;
  const left = (index % hexesPerRow) * 107 + (!isOddRow ? 53 : 0);
  const top = Math.floor(index / hexesPerRow) * 31;

  const stopMapEvents = (event: MouseEvent) => {
    event.stopPropagation();
  };

  return (
    <div
      className="landmark-label-overlay"
      style={{
        left: `${left}px`,
        top: `${top}px`,
      }}
      onMouseDown={stopMapEvents}
      onMouseOver={stopMapEvents}
      onClick={stopMapEvents}
    >
      <input
        className="h3"
        value={groundCover.landmarkLabel ?? ""}
        placeholder="Name"
        maxLength={MAX_LANDMARK_LABEL_LENGTH}
        onChange={(event) => updateLandmarkLabel(id, event.target.value)}
      />
    </div>
  );
}
