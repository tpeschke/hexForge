import { BasicParamsRequest, Request, Response } from "../../interfaces/apiInterfaces";
import { checkForContentTypeBeforeSending } from "../../utils/sendingFunctions";
import shuffle from "../../utils/shuffle";
import currentMaps from "../maps/fakeMapDB";
import users from "./fakeUserDB";
import loggedInUser from './loggedInuser'
import { isJustMainOwner } from "./utils/ownerFunctions";

export async function checkIfLoggedIn(request: Request, response: Response) {
    const { user } = request
console.log(user)
    const userInfo = {
        isUserLoggedIn: user && user.id,
        patreon: user?.patreon ? user.patreon : 0,
        isOwner: isJustMainOwner(user?.id),
        img: user?.img,
        stringID: user?.stringid
    }

    checkForContentTypeBeforeSending(response, userInfo)
}

export async function getUserView(
    request: BasicParamsRequest,
    response: Response
) {
    const { params } = request
    const userID = params.userID

    const loggedInUserFollowing = loggedInUser.following;

    const userInfo = users.filter((user) => user.id === userID);

    if (!userInfo[0]) {
        checkForContentTypeBeforeSending(response, {
            userIsFollowing: false,
            userMaps: [],
            following: [],
        })
    }

    checkForContentTypeBeforeSending(response, {
        ...userInfo[0],
        userIsFollowing: loggedInUserFollowing.some(
            ({ id: followeeID }) => followeeID === userID
        ),
    })
}

export async function getUserMaps(request: BasicParamsRequest, response: Response) {
    const { maps } = loggedInUser

    checkForContentTypeBeforeSending(response, {
        userMaps: maps,
        recentFromFollowing: shuffle(
            currentMaps.slice(0, 7).map(({ id, src, name }) => {
                return { id, src, name };
            })
        )
    })
}