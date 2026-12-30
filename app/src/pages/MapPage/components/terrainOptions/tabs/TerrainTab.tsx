import { FOREST, HEAVY, HILLS, LIGHT, MOUNTAINS, PLAINS, MARSH, SubtypeTypes, Terrain, TerrainWithSubtype } from '@hexforge/common/interfaces/hexInnards/terrain'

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
        terrain: MARSH,
        label: "Marsh",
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
      {
        terrain: HILLS,
        subtype: FOREST,
        label: "Hills, Forested",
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
