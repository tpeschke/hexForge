import {
  COASTLINE_LEVELS,
  DEFAULT_COASTLINE,
} from "@hexforge/common/interfaces/hexInnards/coastline";
import {
  ARCHIPELAGO,
  ISLAND,
  ISLANDS,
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
  isRemovingIslands: boolean;
  toggleRemoveIslands: () => void;
}

const WATER_OPTIONS: WaterOption[] = [
  { terrain: WATER, label: "Water" },
];

const ISLAND_OPTIONS: WaterOption[] = [
  { terrain: WATER, subtype: ISLAND, label: "Island" },
  { terrain: WATER, subtype: ISLANDS, label: "Large Island" },
  { terrain: WATER, subtype: ARCHIPELAGO, label: "Archipelago" },
]

export default function WaterTab({
  terrainToPaint,
  toggleTerrain,
  coastlineToPaint,
  toggleCoastline,
  isRemovingIslands,
  toggleRemoveIslands,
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
              !isRemovingIslands &&
              terrainToPaint?.background === terrain &&
              terrainToPaint?.subtype === subtype
            }
          >
            {label}
          </button>
        ))}
      </div>

      <div className="water-type-row">
        {ISLAND_OPTIONS.map(({ terrain, subtype, label }) => (
          <button
            key={label}
            type="button"
            onClick={() => toggleTerrain(terrain, subtype)}
            disabled={
              !isRemovingIslands &&
              terrainToPaint?.background === terrain &&
              terrainToPaint?.subtype === subtype
            }
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          className="delete coastline-remove"
          disabled={isRemovingIslands}
          onClick={() => toggleRemoveIslands()}
          title="Turn Island, Large Island, and Archipelago hexes back into water"
        >
          Remove Islands
        </button>
      </div>

      <div className="coastline-section">
        <h3 className="coastline-heading">Coastline</h3>
        <div className="coastline-levels">
          {COASTLINE_LEVELS.map((level) => (
            <button
              key={level.value}
              type="button"
              disabled={coastlineToPaint === level.value}
              onClick={() => toggleCoastline(level.value)}
              title={
                level.value === 1
                  ? "1 — smooth / straight"
                  : level.value === 10
                    ? "10 — heavily fjorded"
                    : `${level.value} — default look`
              }
            >
              {level.label}
            </button>
          ))}
          <button
            type="button"
            className="coastline-remove delete"
            disabled={coastlineToPaint === "remove"}
            onClick={() => toggleCoastline("remove")}
            title="Remove coastline modifier from an edge or island"
          >
            Random
          </button>
        </div>
        <p>
          Paint land-facing water edges (drag near the shore).
        </p>
        <p>Islands and landmark lakes (Lake / Lakes) get one coastline value for the whole body of water.</p>
      </div>
    </div>
  );
}
