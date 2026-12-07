export interface MapObject {
  id: string;
  name: string;
  src: string;
  createdOn: number;
  updatedOn: number;
  user: string;
  userID: string;
}

export interface FeaturedMaps {
  popular: MapObject[],
  latest: MapObject[],
  popularCreators: MapObject[]
}