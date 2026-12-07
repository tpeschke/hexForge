import { BaseUserInfo } from "./users";

export interface MapObject {
  id: string;
  name: string;
  src: string;
  createdOn: number;
  updatedOn: number;
  user: string;
  userID: string;
}

export interface CommunityMaps {
  popular: MapObject[],
  latest: MapObject[],
  popularCreators: BaseUserInfo[]
}