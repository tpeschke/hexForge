import "./TerrainOptions.css";
import { useState } from "react";
import TerrainTab from "./tabs/TerrainTab";
import LandmarkTab from "./tabs/LandmarkTab";
import PathTab from "./tabs/PathTab";
import type { PathObject } from "../../hooks/hexHooks";
import type { LandmarkBackgrounds } from "../../interfaces/HexInterfaces/landmark";
import type { TerrainWithSubtype, Terrain, SubtypeTypes } from "../../interfaces/HexInterfaces/terrain";

interface Props {
  displayMap: boolean;
  terrainToPaint: TerrainWithSubtype | null;
  setTerrainToPaint: Function;
  isPaintingPath: PathObject | null;
  setIsPaintingPath: Function;
  isPaintingLandmark: LandmarkBackgrounds | null | "remove";
  setIsPaintingLandmark: Function;
  addLabel: Function;
}

export default function TerrainOptions({
  displayMap,
  terrainToPaint,
  setTerrainToPaint,
  isPaintingPath,
  setIsPaintingPath,
  isPaintingLandmark,
  setIsPaintingLandmark,
  addLabel,
}: Props) {
  const [tab, setTab] = useState<0 | 1 | 2>(0);

  const toggleTerrain = (terrain: Terrain, subtype?: SubtypeTypes) => {
    setIsPaintingPath(null);
    setIsPaintingLandmark(null);

    setTerrainToPaint({
      background: terrain,
      subtype,
    });
  };

  const togglePath = (option: PathObject) => {
    setTerrainToPaint(null);
    setIsPaintingLandmark(null);

    setIsPaintingPath(option);
  };

  const toggleLandmark = (landmark: LandmarkBackgrounds) => {
    setTerrainToPaint(null);
    setIsPaintingPath(null);

    setIsPaintingLandmark(landmark);
  };

  return (
    <>
      <div className={"terrain-palette" + (displayMap ? " disabled" : "")}>
        <div className="tab-window">
          <div className="tab-control">
            <button
              disabled={displayMap || tab === 0}
              onClick={(_) => setTab(0)}
            >
              Terrain
            </button>
            <button
              disabled={displayMap || tab === 1}
              onClick={(_) => setTab(1)}
            >
              Landmarks
            </button>
            <button
              disabled={displayMap || tab === 2}
              onClick={(_) => setTab(2)}
            >
              Paths
            </button>
          </div>
          <div className="tab-to-display">
            {tab === 0 && (
              <TerrainTab
                displayMap={displayMap}
                terrainToPaint={terrainToPaint}
                toggleTerrain={toggleTerrain}
              />
            )}
            {tab === 1 && (
              <LandmarkTab
                displayMap={displayMap}
                isPaintingLandmark={isPaintingLandmark}
                toggleLandmark={toggleLandmark}
              />
            )}
            {tab === 2 && (
              <PathTab
                displayMap={displayMap}
                isPaintingPath={isPaintingPath}
                togglePath={togglePath}
              />
            )}
          </div>
        </div>
        <div className="label-options">
          <button
            disabled={displayMap}
            className="h1"
            onClick={(_) => addLabel("h1")}
          >
            H1 Label
          </button>
          <button
            disabled={displayMap}
            className="h2"
            onClick={(_) => addLabel("h2")}
          >
            H2 Label
          </button>

          <p className={displayMap ? "disabled" : ""}>
            While hovering over a label, grab the gold circle to move it around
          </p>
        </div>
      </div>
    </>
  );
}
