import { type PathTypes } from "../../../../../interfaces/HexInfo";
import getFromVariationArray from "../../../../../utilities/getFromVariationArray";
import PathDot from "../../paintableHex/components/PathDot";

interface Props {
  paths: PathTypes[] | undefined;
  index: number;
  hexesPerRow: number;
  rows: number;
}

export default function DisplayPath({
  paths,
  index,
  hexesPerRow,
  rows,
}: Props) {
  if (!paths) return <></>;

  let rivers: PathTypes[] = [];
  let roads: PathTypes[] = [];
  paths.forEach((path) => {
    switch (path) {
      case 1:
        rivers.push(path);
        roads.push(0);
        break;
      case 2:
        rivers.push(0);
        roads.push(path);
        break;
      default:
        rivers.push(path);
        roads.push(path);
    }
  });

  return (
    <>
      {formatPathForDisplay(rivers, 1, [], index, hexesPerRow, rows)}
      {formatPathForDisplay(roads, 2, [], index, hexesPerRow, rows)}
    </>
  );
}

function formatPathForDisplay(
  paths: PathTypes[],
  path: PathTypes,
  imageDictionary: any[],
  index: number,
  hexesPerRow: number,
  rows: number
) {
  if (imageDictionary.length === 0) {
    return <PathDot paths={paths} />;
  }

  const hasOnlyOneOutlet = paths.filter((a) => a === path).length === 1;

  const isOnNorthBorder = index < hexesPerRow * 2 && hasOnlyOneOutlet;
  const isOnEastBorder = index % (hexesPerRow * 2) === 13 && hasOnlyOneOutlet;
  const isOnSouthBorder = index > hexesPerRow * (rows - 2) && hasOnlyOneOutlet;
  const isOnWestBorder = index % (hexesPerRow * 2) === 0 && hasOnlyOneOutlet;

  const [n, ne, se, s, sw, nw] = paths;

  const pathImageOptions =
    imageDictionary[isOnNorthBorder ? 0 : n][ne][isOnEastBorder ? 0 : se][
    isOnSouthBorder ? 0 : s
    ][sw][isOnWestBorder ? 0 : nw];

  if (pathImageOptions.length === 0) {
    return <PathDot paths={paths} />;
  }

  const pathImage = getFromVariationArray(pathImageOptions);

  return (
    <div
      className="path-image"
      style={{
        background: `no-repeat center/100% url("${pathImage}.png")`,
      }}
    ></div>
  );
}
