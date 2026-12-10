import { useState } from "react";
import type HexInfo from "../interfaces/HexInfo";

type HookReturn = [boolean, number | null, number, Function, Function, Function, boolean, Function];

export default function mapHooks(
  hexes: HexInfo[],
  setRenderedHexes: Function,
  setIsPainting: Function
): HookReturn {
  const [displayMap, setDisplayMap] = useState(false);
  const [showHexOnDisplay, setShowHexOnDisplay] = useState(false)

  const [userSeed, setUserSeed] = useState<number | null>(null);

  let randomSeed = Math.floor(Math.random() * 100000)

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
    randomSeed = Math.floor(Math.random() * 100000)
  };

  return [displayMap, userSeed, randomSeed, setUserSeed, rerenderDrawnMap, toggleDisplayMap, showHexOnDisplay, setShowHexOnDisplay];
}
