import {
  LandmarkBackgrounds,
  CITY,
  RUINS,
  isLakeLandmark,
} from '@hexforge/common/interfaces/hexInnards/landmarks';
import { SubtypeTypes } from '@hexforge/common/interfaces/hexInnards/terrain';
import './LandmarkDisplay.css'
import cityDefault from "./landmarkImages/city.png";
import ruinsDefault from "./landmarkImages/ruins.png";

interface Props {
  landmark?: LandmarkBackgrounds | null;
  terrain: string | null;
  subtype?: SubtypeTypes;
  /** Extra class on the wrapper (e.g. island glyph stacking). */
  className?: string;
}

export default function LandmarkDisplay({
  landmark,
  terrain,
  subtype,
  className,
}: Props) {

  const getLandmarkImage = (landmark?: LandmarkBackgrounds | null) => {
    switch (landmark) {
      case CITY:
        return cityDefault;
      case RUINS:
        return ruinsDefault;
      default:
        return null;
    }
  };

  const landmarkImage = getLandmarkImage(landmark);
  // Lake / Lakes use paint-view water markers, not the sprite icon slot.
  const showLandmarkIcon = !!landmark && !isLakeLandmark(landmark);

  let landmarkComponent = <></>
  if (showLandmarkIcon) {
    landmarkComponent = (
      <div
        className="icon landmark-image"
        style={{
          background: `#222 url(${landmarkImage}) center / 100% auto no-repeat`,
        }}
      ></div>
    )
  }

  let terrainComponent = <></>
  if (terrain && (subtype && subtype === 'heavy')) {
    terrainComponent = (
      <>
        <div
          className={"icon terrain-image left"}
          style={{
            background: `no-repeat center/100% url("${terrain}")`,
            opacity: 0.75
          }}
        ></div>
        <div
          className={"icon terrain-image center"}
          style={{
            background: `no-repeat center/150% url("${terrain}")`,
            opacity: 0.75
          }}
        ></div>
        <div
          className={"icon terrain-image right"}
          style={{
            background: `no-repeat center/100% url("${terrain}")`,
            opacity: 0.75
          }}
        ></div>
      </>
    )
  } else if (terrain) {
    terrainComponent = (
      <div
        className={"icon terrain-image" + (showLandmarkIcon ? ' left' : '')}
        style={{
          background: `no-repeat center/100% url("${terrain}")`,
          opacity: 0.75
        }}
      ></div>
    )
  }

  const wrapperClass = ["landmark-display", className].filter(Boolean).join(" ");

  return (
    <div className={wrapperClass}>
      {terrainComponent}
      {landmarkComponent}
    </div>
  );
}
