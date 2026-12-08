import "./Map.css";
import type HexInfo from "../../interfaces/HexInfo";
import PaintableHex from "./components/paintableHex/PaintableHex";
import type Label from "../../interfaces/LabelInfo";
import EditableLabel from "./components/EditableLabel";
import { useEffect, useState } from "react";
import DisplayHex from "./components/displayHex/DisplayHex";
import { heightMultipler, widthMultipler } from "./components/utils/multiplicationAmounts";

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

  const handleKeyDown = (event: any) => {
    if (event.key === "2" && !displayMap) {
      setShowHexPosition(!showHexPosition);
    }
  };

  useEffect((): any => {
    document.addEventListener("keydown", handleKeyDown, true);

    return () => document.removeEventListener("keydown", handleKeyDown, true);
  });

  if (displayMap) {
    return <DisplayHex seed={seed} renderedHexes={renderedHexes} labels={labels} rows={rows} hexesPerRow={hexesPerRow} />
  }

  return (
    <>
      <div
        className="container"
        style={{
          height: `${rows * heightMultipler}px`,
          width: `${hexesPerRow * widthMultipler}px`,
        }}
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
    </>
  );
}
