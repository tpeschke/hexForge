import type { ForestVariations } from "../../../../interfaces/HexInterfaces/terrain";
import type { TerrainBorderDictionary } from "../OverlayTerrainDictionary";
import heavyForestOverlay from "./heavyForestOverlay";
import lightForestOverlay from "./lightForestOverlay";

const forestDictionary: { [key in ForestVariations]: TerrainBorderDictionary } =
  {
    light: lightForestOverlay,
    heavy: heavyForestOverlay,
  };

export default forestDictionary;
