import "./ViewMaps.css";
import { useState } from "react";
import reorderMaps from "./utilities/reorderMaps";
import { Link } from "react-router-dom";
import DeleteMap from "../../pages/User/maps/components/deleteMap";
import MapLink from "../../pages/User/maps/components/mapLink";
import Modal from "../modal/Modal";
import { MapObject } from '@hexforge/common/interfaces/maps'

export type orderOptions = "n" | "r" | "c";
export type orderUp = boolean;

interface Props {
  maps: MapObject[];
  mapLimit?: number;
  isOwner?: boolean;
}

export default function ViewMaps({ maps, mapLimit = 0, isOwner }: Props) {
  const [deleteIsOn, setDeleteIsOn] = useState(false);

  const [orderOption, setOrderOption] = useState<orderOptions>("n");
  const [orderDirection, setOrderDirection] = useState<orderUp>(true);

  const [orderedMaps, setOrderedMaps] = useState(
    reorderMaps([...maps], orderDirection, orderOption)
  );
  const [filteredMaps, setFilteredMaps] = useState([...orderedMaps]);

  const searchMaps = (searchTerm: string) => {
    if (searchTerm === "") {
      setFilteredMaps([...orderedMaps]);
    } else {
      const newFilteredMaps = orderedMaps.filter(({ name }) =>
        name.toUpperCase().includes(searchTerm)
      );

      setFilteredMaps(newFilteredMaps);
    }
  };

  const updateOrder = (buttonOption: orderOptions) => {
    if (buttonOption === orderOption) {
      setOrderDirection(!orderDirection);
      const newOrderedMap = reorderMaps(
        filteredMaps,
        !orderDirection,
        orderOption
      );
      setFilteredMaps(newOrderedMap);
      setOrderedMaps(newOrderedMap);
    } else {
      setOrderOption(buttonOption);
      const newOrderedMap = reorderMaps(
        filteredMaps,
        orderDirection,
        buttonOption
      );
      setFilteredMaps(newOrderedMap);
      setOrderedMaps(newOrderedMap);
    }
  };

  const [idToRemove, setIdToRemove] = useState<null | string>(null);

  const removeMap = () => {
    setOrderedMaps(orderedMaps.filter(({ id }) => id !== idToRemove));
    setFilteredMaps(filteredMaps.filter(({ id }) => id !== idToRemove));
    setIdToRemove(null);
  };

  return (
    <div className="user-maps page">
      <div className="search-and-filter">
        <input
          placeholder="Search"
          onBlur={(event) => searchMaps(event.target.value.toUpperCase())}
        />
        <button
          className={orderOption === "n" ? "selected" : ""}
          onClick={(_) => updateOrder("n")}
        >
          Name ({orderDirection ? "a" : "z"})
        </button>
        <button
          className={orderOption === "r" ? "selected" : ""}
          onClick={(_) => updateOrder("r")}
        >
          Recent ({orderDirection ? "↓" : "↑"})
        </button>
        <button
          className={orderOption === "c" ? "selected" : ""}
          onClick={(_) => updateOrder("c")}
        >
          Created ({orderDirection ? "↓" : "↑"})
        </button>
      </div>
      {isOwner && !deleteIsOn && (
        <div className="create-new">
          <button disabled={maps.length >= mapLimit}>New Map</button>
          <p>
            {maps.length} / {mapLimit}
          </p>
          <Link to={"/user/account#pricing"}>
            <button className={maps.length >= mapLimit ? "highlight" : ""}>
              Upgrade
            </button>
          </Link>
        </div>
      )}
      {deleteIsOn && <h3>Deleting Maps</h3>}
      <div className="user-maps-icons">
        {filteredMaps.map((map) => {
          if (deleteIsOn) {
            return (
              <DeleteMap key={map.id} map={map} removeMap={setIdToRemove} />
            );
          }
          return <MapLink key={map.id} map={map} isOwner={isOwner} />;
        })}
      </div>
      {isOwner && (
        <button
          className="delete-map"
          onClick={(_) => setDeleteIsOn(!deleteIsOn)}
        >
          Toggle Delete Map(s)
        </button>
      )}

      <Modal showModal={!!idToRemove}>
        <div className="warning-modal">
          <h1>Are You Sure?</h1>
          <p>This is permanent; there is no recovery.</p>
          <div>
            <button onClick={(_) => setIdToRemove(null)}>Nevermind...</button>
            <button onClick={(_) => removeMap()}>DO IT!</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
