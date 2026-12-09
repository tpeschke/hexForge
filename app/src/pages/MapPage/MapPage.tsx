import './MapPage.css'
import MapBorder from "./components/Map/MapBorder";
import Map from "./components/Map/Map";
import TerrainOptions from "./components/terrainOptions/TerrainOptions";
import hexHooks from "./hooks/hexHooks";
import labelHooks from "./hooks/labelHooks";
import mapHooks from "./hooks/mapHooks";
import { useEffect } from "react";
import DisplayOptions from './components/terrainOptions/DisplayOptions';

interface Props {

}

export default function MapPage({ }: Props) {
  const rows = 15
  const hexesPerRow = 7

  const [
    [hexes, renderedHexes, updateHex, setRenderedHexes],
    [
      isPainting,
      setIsPainting,
      isPaintingPath,
      setIsPaintingPath,
      isPaintingLandmark,
      setIsPaintingLandmark,
    ],
    [terrainToPaint, setTerrainToPaint],
  ] = hexHooks(rows, hexesPerRow);

  const [displayMap, seed, rerenderDrawnMap, toggleDisplayMap, showHexOnDisplay, setShowHexOnDisplay] = mapHooks(
    hexes,
    setRenderedHexes,
    setIsPainting
  );

  const [labels, addLabel, editLabel, deleteLabel] = labelHooks();

  useEffect((): any => {
    document.addEventListener("keydown", handleKeyDown, true);

    return () => document.removeEventListener("keydown", handleKeyDown, true);
  });

  const handleKeyDown = (event: any) => {
    if (event.key === "1") {
      toggleDisplayMap();
    } else if (event.key === "2" && displayMap) {
      rerenderDrawnMap();
    }
  };

  return (
    <div className={"map-edit" + (isPainting ? ' painting-cursor' : '')}>
      <div className="render-button">
        {!displayMap && <p>Click and Hold Over Map to Paint</p>}

        {displayMap && (
          <button onClick={(_) => rerenderDrawnMap()}>Redraw Map</button>
        )}

        <button onClick={(_) => toggleDisplayMap()}>
          {!isPainting
            ? `Toggle ${displayMap ? "Hex" : "Map"} View`
            : "Painting..."}
        </button>
      </div>

      <MapBorder
        rows={rows}
        hexesPerRow={hexesPerRow}>
        <Map
          seed={seed}
          displayMap={displayMap}
          hexes={hexes}
          renderedHexes={renderedHexes}
          labels={labels}
          rows={rows}
          hexesPerRow={hexesPerRow}
          setIsPainting={setIsPainting}
          updateHex={updateHex}
          editLabel={editLabel}
          deleteLabel={deleteLabel}
          showHexOnDisplay={showHexOnDisplay}
        />
      </MapBorder>

      {displayMap ? (
        <div className="terrain-palette">
          <DisplayOptions
            showHexOnDisplay={showHexOnDisplay}
            setShowHexOnDisplay={setShowHexOnDisplay}
          />
        </div>
      ) : (
        <div className="terrain-palette">
          <TerrainOptions
            terrainToPaint={terrainToPaint}
            setTerrainToPaint={setTerrainToPaint}
            isPaintingPath={isPaintingPath}
            setIsPaintingPath={setIsPaintingPath}
            isPaintingLandmark={isPaintingLandmark}
            setIsPaintingLandmark={setIsPaintingLandmark}
            addLabel={addLabel}
          />
        </div>
      )}

      <div className="shortcuts">
        <h2>Shortcuts</h2>
        <div>
          <div>
            <p>Shift + Wheel: Scroll Horizontally</p>
            <p>Wheel: Scroll Vertically</p>
          </div>
          <div>
            <p>- : Zoom In</p>
            <p>+ or = : Zoom Out</p>
            <p>~ or ` : Reset Zoom</p>
          </div>
          <div>
            <p>1 : Toggle Hex / Map View</p>
            {!displayMap && <p>2 : Toggle Show / Hide Hex Positions</p>}
            {displayMap && <p>2 : Redraw Map</p>}
          </div>
        </div>
      </div>
    </div >
  );
}
