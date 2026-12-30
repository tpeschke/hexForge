import "../Hex.css";
import "../Hex-Colors.css";
import baseHex from './terrainImages/baseHex.png'
import marshDefault from './terrainImages/marsh.png'
import forestDefault from "./terrainImages/forests/forest-glyph.png";
import evergreenDefault from "./terrainImages/forests/evergreen-glyph.png";
import mixedDefault from "./terrainImages/forests/mixed-glyph.png";
import hillsDefault from './terrainImages/hills/hills-glyph.png'
import hillsForestedDefault from './terrainImages/hills/hills-forested-glyph.png'
import hillsEvergreenDefault from './terrainImages/hills/hills-evergreen-glyph.png'
import hillsMixedDefault from './terrainImages/hills/hills-mixed-glyph.png'
import mountainsDefault from './terrainImages/mountains-glyph.png'
import LandmarkDisplay from "./components/LandmarkDisplay";
import PathDot from "./components/PathDot";
import CoastlineDisplay from "./components/CoastlineDisplay";
import HexInfo from "@hexforge/common/interfaces/hex";
import {
  TerrainWithSubtype,
  WATER,
  MARSH,
  FOREST,
  HILLS,
  MOUNTAINS,
  ISLAND,
  ISLANDS,
  ARCHIPELAGO,
  isWaterIslandSubtype,
  EVERGREEN,
  MIXED,
} from "@hexforge/common/interfaces/hexInnards/terrain";
import {
  LAKE,
  LAKES,
  isLakeLandmark,
} from "@hexforge/common/interfaces/hexInnards/landmarks";
import {
  islandLandBaseColor,
  terrainBaseColor,
} from "@hexforge/common/utilities/terrainBaseColor";
import facingFromPointer from "../../../../utilities/facingFromPointer";
import { coastalFacingMask } from "../../../../utilities/coastalFacings";
import { useRef, type MouseEvent as ReactMouseEvent } from "react";

interface Props {
  hex: HexInfo;
  /** Full map hex list — used to detect land-facing (coastal) edges. */
  allHexes: HexInfo[];
  hexesPerRow: number;
  updateHex: Function;
  showHexPosition: boolean;
}

