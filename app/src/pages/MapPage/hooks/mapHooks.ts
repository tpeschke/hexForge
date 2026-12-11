import HexInfo from "@hexforge/common/interfaces/hex";
import { useMemo, useState } from "react";

type HookReturn = [boolean, number | null, number, Function, Function, Function, boolean, Function];

export default function mapHooks(
  hexes: HexInfo[],
  setRenderedHexes: Function,
  setIsPainting: Function
): HookReturn {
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
      rerenderDrawnMap();
    }

    setDisplayMap(!displayMap);
  };

  const rerenderDrawnMap = () => {
    setRenderedHexes(JSON.parse(JSON.stringify(hexes)));
    setToggleSeedRandomSeed(!toggleSeedRandomSeed)
  };

  return [displayMap, userSeed, randomSeed, setUserSeed, rerenderDrawnMap, toggleDisplayMap, showHexOnDisplay, setShowHexOnDisplay];
}
