import { MapObject } from "@hexforge/common/interfaces/maps";
import { Link } from "react-router-dom";
import ViewMaps from "../../../components/viewMaps/ViewMaps";
import { getHelper } from "../../../utils/requestHelper";
import MapIcon from "../../community/components/mapIcon";
import "./OwnMaps.css";
import { useState, useEffect } from "react";
import { userURL } from "../../../../frontend-config";
import { UserMapInfoReturn } from "@hexforge/common/interfaces/users";

export default function UserMaps() {
  const [userMapInfoReturn, setUserMapInfoReturn] = useState<UserMapInfoReturn | null>(null)

  useEffect(() => {
    if (!userMapInfoReturn) {
      getHelper(userURL).then((data) => {
        setUserMapInfoReturn(data)
      });
    }
  })

  if (!userMapInfoReturn) return <></>

  const { userMaps, recentFromFollowing } = userMapInfoReturn;

  const mapLimit = 100;

  return (
    <div className="owned-maps">
      <ViewMaps maps={userMaps} mapLimit={mapLimit} isOwner={true} />
      <div className="following-recent">
        <h1>Recent From Those You Follow</h1>
        {recentFromFollowing.length === 0 ? (
          <p>
            You're currently not following anyone. Head over to the{" "}
            <Link to={"/community"}>Community Page</Link> to explore and find
            some inspiration!
          </p>
        ) : (
          <div className="map-scroll-shell">
            {recentFromFollowing.map((map) => {
              return (
                <MapIcon
                  key={map.id}
                  map={map}
                  showName={true}
                  showCreator={true}
                />
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
