import { MapObject } from "./maps";

export interface User {
    id: string;
    user: string;
    discordTag: string | null;
    priceTier?: number;
    maps: MapObject[];
    following: {
        id: string;
        user: string;
    }[];
}

export interface UserWithFollow extends User {
    userIsFollowing: boolean
}

export interface BaseUserInfo {
    userInfo: { id: string, user: string },
    maps: MapObject[];
}

export interface UserMapInfoReturn {
  userMaps: MapObject[];
  recentFromFollowing: MapObject[];
}
