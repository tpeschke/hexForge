import "./Map.css";
import PaintableHex from "./components/paintableHex/PaintableHex";
import type Label from "../../interfaces/LabelInfo";
import EditableLabel from "./components/EditableLabel";
import LandmarkLabelOverlay from "./components/LandmarkLabelOverlay";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import DisplayHex from "./components/displayHex/DisplayHex";
import { getMapSize } from "./components/utils/multiplicationAmounts";
import HexInfo from '@hexforge/common/interfaces/hex'
import { RenderedMap } from "@hexforge/common/interfaces/map";
import {
  MapLoadProvider,
  MapLoadSync,
  MapLoadingOverlay,
} from "./components/displayHex/mapLoad";

interface Props {
  rawHexes: HexInfo[];
  renderedMap: RenderedMap | null;
  loadId: number;
  renderError: string | null;
  labels: Label[];
  displayMap: boolean;
  rows: number;
  hexesPerRow: number;
  setIsPainting: Function;
  updateHex: Function;
  updateLandmarkLabel: (id: string, landmarkLabel: string) => void;
  editLabel: Function;
  deleteLabel: Function;
  showHexOnDisplay: boolean
}

export default function Map({
  rawHexes,
  renderedMap,
  loadId,
  renderError,
  labels,
  displayMap,
  rows,
  hexesPerRow,
  updateHex,
  updateLandmarkLabel,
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

  const { container } = getMapSize(rows, hexesPerRow)

  if (displayMap) {
    return (
      <MapLoadProvider key={loadId}>
        <div className="map-view-root">
          <MapLoadSync renderedMap={renderedMap} renderError={renderError} />
          <MapLoadingOverlay />
          <DisplayHex
            renderedMap={renderedMap}
            labels={labels}
            rows={rows}
            hexesPerRow={hexesPerRow}
            showHexOnDisplay={showHexOnDisplay}
          />
        </div>
      </MapLoadProvider>
    )
  }

  return (
    <>
      <div
        className="container"
        ref={shellDiv}
        style={container}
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
          {rawHexes.map((hex) => (
            <PaintableHex
              key={hex.id}
              hex={hex}
              allHexes={rawHexes}
              hexesPerRow={hexesPerRow}
              updateHex={updateHex}
              showHexPosition={showHexPosition}
            />
          ))}
          {rawHexes
            .filter((hex) => hex.groundCover.landmark)
            .map((hex) => (
              <LandmarkLabelOverlay
                key={`${hex.id}-landmark-label`}
                hex={hex}
                hexesPerRow={hexesPerRow}
                updateLandmarkLabel={updateLandmarkLabel}
              />
            ))}
        </>
      </div>
    </>
  );
}
