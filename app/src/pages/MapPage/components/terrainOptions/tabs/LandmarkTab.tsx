import { LandmarkBackgrounds, CITY, RUINS } from "@hexforge/common/interfaces/hexInnards/landmarks";

interface LandmarkOption {
  landmark: LandmarkBackgrounds;
  label: string;
}

interface Props {
  isPaintingLandmark: LandmarkBackgrounds | null | "remove";
  toggleLandmark: Function;
}

export default function LandmarkTab({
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
    [
      {
        landmark: RUINS,
        label: "Ruins",
      },
    ],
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
                  disabled={isPaintingLandmark === landmark}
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
          disabled={isPaintingLandmark === "remove"}
          onClick={(_) => toggleLandmark("remove")}
          className="delete"
        >
          Remove
        </button>
      </div>
    </div>
  );
}
