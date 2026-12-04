// TODOs
//  Mountain landmarks
//    City
//    Tower
//    Ruins
//  Fix Plains City
//  Plains in pieces like forest and hills
//  Redo Borders Overlays
//    They need a bit more background to make them less weird when next to water
//  Landmark Border Overlays
//    Cities could have farms and buildings, towers stones, ruins smaller ruins
//      Cities should have docks and ships for water tiles
//  Paths
//    Roads and water
// --- ALL BASIC USE CASES COVERED ---
//  More Basic Terrain Options
//    One more variation
//      Light Forest
//      Mountains
//    Desert
//    Farmland
//    Forested Mountains
//    Marsh
//      Forest Marsh
//    Variants Hills
//      Forested
//      Foothills
//    Coastal Water
//  Toggle a simple Hex View
//    Colors with basic icons. Number of icons are determined by how thick the terrain is
//      Forest: https://game-icons.net/1x1/lorc/pine-tree.html
//      Hills: https://game-icons.net/1x1/delapouite/hills.html
//      Mountains: https://game-icons.net/1x1/lorc/peaks.html
//      Water: https://game-icons.net/1x1/lorc/waves.html
//      Desert: https://game-icons.net/1x1/delapouite/cactus.html
//      Farmland: https://game-icons.net/1x1/delapouite/grain-bundle.html
//      Marsh: https://game-icons.net/1x1/delapouite/swamp.html
//  Reset StartPage
//    Should show a preview of the grid
//  Recolor map based on climate(s) (lush, arid, snow, B&W, dark)
//    https://codepen.io/thebabydino/pen/ZEgWWQX
//  Customize landmarks
//      Can be individually recolored
//      Can be hidden (not shown on the drawn map)

// Note to Self
//  https://css-tricks.com/responsive-hexagon-grid-using-modern-css/

// Path number
//  6 - single
//  3 - opposites
//  6 - crook
//  6 - fork
//  21 - total

import { useState } from "react";
import MapPage from "./pages/MapPage/MapPage";
import StartPage from "./pages/StartPage/StartPage";
import "./styles.css";

export default function App() {
  const [rows, setRows] = useState<number | null>(15);
  const [hexesPerRow, setHexesPerRow] = useState<number | null>(7);

  if (rows && hexesPerRow) {
    return <MapPage rows={rows} hexesPerRow={hexesPerRow} />;
  }
  return <StartPage setRows={setRows} setHexesPerRow={setHexesPerRow} />;
}