export default function PaintableHex({
  hex,
  allHexes,
  hexesPerRow,
  showHexPosition,
  updateHex,
}: Props) {
  const { id, index, groundCover } = hex;

  const isOddRow = Math.ceil((index + 1) / hexesPerRow) % 2;

  const isOddColumn = Math.floor(index / hexesPerRow) % 2 === 1;
  const column =
    (index % hexesPerRow) +
    1 +
    Math.floor(index % hexesPerRow) +
    (isOddColumn ? 1 : 0);
  const row = Math.floor(index / 14) + 1;

  const left = (index % hexesPerRow) * 107 + (!isOddRow ? 53 : 0);
  const top = Math.floor(index / hexesPerRow) * 31;

  const getDefaultBackground = (terrain: TerrainWithSubtype): { image: string | null, color: string } => {
    const { background, subtype } = terrain
    if (background === WATER) {
      return {
        image: null,
        color: terrainBaseColor(WATER)
      };
    } else if (background === MARSH) {
      return {
        image: marshDefault,
        color: terrainBaseColor(MARSH)
      };
    } else if (background === FOREST) {
      return {
        image: forestDefault,
        color: terrainBaseColor(FOREST, subtype)
      };
    } else if (background === EVERGREEN) {
      return {
        image: evergreenDefault,
        color: terrainBaseColor(EVERGREEN, subtype)
      };
    } else if (background === MIXED) {
      return {
        image: mixedDefault,
        color: terrainBaseColor(MIXED, subtype)
      };
    } else if (background === HILLS) {
      if (subtype && subtype === FOREST) {
        return {
          image: hillsForestedDefault,
          color: terrainBaseColor(HILLS, subtype)
        }
      } else if (subtype && subtype === EVERGREEN) {
        return {
          image: hillsEvergreenDefault,
          color: terrainBaseColor(HILLS, subtype)
        }
      } else if (subtype && subtype === MIXED) {
        return {
          image: hillsMixedDefault,
          color: terrainBaseColor(HILLS, subtype)
        }
      }

      return {
        image: hillsDefault,
        color: terrainBaseColor(HILLS, 'default')
      };
    } else if (background === MOUNTAINS) {
      return {
        image: mountainsDefault,
        color: terrainBaseColor(MOUNTAINS)
      };

    }

    return {
      image: null,
      color: terrainBaseColor(undefined)
    };
  };

  const { image, color } = getDefaultBackground(groundCover)
  const islandLandColor = islandLandBaseColor(groundCover.islandTerrain)
  const isIslandWater =
    groundCover.background === WATER &&
    isWaterIslandSubtype(groundCover.subtype)
  // Nested land cover on islands: reuse the same paint glyphs as land hexes.
  const islandGlyph = groundCover.islandTerrain
    ? getDefaultBackground({
      background: groundCover.islandTerrain.background,
      subtype: groundCover.islandTerrain.subtype,
    })
    : null
  const terrainGlyphImage = isIslandWater ? islandGlyph?.image ?? null : image
  const terrainGlyphSubtype = isIslandWater
    ? groundCover.islandTerrain?.subtype
    : groundCover.subtype
  // Small Island / Archipelago: glyph under the land marker.
  // Large Island: full hex-style glyphs (may clip at the hex edge).
  const terrainGlyphClass = isIslandWater
    ? groundCover.subtype === ISLANDS
      ? "island-land-glyph"
      : "behind-island-marker"
    : undefined
  const isLandmarkLake =
    isLakeLandmark(groundCover.landmark) &&
    groundCover.background !== WATER &&
    groundCover.background !== MARSH
  const isPlainWaterOrMarsh =
    groundCover.background === MARSH ||
    (groundCover.background === WATER && !isIslandWater)
  const waterColor = terrainBaseColor(WATER)
  const showBodyCoastline = isIslandWater || isLandmarkLake

  const lastFacingRef = useRef<number | null>(null);

  const paintWithFacing = (
    event: ReactMouseEvent<HTMLDivElement>,
    clickOverride?: boolean
  ) => {
    const facing = facingFromPointer(
      event.clientX,
      event.clientY,
      event.currentTarget,
      lastFacingRef.current
    );
    // Skip redundant mousemove updates unless the facing sector changed.
    if (
      !clickOverride &&
      event.type === "mousemove" &&
      facing === lastFacingRef.current
    ) {
      return;
    }
    lastFacingRef.current = facing;
    updateHex(id, index, clickOverride, { facing });
  };

  return (
    <div
      className="hex painting"
      style={{
        background: `${color} url(${baseHex}) center / 216% auto no-repeat`,
        backgroundBlendMode: `multiply`,
        WebkitMask: `url(${baseHex}) center / 216% auto no-repeat`,
        mask: `url(${baseHex}) center / 216% auto no-repeat`,
        left: `${left}px`,
        top: `${top}px`,
      }}
      onClick={(event) => paintWithFacing(event, true)}
      onMouseOver={(event) => paintWithFacing(event)}
      onMouseMove={(event) => paintWithFacing(event)}
    >
      {/* <p className="index">{index}</p> */}
      {showHexPosition && (
        <p className="hex-number">
          {column} - {row}
        </p>
      )}

      <LandmarkDisplay
        landmark={groundCover.landmark}
        terrain={terrainGlyphImage}
        subtype={terrainGlyphSubtype}
        className={terrainGlyphClass}
      />
      {groundCover.background === WATER && groundCover.subtype === ISLAND && (
        <div
          className="island-marker"
          aria-hidden="true"
          style={{ background: islandLandColor }}
        />
      )}
      {/* Solo Large Island hex: show the land core. Linked hexes omit it —
          PathDot strokes already form the mass; stacking a centered oval on
          every linked hex reads as a circle grid. */}
      {groundCover.background === WATER &&
        groundCover.subtype === ISLANDS &&
        !(groundCover.paths?.islands?.some((facing) => facing > 0)) && (
          <div
            className="island-marker island-chain-marker"
            aria-hidden="true"
            style={{ background: islandLandColor }}
          />
        )}
      {groundCover.background === WATER && groundCover.subtype === ARCHIPELAGO && (
        <div className="archipelago-marker" aria-hidden="true">
          <span
            className="archipelago-islet archipelago-islet-a"
            style={{ background: islandLandColor }}
          />
          <span
            className="archipelago-islet archipelago-islet-b"
            style={{ background: islandLandColor }}
          />
          <span
            className="archipelago-islet archipelago-islet-c"
            style={{ background: islandLandColor }}
          />
        </div>
      )}
      {isLandmarkLake && groundCover.landmark === LAKE && (
        <div
          className="island-marker landmark-lake-marker"
          aria-hidden="true"
          style={{ background: waterColor }}
        />
      )}
      {isLandmarkLake && groundCover.landmark === LAKES && (
        <div className="archipelago-marker landmark-lakes-marker" aria-hidden="true">
          <span
            className="archipelago-islet archipelago-islet-a"
            style={{ background: waterColor }}
          />
          <span
            className="archipelago-islet archipelago-islet-b"
            style={{ background: waterColor }}
          />
          <span
            className="archipelago-islet archipelago-islet-c"
            style={{ background: waterColor }}
          />
        </div>
      )}
      <CoastlineDisplay
        facings={isPlainWaterOrMarsh ? groundCover.coastlineFacings : undefined}
        coastalMask={
          isPlainWaterOrMarsh
            ? coastalFacingMask(index, allHexes, hexesPerRow)
            : undefined
        }
        island={showBodyCoastline ? groundCover.islandCoastline : undefined}
        showIsland={showBodyCoastline}
        bodyLabel={isLandmarkLake ? "Lake" : "Island"}
      />
      {/* Fixed lanes: rivers on-centre, roads always shifted the same way so shared
          hexes don't change alignment and both stay visible side-by-side.
          Island-chain links use the land colour so they read as joined landmasses. */}
      <PathDot paths={groundCover.paths?.rivers} pathType="rivers" />
      <PathDot paths={groundCover.paths?.roads} pathType="roads" offset={8} />
      {/* Only Large Island draws thick land links — leftover island paths on
          plain Water / Archipelago must not show as a green sausage stroke. */}
      {groundCover.background === WATER && groundCover.subtype === ISLANDS && (
        <PathDot
          paths={groundCover.paths?.islands}
          pathType="islands"
          color={isIslandWater ? islandLandColor : undefined}
        />
      )}
    </div>
  );
}
