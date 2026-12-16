import {
  COASTLINE_LEVELS,
  DEFAULT_COASTLINE,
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
import type { CoastlinePaintValue } from "../../../utilities/updateCoastline";

interface WaterOption {
  terrain: Terrain;
  subtype?: SubtypeTypes;
  label: string;
}

interface Props {
  terrainToPaint: TerrainWithSubtype | null;
  toggleTerrain: (terrain: Terrain, subtype?: SubtypeTypes) => void;
  coastlineToPaint: CoastlinePaintValue | null;
  toggleCoastline: (value: CoastlinePaintValue | null) => void;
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
          <button
            type="button"
            className="coastline-level coastline-remove delete"
            disabled={coastlineToPaint === "remove"}
            onClick={() => toggleCoastline("remove")}
            title="Remove coastline modifier from an edge or island"
          >
            Remove
          </button>
        </div>
        <p>
          1 is smooth and straight; 10 is heavily fjorded. Paint land-facing
          water edges (drag near the shore). Islands get one value for the whole
          island. Use Remove to clear a modifier.
        </p>
      </div>
    </div>
  );
}
