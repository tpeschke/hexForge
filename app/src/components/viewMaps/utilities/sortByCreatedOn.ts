import { MapObject } from "../page";

export default (maps: MapObject[], orderDirection: boolean): MapObject[] => {
  if (orderDirection) {
    return [...maps].sort((a, b) => {
      return b.createdOn - a.createdOn;
    });
  }

  return [...maps].sort((a, b) => {
    return a.createdOn - b.createdOn;
  });
};
