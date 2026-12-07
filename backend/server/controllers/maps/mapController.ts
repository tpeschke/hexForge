import { Request, Response } from "../../interfaces/apiInterfaces";
import { checkForContentTypeBeforeSending } from "../../utils/sendingFunctions";
import shuffle from "../../utils/shuffle";
import currentMaps from "./fakeMapDB";

export async function getFeaturedMaps(request: Request, response: Response) {
    checkForContentTypeBeforeSending(response, shuffle(
        currentMaps.slice(0, 7).map(({ id, src }) => {
            return { id, src };
        })
    ))
}

export async function getCommunityMaps(request: Request, response: Response) {
    checkForContentTypeBeforeSending(response, {
        popular: shuffle(
            currentMaps.slice(0, 7).map(({ id, src, name }) => {
                return { id, src, name };
            })
        ),
        latest: shuffle(
            currentMaps.slice(0, 7).map(({ id, src, name }) => {
                return { id, src, name };
            })
        ),
        popularCreators: [
            {
                userInfo: { id: "5lTVjOOqJQ", user: "Butts McCool" },
                maps: shuffle(
                    currentMaps.filter(({ userID }) => userID === "5lTVjOOqJQ")
                ),
            },
            {
                userInfo: { id: "aCpTzLiVFJ", user: "The Marquis de Sade" },
                maps: shuffle(
                    currentMaps.filter(({ userID }) => userID === "aCpTzLiVFJ")
                ),
            },
            {
                userInfo: { id: "8Z3d0Gl3lM", user: "BigMacLover98" },
                maps: shuffle(
                    currentMaps.filter(({ userID }) => userID === "8Z3d0Gl3lM")
                ),
            },
            {
                userInfo: { id: "P09fu9WpbN", user: "Tooter Horn" },
                maps: shuffle(
                    currentMaps.filter(({ userID }) => userID === "P09fu9WpbN")
                ),
            },
            {
                userInfo: { id: "tTZIfgUEcG", user: "CamelSpit" },
                maps: shuffle(
                    currentMaps.filter(({ userID }) => userID === "tTZIfgUEcG")
                ),
            },
        ],
    })
}