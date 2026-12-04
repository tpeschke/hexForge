import React from "react";
import "./MapBorder.css";

interface Props {
  children: React.JSX.Element;
}

export default function MapBorder({ children }: Props) {
  return (
    <div id="map-border" className="map-border">
      {children}
    </div>
  );
}
