import "./Community.css";
import { Link } from "react-router-dom";
import ProfilePic from "../../components/profilePic/profilePic";
import { getHelper } from "../../utils/requestHelper";
import MapIcon from "./components/mapIcon";
import { communityMapsURL } from "../../../frontend-config";
import { useState, useEffect } from "react";
import { CommunityMaps, MapObject } from "@hexforge/common/interfaces/maps";

export interface CommunityCreations {
  popular: MapObject[];
  latest: MapObject[];
  popularCreators: { userInfo: UserInfo; maps: MapObject[] }[];
}

interface UserInfo {
  id: string;
  user: string;
}

export default function Community() {
  const [communityCreations, setCommunityCreations] = useState<CommunityMaps | null>(null)

  useEffect(() => {
    if (!communityCreations) {
      getHelper(communityMapsURL).then((data) => {
        setCommunityCreations(data)
      });
    }
  })

  if (!communityCreations) return <></>

  const { popular, latest, popularCreators } = communityCreations;

  return (
    <div className="community page">
      <div>
        <h1>Popular</h1>
        <div className="map-scroll-shell">
          {popular.map((map) => {
            return <MapIcon key={map.id} map={map} />;
          })}
        </div>
      </div>
      <div>
        <h1>Latest</h1>
        <div className="map-scroll-shell">
          {latest.map((map) => {
            return <MapIcon key={map.id} map={map} />;
          })}
        </div>
      </div>
      <div>
        <h1>Most Popular Creators</h1>
        {popularCreators.map(({ userInfo, maps }, index) => {
          const { id, user } = userInfo;
          return (
            <div className="top-user-maps" key={id}>
              <Link to={`/community/user/${id}`}>
                <h2>#{index + 1}</h2>
                <ProfilePic userID={id} />
                <h2>{user}</h2>
                <span>→</span>
              </Link>
              <div className="map-scroll-shell">
                {maps.map((map) => {
                  return <MapIcon key={map.id} map={map} />;
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
