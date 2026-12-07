import "./mapIcon.css";
import { Link } from "react-router-dom";
import type { MapObject } from "../../../components/viewMaps/ViewMaps";
import ProfilePic from "../../../components/profilePic/profilePic";

interface Props {
  map: MapObject;
  showName?: boolean;
  showCreator?: boolean;
}

export default function MapIcon({ map, showName, showCreator }: Props) {
  const { id, src, name, user, userID } = map;

  return (
    <div className="community-icon image-shell">
      <Link to={`/community/view/${id}`}>
        <img
          src={`/maps${src}`}
          width={250}
          height={0}
          sizes="100%"
          style={{
            height: "auto",
          }}
          className="hidden md:block"
          alt={name}
        />
        <div className="overlay">
          <p>→</p>
        </div>
      </Link>
      {showName && <h2>{name}</h2>}
      {showCreator && (
        <Link className="user-info" to={`/community/user/${userID}`}>
          <ProfilePic userID={userID} size="small" />
          <div className="community-icon-creator">{user}</div>
        </Link>
      )}
    </div>
  );
}
