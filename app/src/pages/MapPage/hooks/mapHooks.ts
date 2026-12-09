import { useState } from "react";
import type HexInfo from "../interfaces/HexInfo";

type HookReturn = [boolean, number, Function, Function, boolean, Function];

export default function mapHooks(
  hexes: HexInfo[],
  setRenderedHexes: Function,
  setIsPainting: Function
): HookReturn {
  const [displayMap, setDisplayMap] = useState(false);
  const [showHexOnDisplay, setShowHexOnDisplay] = useState(false)

  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 100000));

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
    setSeed(Math.floor(Math.random() * 100000))
  };

  return [displayMap, seed, rerenderDrawnMap, toggleDisplayMap, showHexOnDisplay, setShowHexOnDisplay];
}
