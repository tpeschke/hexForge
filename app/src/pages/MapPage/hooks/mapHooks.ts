import HexInfo from "@hexforge/common/interfaces/hex";
import { RawMap, RenderedMap } from "@hexforge/common/interfaces/map";
import { useEffect, useMemo, useState } from "react";
import { postHelper } from "../../../utils/requestHelper";
import { renderMapURL } from "../../../../frontend-config";

type HookReturn = [
  [RenderedMap | null, () => void, number, string | null],
  [number | null, number, (seed: number | null) => void],
  [boolean, () => void],
  [boolean, (show: boolean) => void],
  [boolean, () => void]
];

export default function mapHooks(
  dimensions: { rows: number; hexesPerRow: number },
  rawHexes: HexInfo[],
  setIsPainting: Function
): HookReturn {
  const [renderedMap, setRenderedMap] = useState<RenderedMap | null>(null);
  const [loadId, setLoadId] = useState(0);
  const [renderError, setRenderError] = useState<string | null>(null);

  const [displayMap, setDisplayMap] = useState(false);
  const [showHexPosition, setShowHexPosition] = useState(false);
  const [showHexOnDisplay, setShowHexOnDisplay] = useState(false);

  const [userSeed, setUserSeed] = useState<number | null>(null);
  const [toggleSeedRandomSeed, setToggleSeedRandomSeed] = useState(false);

  const randomSeed = useMemo(
    () => Math.floor(Math.random() * 100000),
    [toggleSeedRandomSeed]
  );

  const toggleHexPosition = () => {
    if (!showHexOnDisplay && !showHexOnDisplay) { setShowHexOnDisplay(true) }
    setShowHexPosition(!showHexPosition)
  }

  const toggleDisplayMap = () => {
    if (!displayMap) {
      setIsPainting(false);
      setShowHexOnDisplay(false);
      renderMap();
    }

    setDisplayMap(!displayMap);
  };

  const renderMap = () => {
    setLoadId((id) => id + 1);
    setRenderedMap(null);
    setRenderError(null);
    setToggleSeedRandomSeed(!toggleSeedRandomSeed);

    const rawMapData: RawMap = {
      name: "placeholder",
      seed: userSeed ?? randomSeed,
      dimensions,
      hexes: rawHexes,
    };

    postHelper(renderMapURL, rawMapData)
      .then((data) => {
        if (!data || data.error) {
          setRenderError(
            typeof data?.error === "string"
              ? data.error
              : "Failed to generate map data."
          );
          return;
        }
        setRenderedMap(data);
      })
      .catch(() => {
        setRenderError("Failed to generate map data.");
      });
  };

  return [
    [renderedMap, renderMap, loadId, renderError],
    [userSeed, randomSeed, setUserSeed],
    [displayMap, toggleDisplayMap],
    [showHexOnDisplay, setShowHexOnDisplay],
    [showHexPosition, toggleHexPosition]
  ];
}
