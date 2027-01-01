import './MapPage.css'
import MapBorder from "./components/Map/MapBorder";
import Map from "./components/Map/Map";
import TerrainOptions from "./components/terrainOptions/TerrainOptions";
import hexHooks from "./hooks/hexHooks";
import labelHooks from "./hooks/labelHooks";
import mapHooks from "./hooks/mapHooks";
import { useEffect } from "react";
import DisplayOptions from './components/terrainOptions/DisplayOptions';

interface Props { }

export default function MapPage({ }: Props) {
  const rows = 15
  const hexesPerRow = 7

  const [
    [rawHexes, updateHex, updateLandmarkLabel],
    [
      isPainting,
      setIsPainting,
      isPaintingPath,
      setIsPaintingPath,
      isPaintingLandmark,
      setIsPaintingLandmark,
      coastlineToPaint,
      setCoastlineToPaint,
      isRemovingIslands,
      setIsRemovingIslands,
    ],
    [terrainToPaint, setTerrainToPaint],
  ] = hexHooks(rows, hexesPerRow);

  const [
    [renderedMap, renderMap, loadId, renderError],
    [userSeed, randomSeed, setUserSeed],
    [displayMap, toggleDisplayMap],
    [showHexOnDisplay, setShowHexOnDisplay],
    [showHexPosition, toggleHexPosition]
  ] = mapHooks(
    { rows, hexesPerRow },
    rawHexes,
    setIsPainting
  );

  const seed = userSeed ?? randomSeed

  const [labels, addLabel, editLabel, deleteLabel] = labelHooks();

  useEffect((): any => {
    document.addEventListener("keydown", handleKeyDown, false);
    return () => document.removeEventListener("keydown", handleKeyDown, false);
  });

  const handleKeyDown = (event: any) => {
    if (event.key === "1") {
      toggleDisplayMap();
    } else if (event.key === "2") {
        toggleHexPosition();
      } else if (event.key === "3" && displayMap) {
      renderMap();
    }
  };

  return (
    <div className={"map-edit" + (isPainting ? ' painting-cursor' : '')}>
      <div className="render-button">
        {!displayMap && <p>Click and Hold Over Map to Paint</p>}

        {(displayMap && !userSeed) && (
          <div>
            <button onClick={(_) => renderMap()}>Redraw Map</button>
          </div>
        )}
        {(displayMap && userSeed) && (
          <div>
            <button onClick={(_) => setUserSeed(null)}>Generate New Seed</button>
          </div>
        )}

        {displayMap ? (
          <span className='seed-display'>
            <p>
              {seed}
              {userSeed ? (
                <i className="fa-solid fa-lock" onClick={(_) => setUserSeed(null)}></i>
              ) : (
                <i className="fa-solid fa-lock-open" onClick={(_) => setUserSeed(seed)}></i>
              )}
            </p>
          </span>
        ) : (
          <input type='number' placeholder='Map Seed' value={userSeed ?? ''}
            onKeyDown={(e) => e.stopPropagation()}
            onChange={event => {
              const newSeed = +event.target.value
              setUserSeed(newSeed === 0 ? null : newSeed)
            }} />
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
          displayMap={displayMap}
          rawHexes={rawHexes}
          renderedMap={renderedMap}
          loadId={loadId}
          renderError={renderError}
          labels={labels}
          rows={rows}
          hexesPerRow={hexesPerRow}
          setIsPainting={setIsPainting}
          updateHex={updateHex}
          updateLandmarkLabel={updateLandmarkLabel}
          editLabel={editLabel}
          deleteLabel={deleteLabel}
          showHexOnDisplay={showHexOnDisplay}
          showHexPosition={showHexPosition}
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
            coastlineToPaint={coastlineToPaint}
            setCoastlineToPaint={setCoastlineToPaint}
            isRemovingIslands={isRemovingIslands}
            setIsRemovingIslands={setIsRemovingIslands}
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
            <p>+ or = : Zoom In</p>
            <p>- or _ : Zoom Out</p>
            <p>~ or ` : Reset Zoom</p>
          </div>
          <div>
            <p>1 : Toggle Hex / Map View</p>
            <p>2 : Toggle Show / Hide Hex Positions</p>
            <p>3 : Redraw Map</p>
          </div>
        </div>
      </div>
    </div >
  );
}
