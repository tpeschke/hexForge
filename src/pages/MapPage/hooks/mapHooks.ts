import { useState } from "react";
import type HexInfo from "../interfaces/HexInfo";

type HookReturn = [boolean, Function, Function];

export default function mapHooks(
  hexes: HexInfo[],
  setRenderedHexes: Function,
  setIsPainting: Function
): HookReturn {
  const [displayMap, setDisplayMap] = useState(false);

  const toggleDisplayMap = () => {
    if (!displayMap) {
      setIsPainting(false);
      rerenderDrawnMap();
    }

    setDisplayMap(!displayMap);
  };

  const rerenderDrawnMap = () => {
    setRenderedHexes(JSON.parse(JSON.stringify(hexes)));
  };

  return [displayMap, rerenderDrawnMap, toggleDisplayMap];
}
