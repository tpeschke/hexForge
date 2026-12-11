import HexInfo from "@hexforge/common/interfaces/hex";
import { RawMap, RenderedMap } from "@hexforge/common/interfaces/map";
import { useMemo, useState } from "react";
import { getHelper, postHelper } from "../../../utils/requestHelper";
import { renderMapURL } from "../../../../frontend-config";

type HookReturn = [
  [RenderedMap | null],
  [boolean, Function],
  [boolean, Function]
];

export default function mapHooks(
  seed: number,
  dimensions: { rows: number, hexesPerRow: number },
  rawHexes: HexInfo[],
  setIsPainting: Function
): HookReturn {
  const [renderedMap, setRenderedMap] = useState<RenderedMap | null>(null);

  const [displayMap, setDisplayMap] = useState(false);
  const [showHexOnDisplay, setShowHexOnDisplay] = useState(false)

  const toggleDisplayMap = () => {
    if (!displayMap) {
      setIsPainting(false);
      setShowHexOnDisplay(false)
      drawMap()
    }

    setDisplayMap(!displayMap);
  };

  const drawMap = () => {
    setRenderedMap(null)

    const rawMapData: RawMap = {
      name: 'placeholder',
      seed, dimensions,
      hexes: rawHexes
    }

    postHelper(renderMapURL, rawMapData).then(data => {
      setRenderedMap(data)
    })
    
  }

  return [
    [renderedMap],
    [displayMap, toggleDisplayMap],
    [showHexOnDisplay, setShowHexOnDisplay]
  ];
}
