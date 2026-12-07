import { type Terrain, type ForestVariations, type TerrainWithSubtype, PLAINS, FOREST, LIGHT, HEAVY, WATER, MOUNTAINS, HILLS, SWAMP } from "../../../interfaces/HexInterfaces/terrain";

interface TerrainOption {
  terrain: Terrain;
  subtype?: ForestVariations;
  label: string;
}

interface Props {
  displayMap: boolean;
  terrainToPaint: TerrainWithSubtype | null;
  toggleTerrain: Function;
}

export default function TerrainTab({
  displayMap,
  terrainToPaint,
  toggleTerrain,
}: Props) {
  const terrainOptions: TerrainOption[][] = [
    [
      {
        terrain: WATER,
        label: "Water",
      },
    ],
    [
      {
        terrain: SWAMP,
        label: "Swamp",
      },
    ],
    [
      {
        terrain: PLAINS,
        label: "Plains",
      },
    ],
    [
      {
        terrain: FOREST,
        subtype: LIGHT,
        label: "Light Forest",
      },
      {
        terrain: FOREST,
        subtype: HEAVY,
        label: "Heavy Forest",
      },
    ],
    [
      {
        terrain: HILLS,
        label: "Hills",
      },
    ],
    [
      {
        terrain: MOUNTAINS,
        label: "Mountains",
      },
    ],
  ];

  return (
    <div>
      {terrainOptions.map((option, index) => {
        return (
          <div key={index}>
            {option.map(({ terrain, subtype, label }) => {
              return (
                <button
                  key={label}
                  onClick={(_) => toggleTerrain(terrain, subtype)}
                  disabled={
                    (terrainToPaint?.background === terrain &&
                      terrainToPaint?.subtype === subtype) ||
                    displayMap
                  }
                >
                  {label}
                </button>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
