import { ARCHIPELAGO, FOREST, HEAVY, HILLS, ISLAND, ISLANDS, LIGHT, MOUNTAINS, PLAINS, SWAMP, SubtypeTypes, Terrain, TerrainWithSubtype, WATER } from '@hexforge/common/interfaces/hexInnards/terrain'

interface TerrainOption {
  terrain: Terrain;
  subtype?: SubtypeTypes;
  label: string;
}

interface Props {
  terrainToPaint: TerrainWithSubtype | null;
  toggleTerrain: Function;
}

export default function TerrainTab({
  terrainToPaint,
  toggleTerrain,
}: Props) {
  const terrainOptions: TerrainOption[][] = [
    [
      {
        terrain: WATER,
        label: "Water",
      },
      {
        terrain: WATER,
        subtype: ISLAND,
        label: "Island",
      },
      {
        terrain: WATER,
        subtype: ISLANDS,
        label: "Large Island",
      },
      {
        terrain: WATER,
        subtype: ARCHIPELAGO,
        label: "Archipelago",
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
                      terrainToPaint?.subtype === subtype)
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
