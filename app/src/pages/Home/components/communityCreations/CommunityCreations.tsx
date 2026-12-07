import { Link } from "react-router-dom";
import { getHelper } from "../../../../utils/requestHelper";
import "./communityCreations.css";

interface FeaturedMap {
  id: string;
  src: string;
}

export default async function CommunityCreations() {
  const featuredMaps: FeaturedMap[] = await getHelper("/api/maps/featured");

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
