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

export interface BaseUserInfo {
    userInfo: { id: string, user: string },
    maps: MapObject[];
}