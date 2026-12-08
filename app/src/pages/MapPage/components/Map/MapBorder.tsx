import React, { useEffect, useState } from "react";
import "./MapBorder.css";

interface Props {
  children: React.JSX.Element;
  rows: number;
  hexesPerRow: number
}

export default function MapBorder({ children, rows, hexesPerRow }: Props) {
  const [zoom, setZoom] = useState(1);

  const handleKeyDown = (event: any) => {
    if (event.key === "-" && zoom > 0.2) {
      setZoom(zoom - 0.1);
    } else if ((event.key === "=" || event.key === "+") && zoom < 3) {
      setZoom(zoom + 0.1);
    } else if (event.key === `~` || event.key === "`") {
      setZoom(1);
    }
  };

  useEffect((): any => {
    document.addEventListener("keydown", handleKeyDown, true);

    return () => document.removeEventListener("keydown", handleKeyDown, true);
  });

  return (
    <div className="zoom-handler">
      <div style={{
        transform: `scale(${zoom})`,
        transformOrigin: zoom > 1 ? 'top left' : 'center',
      }}>
        <div className="map-border">
          <div
            className="border-clip"
            style={{
              height: `${(rows - 1.9) * 33}px`,
              width: `${hexesPerRow * 104.5}px`,
            }}>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
