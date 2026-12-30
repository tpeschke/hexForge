import { useMemo } from "react";
import type { PathTypes } from "@hexforge/common/interfaces/hex";
import Bridge from "./components/Bridge";
import Hinge from "./components/Hinge";
import Junction from "./components/Junction";
import Polyline from "./components/Polyline";
import { StraightShort, StraightMedium, StraightLong } from "./components/Straight";
import { PathLayers, SceneItem } from "@hexforge/common/interfaces/render/pathTypes";
import { planPathScene } from "@hexforge/common/utilities/path/pathScene";
import RiverSprites from "./RiverSprites";

interface Props {
  layers: PathLayers;
  order?: PathTypes[];
  hexIndex?: string;
  strokeWidth?: number;
  onRiversReady?: (ready: boolean) => void;
}

const STRAIGHTS = { 1: StraightShort, 2: StraightMedium, 3: StraightLong } as const;

function PathItem({ item, className }: { item: SceneItem; className?: string }) {
  const common = { x: item.x, y: item.y, color: item.color, width: item.width, className };

  switch (item.shape) {
    case "hinge":
      return <Hinge {...common} />;
    case "junction":
      return <Junction {...common} />;
    case "straight": {
      const Straight = STRAIGHTS[item.size];
      return <Straight angle={item.angle} extendStart={item.extendStart} {...common} />;
    }
  }
}

export default function RenderPath({ layers, order, hexIndex, strokeWidth, onRiversReady }: Props) {
  const scene = useMemo(
    () => planPathScene(layers, { order, strokeWidth }),
    [layers, order, strokeWidth]
  );

  const riverLayers = layers.rivers;
  const hasRivers = !!riverLayers?.length;
  const strokeTypes = scene?.types.filter(({ type }) => type !== "rivers") ?? [];
  const hasStrokes = strokeTypes.some(({ kinds }) =>
    kinds.some(({ items, polylines }) => items.length > 0 || (polylines?.length ?? 0) > 0)
  );
  const hasBridges = (scene?.bridges.length ?? 0) > 0;

  if (!scene && !hasRivers) {
    return null;
  }

  const extent = scene?.extent ?? 41;
  const pieceClass = hexIndex ? `hex-path-${hexIndex}` : undefined;

  return (
    <div className="path-dot">
      {hasRivers ? (
        <RiverSprites
          layers={riverLayers}
          seed={`river-${hexIndex ?? "path"}`}
          hexIndex={hexIndex}
          onReady={onRiversReady}
        />
      ) : null}
      {hasStrokes || hasBridges ? (
        <svg
          className="path-svg"
          width={extent * 2}
          height={extent * 2}
          viewBox={`${-extent} ${-extent} ${extent * 2} ${extent * 2}`}
          style={{
            position: "absolute",
            left: -extent,
            top: -extent,
            overflow: "visible",
            pointerEvents: "none",
          }}
        >
          {strokeTypes.map(({ type, kinds }) => (
            <g key={type} className={`path-type-${type}`}>
              {kinds.map(({ kind, items, polylines }) => (
                <g key={kind} className={`path-kind-${kind}`}>
                  {items.map((item) => (
                    <PathItem key={item.key} item={item} className={pieceClass} />
                  ))}
                  {polylines?.map((line) => (
                    <Polyline
                      key={line.key}
                      points={line.points}
                      color={line.color}
                      width={line.width}
                      dasharray={line.dasharray}
                      className={pieceClass}
                    />
                  ))}
                </g>
              ))}
            </g>
          ))}

          <g className="path-bridges">
            {scene?.bridges.map(({ key, x, y, angle, width }) => (
              <Bridge key={key} x={x} y={y} angle={angle} width={width} className={pieceClass} />
            ))}
          </g>
        </svg>
      ) : null}
    </div>
  );
}
