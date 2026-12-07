import "./communityUserProfile.css";
import { Link } from "react-router-dom";
import ProfilePic from "../../../../components/profilePic/profilePic";
import type { MapObject } from "../../../../components/viewMaps/ViewMaps";
import ViewMaps from "../../../../components/viewMaps/ViewMaps";
import { getHelper } from "../../../../utils/requestHelper";
import { useEffect, useState } from "react";

interface User {
  id: string;
  user: string;
  userIsFollowing: boolean;
  discordTag: string | null;
  priceTier?: number;
  maps: MapObject[];
  following: {
    id: string;
    user: string;
  }[];
}

export default function UserView() {
  const { userID } = { userID: "" };

  useEffect(() => {
    if (userID && userID !== userInfo?.id) {
      getHelper(`/api/user/community/${userID}`).then(
        (returnedUserInfo: User) => {
          setUserInfo(returnedUserInfo);
        }
      );
    }
  }, [userID]);

  const [userInfo, setUserInfo] = useState<User | null>(null);

  const toggleFollow = () => {
    if (userInfo) {
      const newUserInfo = {
        ...userInfo,
        userIsFollowing: !userInfo.userIsFollowing,
      };

      setUserInfo(newUserInfo);
    }
  };

  if (!userInfo) {
    return <></>;
  }

  const { user, maps, userIsFollowing, discordTag, following } = userInfo;

  return (
    <div className="user-view page">
      <span>
        <ProfilePic userID={userID} size="large" />
        <span>
          <h1>{user}</h1>
          {discordTag && <p>Discord: {discordTag}</p>}
        </span>
        {userIsFollowing ? (
          <button onClick={toggleFollow}>Follow</button>
        ) : (
          <button onClick={toggleFollow} className="unfollow">
            Unfollow
          </button>
        )}
      </span>
      <ViewMaps maps={maps} />
      <h1>Following</h1>
      {following.length > 0 ? (
        <ul className="following">
          {following.map(({ id, user }) => {
            return (
              <li key={id}>
                <Link to={`/community/user/${id}`}>
                  <ProfilePic userID={id} size="medium" />
                  {user}
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p>This user isn't following anyone (yet...)</p>
      )}
    </div>
  );
}
