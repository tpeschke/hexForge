import "./Map.css";
import type HexInfo from "../../interfaces/HexInfo";
import PaintableHex from "./components/paintableHex/PaintableHex";
import type Label from "../../interfaces/LabelInfo";
import EditableLabel from "./components/EditableLabel";
import { useEffect, useRef, useState, type MouseEvent } from "react";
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
  showHexOnDisplay: boolean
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
  showHexOnDisplay
}: Props) {
  const [showHexPosition, setShowHexPosition] = useState(false);

  const shellDiv = useRef<HTMLDivElement>(null);

  // The label being dragged, and where the cursor grabbed it
  const [dragging, setDragging] = useState<{
    id: Label["id"];
    x: number;
    y: number;
  } | null>(null);

  // Cursor position in the map's own (unzoomed) pixels
  const getCursorPosition = (event: MouseEvent) => {
    const shell = shellDiv.current!;
    const rect = shell.getBoundingClientRect();

    return {
      x: ((event.clientX - rect.left) / rect.width) * shell.offsetWidth,
      y: ((event.clientY - rect.top) / rect.height) * shell.offsetHeight,
    };
  };

  const startDragging = (event: MouseEvent, label: Label) => {
    const cursor = getCursorPosition(event);

    setDragging({
      id: label.id,
      x: cursor.x - label.left,
      y: cursor.y - label.top,
    });
  };

  const onMouseMove = (event: MouseEvent) => {
    if (!dragging) return;

    // The button was released outside the map
    if ((event.buttons & 1) === 0) {
      setDragging(null);
      return;
    }

    const cursor = getCursorPosition(event);

    editLabel(dragging.id, {
      top: cursor.y - dragging.y,
      left: cursor.x - dragging.x,
    });

    event.stopPropagation();
    event.preventDefault();
  };

  const onMouseUp = () => {
    setDragging(null);
    setIsPainting(false);
  };

  const handleKeyDown = (event: any) => {
    if (event.key === "2" && !displayMap) {
      setShowHexPosition(!showHexPosition);
    }
  };

  useEffect((): any => {
    document.addEventListener("keydown", handleKeyDown, false);

    return () => document.removeEventListener("keydown", handleKeyDown, false);
  });

  if (displayMap) {
    return (
      <DisplayHex
        seed={seed}
        renderedHexes={renderedHexes}
        labels={labels}
        rows={rows}
        hexesPerRow={hexesPerRow}
        showHexOnDisplay={showHexOnDisplay}
      />
    )
  }

  return (
    <>
      <div
        className="container"
        ref={shellDiv}
        style={{
          height: `${rows * heightMultipler}px`,
          width: `${hexesPerRow * widthMultipler}px`,
        }}
        onMouseDown={(_) => setIsPainting(true)}
        onMouseMove={onMouseMove}
        onMouseUp={onMouseUp}
      >
        <>
          {labels.map((label) => (
            <EditableLabel
              key={label.id}
              label={label}
              editLabel={editLabel}
              deleteLabel={deleteLabel}
              startDragging={startDragging}
              dragging={label.id === dragging?.id}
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
