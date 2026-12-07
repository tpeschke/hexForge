import type { MapObject } from "../../components/viewMaps/ViewMaps";

interface Props {
  map: MapObject;
  removeMap: Function;
}

export default function DeleteMap({ map, removeMap }: Props) {
  const { id, src, name } = map;

  return (
    <div onClick={(_) => removeMap(id)}>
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
          <p className="warn">X</p>
        </div>
      </div>
      <h2 className="deleting">{name}</h2>
    </div>
  );
}
