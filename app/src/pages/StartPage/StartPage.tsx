import { useState } from "react";
import "./StartPage.css";

interface Props {
  setRows: Function;
  setHexesPerRow: Function;
}

export default function StartPage({ setRows, setHexesPerRow }: Props) {
  const [currentRow, setCurrentRow] = useState<number>(15);
  const [currentHexesPerRows, setCurrentHexesPerRows] = useState<number>(7);

  const [ratio, setRatio] = useState<"landscape" | "portrait" | "wild">(
    "landscape"
  );

  const setLandscape = () => {
    setRatio("landscape");
    setCurrentHexesPerRows(Math.max(1, Math.floor(currentRow / 2)));
  };

  const setProtrait = () => {
    setRatio("portrait");
    setCurrentHexesPerRows(Math.max(1, Math.floor(currentRow / 3.5)));
  };

  const updateCurrentRow = (newRow: number) => {
    if (ratio === "landscape") {
      setCurrentHexesPerRows(Math.max(1, Math.floor(currentRow / 2)));
    } else if (ratio === "portrait") {
      setCurrentHexesPerRows(Math.max(1, Math.floor(currentRow / 3.5)));
    }

    setCurrentRow(newRow);
  };

  const confirmMapSize = () => {
    setRows(currentRow);
    setHexesPerRow(currentHexesPerRows);
  };

  return (
    <div className="start-page">
      <div className="modal">
        <h2>Height</h2>
        <input
          min={1}
          type="number"
          placeholder="Rows"
          value={currentRow}
          onBlur={(event) => updateCurrentRow(+event.target.value)}
          onChange={(event) => updateCurrentRow(+event.target.value)}
        />

        <h2>Width</h2>
        <input
          disabled={ratio === "landscape" || ratio === "portrait"}
          min={1}
          type="number"
          placeholder="Hexes Per Row"
          value={currentHexesPerRows}
          onBlur={(event) => setCurrentHexesPerRows(+event.target.value)}
          onChange={(event) => setCurrentHexesPerRows(+event.target.value)}
        />

        <p>(in Hexes)</p>

        <div>
          <div>
            <input
              onClick={setLandscape}
              type="checkbox"
              checked={ratio === "landscape"}
            />
            <label>Landscape</label>
          </div>
          <div>
            <input
              onClick={setProtrait}
              type="checkbox"
              checked={ratio === "portrait"}
            />
            <label>Portrait</label>
          </div>
          <div>
            <input
              onClick={(_) => setRatio("wild")}
              type="checkbox"
              checked={ratio === "wild"}
            />
            <label>Let Me Go Wild!</label>
          </div>
        </div>

        <button
          disabled={currentRow > 25 || currentHexesPerRows > 25}
          onClick={confirmMapSize}
        >
          Submit
        </button>
      </div>
    </div>
  );
}
