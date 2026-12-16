import {
  COASTLINE_LEVELS,
  DEFAULT_COASTLINE,
  type CoastlineRoughness,
} from "@hexforge/common/interfaces/hexInnards/coastline";
import {
  ARCHIPELAGO,
  ISLAND,
  ISLANDS,
  SWAMP,
  SubtypeTypes,
  Terrain,
  TerrainWithSubtype,
  WATER,
} from "@hexforge/common/interfaces/hexInnards/terrain";

interface WaterOption {
  terrain: Terrain;
  subtype?: SubtypeTypes;
  label: string;
}

interface Props {
  terrainToPaint: TerrainWithSubtype | null;
  toggleTerrain: (terrain: Terrain, subtype?: SubtypeTypes) => void;
  coastlineToPaint: CoastlineRoughness | null;
  toggleCoastline: (roughness: CoastlineRoughness | null) => void;
}

const WATER_OPTIONS: WaterOption[] = [
  { terrain: WATER, label: "Water" },
  { terrain: WATER, subtype: ISLAND, label: "Island" },
  { terrain: WATER, subtype: ISLANDS, label: "Large Island" },
  { terrain: WATER, subtype: ARCHIPELAGO, label: "Archipelago" },
  { terrain: SWAMP, label: "Swamp" },
];

export default function WaterTab({
  terrainToPaint,
  toggleTerrain,
  coastlineToPaint,
  toggleCoastline,
}: Props) {
  return (
    <div className="water-tab">
      <div className="water-type-row">
        {WATER_OPTIONS.map(({ terrain, subtype, label }) => (
          <button
            key={label}
            type="button"
            onClick={() => toggleTerrain(terrain, subtype)}
            disabled={
              terrainToPaint?.background === terrain &&
              terrainToPaint?.subtype === subtype
            }
          >
            {label}
          </button>
        ))}
      </div>

      <div className="coastline-section">
        <h3 className="coastline-heading">Coastline</h3>
        <div className="coastline-levels">
          {COASTLINE_LEVELS.map((level) => (
            <button
              key={level}
              type="button"
              className="coastline-level"
              disabled={coastlineToPaint === level}
              onClick={() => toggleCoastline(level)}
              title={
                level === 1
                  ? "1 — smooth / straight"
                  : level === 10
                    ? "10 — heavily fjorded"
                    : level === DEFAULT_COASTLINE
                      ? `${level} — default look`
                      : `Coastline roughness ${level}`
              }
            >
              {level}
            </button>
          ))}
        </div>
        <p>
          1 is smooth and straight; 10 is heavily fjorded. Paint water edges by
          facing (click near the shore). Islands get one value for the whole
          island.
        </p>
      </div>
    </div>
  );
}
