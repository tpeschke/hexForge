import { Fragment, useLayoutEffect } from "react";
import { type PathTypes } from "../../../../../interfaces/HexInfo";

interface Props {
  paths: PathTypes[] | undefined;
  hexIndex?: string;
}

export default function PathDot({ paths, hexIndex }: Props) {
  useLayoutEffect(() => {
    window.dispatchEvent(new Event("river-drawn"));
  });

  if (!paths) {
    return <></>;
  }

  const transformDictionary = [0, 60, 120, 180, 240, 300];
  const topDictionary = [-35, -23, -7, 0, -7, -23];
  const leftDictionary = [0, 14, 14, 0, -14, -14];

  const colors = ["transparent", "#425f73", "#C2B280"];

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
                top: `${topDictionary[index]}px`,
                left: `${leftDictionary[index]}px`,
                background: colors[path],
              }}
            ></div>
          );
        }
        return <Fragment key={index}></Fragment>;
      })}
    </div>
  );
}
