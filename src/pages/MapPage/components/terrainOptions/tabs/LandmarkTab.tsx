import { CITY, type LandmarkBackgrounds } from "../../../interfaces/HexInterfaces/landmark";

interface LandmarkOption {
  landmark: LandmarkBackgrounds;
  label: string;
}

interface Props {
  displayMap: boolean;
  isPaintingLandmark: LandmarkBackgrounds | null | "remove";
  toggleLandmark: Function;
}

export default function LandmarkTab({
  displayMap,
  isPaintingLandmark,
  toggleLandmark,
}: Props) {
  const landmarkOptions: LandmarkOption[][] = [
    [
      {
        landmark: CITY,
        label: "City",
      },
    ],
    // [
    //   {
    //     landmark: RUINS,
    //     label: "Ruins",
    //   },
    // ],
    // [
    //   {
    //     landmark: TOWER,
    //     label: "Tower",
    //   },
    // ],
  ];

  return (
    <div>
      {landmarkOptions.map((option, index) => {
        return (
          <div key={index}>
            {option.map(({ landmark, label }) => {
              return (
                <button
                  key={landmark}
                  disabled={isPaintingLandmark === landmark || displayMap}
                  onClick={(_) => toggleLandmark(landmark)}
                >
                  {label}
                </button>
              );
            })}
          </div>
        );
      })}
      <div>
        <button
          disabled={isPaintingLandmark === "remove" || displayMap}
          onClick={(_) => toggleLandmark("remove")}
          className="delete"
        >
          Remove
        </button>
      </div>
    </div>
  );
}
