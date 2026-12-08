import "./mapIcon.css";
import { Link } from "react-router-dom";
import ProfilePic from "../../../components/profilePic/profilePic";
import { MapObject } from "@hexforge/common/interfaces/maps";
import { useState } from "react";
import mapNotFoundImage from '../../../assets/mapNotFound.png'

interface Props {
  map: MapObject;
  showName?: boolean;
  showCreator?: boolean;
}

export default function MapIcon({ map, showName, showCreator }: Props) {
  const { id, src, name, user, userID } = map;

  const [imageSource, setImageSource] = useState(src);
  const [hasError, setHasError] = useState(false);

  const handleError = () => {
    if (!hasError) {
      setImageSource(mapNotFoundImage);
      setHasError(true)
    }
  };

  return (
    <div className="community-icon image-shell">
      <Link to={`/community/view/${id}`}>
        <img
          src={imageSource}
          width={250}
          height={0}
          sizes="100%"
          style={{
            height: "auto",
          }}
          className="hidden md:block"
          alt={name}
          onError={handleError}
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
