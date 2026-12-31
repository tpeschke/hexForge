import "./TerrainOptions.css";
import { useState } from "react";
import TerrainTab from "./tabs/TerrainTab";
import LandmarkTab from "./tabs/LandmarkTab";
import PathTab from "./tabs/PathTab";
import WaterTab from "./tabs/WaterTab";
import type { PathObject } from "../../hooks/hexHooks";
import { LandmarkBackgrounds } from "@hexforge/common/interfaces/hexInnards/landmarks";
import type { CoastlinePaintValue } from "../../utilities/updateCoastline";
import { TerrainWithSubtype, Terrain, SubtypeTypes } from "@hexforge/common/interfaces/hexInnards/terrain";

interface Props {
  terrainToPaint: TerrainWithSubtype | null;
  setTerrainToPaint: Function;
  isPaintingPath: PathObject | null;
  setIsPaintingPath: Function;
  isPaintingLandmark: LandmarkBackgrounds | null | "remove";
  setIsPaintingLandmark: Function;
  coastlineToPaint: CoastlinePaintValue | null;
  setCoastlineToPaint: Function;
  isRemovingIslands: boolean;
  setIsRemovingIslands: Function;
  addLabel: Function;
}

export default function TerrainOptions({
  terrainToPaint,
  setTerrainToPaint,
  isPaintingPath,
  setIsPaintingPath,
  isPaintingLandmark,
  setIsPaintingLandmark,
  coastlineToPaint,
  setCoastlineToPaint,
  isRemovingIslands,
  setIsRemovingIslands,
  addLabel,
}: Props) {
  const [tab, setTab] = useState<0 | 1 | 2 | 3>(1);

  const toggleTerrain = (terrain: Terrain, subtype?: SubtypeTypes) => {
    setIsPaintingPath(null);
    setIsPaintingLandmark(null);
    setCoastlineToPaint(null);
    setIsRemovingIslands(false);

    setTerrainToPaint({
      background: terrain,
      subtype,
    });
  };

  const togglePath = (option: PathObject) => {
    setTerrainToPaint(null);
    setIsPaintingLandmark(null);
    setCoastlineToPaint(null);
    setIsRemovingIslands(false);

    setIsPaintingPath(option);
  };

  const toggleLandmark = (landmark: LandmarkBackgrounds) => {
    setTerrainToPaint(null);
    setIsPaintingPath(null);
    setCoastlineToPaint(null);
    setIsRemovingIslands(false);

    setIsPaintingLandmark(landmark);
  };

  const toggleCoastline = (value: CoastlinePaintValue | null) => {
    setTerrainToPaint(null);
    setIsPaintingPath(null);
    setIsPaintingLandmark(null);
    setIsRemovingIslands(false);
    setCoastlineToPaint(value);
  };

  const toggleRemoveIslands = () => {
    setTerrainToPaint(null);
    setIsPaintingPath(null);
    setIsPaintingLandmark(null);
    setCoastlineToPaint(null);
    setIsRemovingIslands(true);
  };

  return (
    <>
      <div className="tab-window">
        <div className="tab-control">
          <button
            disabled={tab === 0}
            onClick={(_) => setTab(0)}
          >
            Water
          </button>
          <button
            disabled={tab === 1}
            onClick={(_) => setTab(1)}
          >
            Terrain
          </button>
          <button
            disabled={tab === 2}
            onClick={(_) => setTab(2)}
          >
            Landmarks
          </button>
          <button
            disabled={tab === 3}
            onClick={(_) => setTab(3)}
          >
            Paths
          </button>
        </div>
        <div className="tab-to-display">
          {tab === 0 && (
            <WaterTab
              terrainToPaint={terrainToPaint}
              toggleTerrain={toggleTerrain}
              coastlineToPaint={coastlineToPaint}
              toggleCoastline={toggleCoastline}
              isRemovingIslands={isRemovingIslands}
              toggleRemoveIslands={toggleRemoveIslands}
            />
          )}
          {tab === 1 && (
            <TerrainTab
              terrainToPaint={terrainToPaint}
              toggleTerrain={toggleTerrain}
            />
          )}
          {tab === 2 && (
            <LandmarkTab
              isPaintingLandmark={isPaintingLandmark}
              toggleLandmark={toggleLandmark}
            />
          )}
          {tab === 3 && (
            <PathTab
              isPaintingPath={isPaintingPath}
              togglePath={togglePath}
            />
          )}
        </div>
      </div>
      <div className="label-options">
        <button
          className="h1"
          onClick={(_) => addLabel("h1")}
        >
          Region Label
        </button>
        <button
          className="h2"
          onClick={(_) => addLabel("h2")}
        >
          Area Label
        </button>
        <button
          className="h3"
          onClick={(_) => addLabel("h3")}
        >
          Location Label
        </button>

        <p>
          While hovering over a label, grab the gold circle to move it around
        </p>
      </div>
    </>
  );
}
