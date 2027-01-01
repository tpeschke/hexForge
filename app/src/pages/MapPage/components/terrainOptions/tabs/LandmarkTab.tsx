import {
  LandmarkBackgrounds,
  CITY,
  RUINS,
  LAKE,
  LAKES,
} from "@hexforge/common/interfaces/hexInnards/landmarks";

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
    [
      {
        landmark: LAKE,
        label: "Lake",
      },
      {
        landmark: LAKES,
        label: "Lakes",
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
    <div className="landmark-tab">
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
      <div className="delete-justification">
        <button
          disabled={isPaintingLandmark === "remove"}
          onClick={(_) => toggleLandmark("remove")}
          className="delete"
        >
          Remove
        </button>
      </div>
      <p className="landmark-lake-tip">
        Hover over the bottom of a landmark to reveal the name input.
      </p>
      <p className="landmark-lake-tip">
        Lake / Lakes sit on land hexes. Use the Water tab's Coastline tool to set how ragged their shores are.
      </p>
    </div>
  );
}
