import HexInfo from "@hexforge/common/interfaces/hex";
import { RawMap, RenderedMap } from "@hexforge/common/interfaces/map";
import { useMemo, useState } from "react";
import { postHelper } from "../../../utils/requestHelper";
import { renderMapURL } from "../../../../frontend-config";

type HookReturn = [
  [RenderedMap | null, Function],
  [number | null, number, Function],
  [boolean, Function],
  [boolean, Function]
];

export default function mapHooks(
  dimensions: { rows: number, hexesPerRow: number },
  rawHexes: HexInfo[],
  setIsPainting: Function
): HookReturn {
  const [renderedMap, setRenderedMap] = useState<RenderedMap | null>(null);

  const [displayMap, setDisplayMap] = useState(false);
  const [showHexOnDisplay, setShowHexOnDisplay] = useState(false)

  const [userSeed, setUserSeed] = useState<number | null>(null);
  const [toggleSeedRandomSeed, setToggleSeedRandomSeed] = useState(false)

  let randomSeed = useMemo(() => (
    Math.floor(Math.random() * 100000)
  ), [toggleSeedRandomSeed])

  const toggleDisplayMap = () => {
    if (!displayMap) {
      setIsPainting(false);
      setShowHexOnDisplay(false)
      renderMap()
    }

    setDisplayMap(!displayMap);
  };

  const renderMap = () => {
    setRenderedMap(null)
    setToggleSeedRandomSeed(!toggleSeedRandomSeed)

    const rawMapData: RawMap = {
      name: 'placeholder',
      seed: userSeed ?? randomSeed, 
      dimensions,
      hexes: rawHexes
    }

    postHelper(renderMapURL, rawMapData).then(data => {
      setRenderedMap(data)
    })
  }

  return [
    [renderedMap, renderMap],
    [userSeed, randomSeed, setUserSeed],
    [displayMap, toggleDisplayMap],
    [showHexOnDisplay, setShowHexOnDisplay]
  ];
}
