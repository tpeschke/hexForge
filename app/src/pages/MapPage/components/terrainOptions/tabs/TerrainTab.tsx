import { FOREST, HEAVY, HILLS, LIGHT, MOUNTAINS, PLAINS, MARSH, SubtypeTypes, Terrain, TerrainWithSubtype, EVERGREEN, MIXED } from '@hexforge/common/interfaces/hexInnards/terrain'

interface Option {
  type: 'button' | 'heading'
  label: string;
}

interface TerrainOption extends Option {
  type: 'button',
  terrain: Terrain;
  subtype?: SubtypeTypes;
}

interface TerrainHeading extends Option {
  type: 'heading',
}

interface Props {
  terrainToPaint: TerrainWithSubtype | null;
  toggleTerrain: Function;
}

export default function TerrainTab({
  terrainToPaint,
  toggleTerrain,
}: Props) {
  const terrainOptions: (TerrainOption | TerrainHeading)[][] = [
    [
      {
        type: 'button',
        terrain: MARSH,
        label: "Marsh",
      },
    ],
    [
      {
        type: 'button',
        terrain: PLAINS,
        label: "Plains",
      },
    ],
    [
      {
        type: "heading",
        label: 'Deciduous'
      },
      {
        type: 'button',
        terrain: FOREST,
        subtype: LIGHT,
        label: "Light Forest",
      },
      {
        type: 'button',
        terrain: FOREST,
        subtype: HEAVY,
        label: "Heavy Forest",
      },
      {
        type: "heading",
        label: 'Evergreen'
      },
      {
        type: 'button',
        terrain: EVERGREEN,
        subtype: LIGHT,
        label: "Light Forest",
      },
      {
        type: 'button',
        terrain: EVERGREEN,
        subtype: HEAVY,
        label: "Heavy Forest",
      },
      {
        type: "heading",
        label: 'Mixed'
      },
            {
        type: 'button',
        terrain: MIXED,
        subtype: LIGHT,
        label: "Light Forest",
      },
      {
        type: 'button',
        terrain: MIXED,
        subtype: HEAVY,
        label: "Heavy Forest",
      },
    ],
    [
      {
        type: 'button',
        terrain: HILLS,
        label: "Hills",
      },
      {
        type: "heading",
        label: 'Deciduous'
      },
      {
        type: 'button',
        terrain: HILLS,
        subtype: FOREST,
        label: "Hills, Forested",
      },
      {
        type: "heading",
        label: 'Evergreen'
      },
      {
        type: 'button',
        terrain: HILLS,
        subtype: EVERGREEN,
        label: "Hills, Forested",
      },
      {
        type: "heading",
        label: 'Mixed'
      },
      {
        type: 'button',
        terrain: HILLS,
        subtype: MIXED,
        label: "Hills, Forested",
      },
    ],
    [
      {
        type: 'button',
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
            {option.map((option, indexOption) => {
              const { type, label } = option
              if (type === 'button') {
                const { terrain, subtype } = option
                return (
                  <button
                    key={terrain + label + indexOption}
                    onClick={(_) => toggleTerrain(terrain, subtype)}
                    disabled={
                      (terrainToPaint?.background === terrain &&
                        terrainToPaint?.subtype === subtype)
                    }
                  >
                    {label}
                  </button>
                );
              } else if (type === 'heading') {
                return (
                  <label key={label}>
                    {label}
                  </label>
                )
              }
            })}
          </div>
        );
      })}
    </div>
  );
}
