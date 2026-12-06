import "./Map.css";
import type HexInfo from "../../interfaces/HexInfo";
import PaintableHex from "./components/paintableHex/PaintableHex";
import DisplayHex from "./components/displayHex/DisplayHex";
import type Label from "../../interfaces/LabelInfo";
import EditableLabel from "./components/EditableLabel";
import DisplayLabel from "./components/DisplayLabel";
import { useEffect, useState } from "react";
import DisplayHexDecoration from "./components/displayHex/DisplayHexDecoration";
import DisplayHexBlur from "./components/displayHex/DisplayHexBlur";
import DisplayPath from "./components/displayHex/DisplayPath";
import DisplayWater from "./components/displayHex/DisplayWater";

interface Props {
  seed: number;
  hexes: HexInfo[];
  renderedHexes: HexInfo[];
  labels: Label[];
  displayMap: boolean;
  rows: number;
  hexesPerRow: number;
  setIsPainting: Function;
  updateHex: Function;
  editLabel: Function;
  deleteLabel: Function;
}

export default function Map({
  seed,
  hexes,
  renderedHexes,
  labels,
  displayMap,
  rows,
  hexesPerRow,
  updateHex,
  setIsPainting,
  editLabel,
  deleteLabel,
}: Props) {
  const [showHexPosition, setShowHexPosition] = useState(false);
  const [zoom, setZoom] = useState(1);

  const handleKeyDown = (event: any) => {
    if (event.key === "-" && zoom > 0.2) {
      setZoom(zoom - 0.1);
    } else if ((event.key === "=" || event.key === "+") && zoom < 3) {
      setZoom(zoom + 0.1);
    } else if (event.key === `~` || event.key === "`") {
      setZoom(1);
    } else if (event.key === "2" && !displayMap) {
      setShowHexPosition(!showHexPosition);
    }
  };

  useEffect((): any => {
    document.addEventListener("keydown", handleKeyDown, true);

    return () => document.removeEventListener("keydown", handleKeyDown, true);
  });

  if (displayMap) {
    return (
      <div
        id="map"
        className="map"
        style={{
          height: `${rows * 33}px`,
          width: `${hexesPerRow * 110.5}px`,
          transform: `scale(${zoom})`,
        }}
      >
        <div className="container">
          <>
            {labels.map((label) => (
              <DisplayLabel key={label.id} label={label} />
            ))}
            {renderedHexes.map((hex) => (
              <DisplayHex
                key={hex.id}
                hex={hex}
                hexesPerRow={hexesPerRow}
              />
            ))}
            {renderedHexes.map((hex) => (
              <DisplayHexBlur
                key={hex.id}
                hex={hex}
                hexesPerRow={hexesPerRow}
              />
            ))}
            {renderedHexes.map((hex) => (
              <DisplayPath
                key={hex.id}
                hex={hex}
                hexesPerRow={hexesPerRow}
                seed={seed}
              />
            ))}
            <DisplayWater hexes={renderedHexes} hexesPerRow={hexesPerRow} renderSeed={seed} />
            {renderedHexes.map((hex) => (
              <DisplayHexDecoration
                key={hex.id}
                hex={hex}
                hexesPerRow={hexesPerRow}
              />
            ))}
          </>
        </div>
      </div>
    );
  }

  return (
    <div
      id="map"
      className="map"
      style={{
        height: `${rows * 33}px`,
        width: `${hexesPerRow * 110.5}px`,
        transform: `scale(${zoom})`,
      }}
    >
      <div
        className="container"
        onMouseDown={(_) => setIsPainting(true)}
        onMouseUp={(_) => setIsPainting(false)}
        onDragOver={(e) => {
          e.preventDefault();
        }}
        onDragEnter={(e) => {
          e.preventDefault();
        }}
      >
        <>
          {labels.map((label) => (
            <EditableLabel
              key={label.id}
              label={label}
              editLabel={editLabel}
              deleteLabel={deleteLabel}
            />
          ))}
          {hexes.map((hex) => (
            <PaintableHex
              key={hex.id}
              hex={hex}
              hexesPerRow={hexesPerRow}
              updateHex={updateHex}
              showHexPosition={showHexPosition}
            />
          ))}
        </>
      </div>
    </div>
  );
}
