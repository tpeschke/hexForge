import { Fragment, useLayoutEffect } from "react";
import { type PathFacingOptions, type PathTypes } from "../../../../../interfaces/HexInfo";

interface Props {
  paths: PathFacingOptions[] | undefined;
  pathType: PathTypes,
  hexIndex?: string;
  offset?: number
}

export default function PathDot({ paths, pathType, hexIndex, offset = 0 }: Props) {
  useLayoutEffect(() => {
    window.dispatchEvent(new Event("river-drawn"));
  });

  if (!paths) {
    return <></>;
  }

  const transformDictionary = [0, 60, 120, 180, 240, 300];
  const topDictionary = [-35, -23, -7, 0, -7, -23];
  const leftDictionary = [0, 14, 14, 0, -14, -14];

  const colors: Record<PathTypes, string> = {
    rivers: "#425f73", 
    roads: "#C2B280"
  };

  return (
    <div className="path-dot">
      {paths.map((path, index) => {
        if (path > 0) {
          return (
            <div
              key={index}
              className={"path-direction" + (hexIndex ? ` hex-path-${hexIndex}` : '')}
              style={{
                transform: `rotate(${transformDictionary[index]}deg)`,
                top: `${topDictionary[index] + offset}px`,
                left: `${leftDictionary[index] + offset}px`,
                background: colors[pathType],
              }}
            ></div>
          );
        }
        return <Fragment key={index}></Fragment>;
      })}
    </div>
  );
}
