import { Link } from "react-router-dom";
import type { MapObject } from "../../components/viewMaps/ViewMaps";

interface Props {
  map: MapObject;
  isOwner?: boolean;
}

export default function MapLink({ map, isOwner }: Props) {
  const { id, src, name } = map;

  const linkEndpoint = isOwner ? `/user/editor/${id}` : `/community/view/${id}`;

  return (
    <div>
      <Link to={linkEndpoint}>
        <div className="image-shell">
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
        </div>
        <h2>{name}</h2>
      </Link>
    </div>
  );
}
