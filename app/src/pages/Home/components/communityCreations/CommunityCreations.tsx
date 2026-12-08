import { Link } from "react-router-dom";
import { getHelper } from "../../../../utils/requestHelper";
import "./CommunityCreations.css";
import { useEffect, useState } from "react";
import { featuredMapsURL } from '../../../../../frontend-config'
import { MapObject } from "@hexforge/common/interfaces/maps";
import mapNotFoundImage from '../../../../assets/mapNotFound.png'

interface Dimension {
  width: string,
  sizes: string
}

export default function CommunityCreations() {
  const [featuredMaps, setFeaturedMaps] = useState<MapObject[] | null>(null)

  useEffect(() => {
    if (!featuredMaps) {
      getHelper(featuredMapsURL).then((data) => {
        setFeaturedMaps(data)
      });
    }
  })

  const dimensionsArray: Dimension[] = [
    {
      width: "32%",
      sizes: "125%",
    },
    {
      width: "40%",
      sizes: "225%",
    },
    {
      width: "26%",
      sizes: "200%",
    },
    {
      width: "18%",
      sizes: "200%",
    },
    {
      width: "30%",
      sizes: "200%",
    },
    {
      width: "20%",
      sizes: "200%",
    },
    {
      width: "30%",
      sizes: "200%",
    },
  ];

  if (!featuredMaps) return <></>

  return (
    <div className="community-creations">
      <h1>See What The Community Has Created</h1>
      <div className="community-maps">
        {featuredMaps.map(({ src, id }, index) => <FeaturedMap key={id} id={id} src={src} dimensions={dimensionsArray[index]} />)}
      </div>

      <Link to="/community">
        <button>See More</button>
      </Link>
    </div>
  );
}

function FeaturedMap({ id, src, dimensions }: { id: string, src: string, dimensions: Dimension }) {
  const [imageSource, setImageSource] = useState(src);
  const [hasError, setHasError] = useState(false);

  const handleError = () => {
    if (!hasError) {
      setImageSource(mapNotFoundImage);
      setHasError(true)
    }
  };

  const { width, sizes } = dimensions;

  return (
    <Link
      to={`/community/view/${id}`}
      style={{
        height: "200px",
        width,
      }}
    >
      <img
        src={imageSource}
        width={0}
        height={0}
        sizes={sizes}
        style={{
          width: "auto",
          height: sizes,
        }}
        className="hidden md:block"
        alt="examples of community maps"
        onError={handleError}
      />
    </Link>
  );
}