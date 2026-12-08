import { MapObject } from "@hexforge/common/interfaces/maps";
import { useState } from "react";
import { Link } from "react-router-dom";
import mapNotFoundImage from '../../../../assets/mapNotFound.png'

interface Props {
  map: MapObject;
  isOwner?: boolean;
}

export default function MapLink({ map, isOwner }: Props) {
  const { id, src, name } = map;

  const [imageSource, setImageSource] = useState(src);
  const [hasError, setHasError] = useState(false);

  const handleError = () => {
    if (!hasError) {
      setImageSource(mapNotFoundImage);
      setHasError(true)
    }
  };

  const linkEndpoint = isOwner ? `/user/editor/${id}` : `/community/view/${id}`;

  return (
    <div>
      <Link to={linkEndpoint}>
        <div className="image-shell">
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
        </div>
        <h2>{name}</h2>
      </Link>
    </div>
  );
}
