import { Link } from "react-router-dom";
import { getHelper } from "../../../../utils/requestHelper";
import "./communityCreations.css";
import { useEffect, useState } from "react";
import {featuredMapsURL} from '../../../../../frontend-config'
import { MapObject } from "@hexforge/common/interfaces/maps";

export default function CommunityCreations() {
  const [featuredMaps, setFeaturedMaps] = useState<MapObject[] | null>(null)

  useEffect(() => {
    if (!featuredMaps) {
      getHelper(featuredMapsURL).then((data) => {
        setFeaturedMaps(data)
      });
    }
  })

  const dimensionsArray = [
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
console.log(featuredMaps)
  if (!featuredMaps) return <></>

  return (
    <div className="community-creations">
      <h1>See What The Community Has Created</h1>
      <div className="community-maps">
        {featuredMaps.map(({ src, id }, index) => {
          const { width, sizes } = dimensionsArray[index];
          return (
            <Link
              to={`/community/view/${id}`}
              key={index}
              style={{
                height: "200px",
                width,
              }}
            >
              <img
                src={`/maps${src}`}
                width={0}
                height={0}
                sizes={sizes}
                style={{
                  width: "auto",
                  height: sizes,
                }}
                className="hidden md:block"
                alt="examples of community maps"
              />
            </Link>
          );
        })}
      </div>

      <Link to="/community">
        <button>See More</button>
      </Link>
    </div>
  );
}
