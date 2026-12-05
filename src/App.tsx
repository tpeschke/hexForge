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
