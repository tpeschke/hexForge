import { MapObject } from "@hexforge/common/interfaces/maps";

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
