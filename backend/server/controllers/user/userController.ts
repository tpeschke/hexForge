import { BasicParamsRequest, Response } from "../../interfaces/apiInterfaces";
import { checkForContentTypeBeforeSending } from "../../utils/sendingFunctions";
import users from "./fakeUserDB";
import loggedInuser from "./loggedInuser";

export async function getUserView(
    request: BasicParamsRequest,
    response: Response
) {
    const { params } = request
    const userID = params.userID

    const loggedInUserFollowing = loggedInuser.following;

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
