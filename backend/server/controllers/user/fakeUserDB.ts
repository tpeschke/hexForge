import { MapObject } from "@hexforge/common/interfaces/maps";
import shuffle from "../../utils/shuffle";
import currentMaps from "../maps/fakeMapDB";

interface User {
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

const users: User[] = [
  {
    id: "TTkZiqVTRX",
    user: "Doubts McKensey",
    discordTag: null,
    priceTier: 0,
    maps: shuffle(currentMaps.filter(({ userID }) => userID === "TTkZiqVTRX")),
    following: [
      {
        id: "5lTVjOOqJQ",
        user: "Butts McCool",
      },
      {
        id: "P09fu9WpbN",
        user: "Tooter Horn",
      },
      {
        id: "tTZIfgUEcG",
        user: "CamelSpit",
      },
    ],
  },
  {
    id: "5lTVjOOqJQ",
    user: "Butts McCool",
    discordTag: "buttsmccool",
    maps: shuffle(currentMaps.filter(({ userID }) => userID === "5lTVjOOqJQ")),
    following: [
      {
        id: "aCpTzLiVFJ",
        user: "The Marquis de Sade",
      },
      {
        id: "8Z3d0Gl3lM",
        user: "BigMacLover98",
      },
      {
        id: "P09fu9WpbN",
        user: "Tooter Horn",
      },
      {
        id: "tTZIfgUEcG",
        user: "CamelSpit",
      },
    ],
  },
  {
    id: "aCpTzLiVFJ",
    user: "The Marquis de Sade",
    discordTag: "funTimeGuy",
    maps: shuffle(currentMaps.filter(({ userID }) => userID === "aCpTzLiVFJ")),
    following: [
      {
        id: "8Z3d0Gl3lM",
        user: "BigMacLover98",
      },
      {
        id: "P09fu9WpbN",
        user: "Tooter Horn",
      },
      {
        id: "tTZIfgUEcG",
        user: "CamelSpit",
      },
    ],
  },
  {
    id: "8Z3d0Gl3lM",
    user: "BigMacLover98",
    discordTag: null,
    maps: shuffle(currentMaps.filter(({ userID }) => userID === "8Z3d0Gl3lM")),
    following: [
      {
        id: "5lTVjOOqJQ",
        user: "Butts McCool",
      },
      {
        id: "P09fu9WpbN",
        user: "Tooter Horn",
      },
      {
        id: "tTZIfgUEcG",
        user: "CamelSpit",
      },
    ],
  },
  {
    id: "P09fu9WpbN",
    user: "Tooter Horn",
    discordTag: "Toots",
    maps: shuffle(currentMaps.filter(({ userID }) => userID === "P09fu9WpbN")),
    following: [
      {
        id: "tTZIfgUEcG",
        user: "CamelSpit",
      },
    ],
  },
  {
    id: "tTZIfgUEcG",
    user: "CamelSpit",
    discordTag: "CamelSpit",
    maps: shuffle(currentMaps.filter(({ userID }) => userID === "tTZIfgUEcG")),
    following: [],
  },
];

export default users;
