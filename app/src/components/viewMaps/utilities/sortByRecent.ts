import { MapObject } from "@hexforge/common/interfaces/maps";

export default (maps: MapObject[], orderDirection: boolean): MapObject[] => {
  if (orderDirection) {
    return [...maps].sort((a, b) => {
      return b.updatedOn - a.updatedOn;
    });
  }

  return [...maps].sort((a, b) => {
    return a.updatedOn - b.updatedOn;
  });
};
