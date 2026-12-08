import { MapObject } from "@hexforge/common/interfaces/maps";
import { orderOptions } from "../ViewMaps";
import sortByCreatedOn from "./sortByCreatedOn";
import sortByName from "./sortByName";
import sortByRecent from "./sortByRecent";

export default (
  maps: MapObject[],
  orderDirection: boolean,
  orderOption: orderOptions
): MapObject[] => {
  if (orderOption === "n") {
    return sortByName(maps, orderDirection);
  } else if (orderOption === "r") {
    return sortByRecent(maps, orderDirection);
  } else if (orderOption === "c") {
    return sortByCreatedOn(maps, orderDirection);
  }

  return maps;
};
