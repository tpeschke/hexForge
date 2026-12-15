import { useState } from "react";
import "./Account.css";
import { Link } from "react-router-dom";
import Modal from "../../../components/modal/Modal";
import ProfilePic from "../../../components/profilePic/profilePic";
import priceOptions, { PriceOption } from "../../Home/components/pricing/utils/pricingOptions";
import copyToClipboard from "../../../utils/copyToClipboard";
import { useSelector } from "react-redux";
import { getUserInfo } from "../../../store/slices/userSlice";

export default function Account() {
  const { img, stringID } = useSelector(getUserInfo)

  const infoFromDB = {
    id: "TTkZiqVTRX",
    user: "Doubts McKensey",
    discordTag: null,
    priceTier: 0,
    following: [
      {
        id: "5lTVjOOqJQ",
        user: "Butts McCool",
      },
      {
        id: "P09fu9WpbN",
        user: "Tooter Horn",
      },
      {
        id: "tTZIfgUEcG",
        user: "CamelSpit",
      },
    ],
  };

  const [savedUserInfo, setSavedUserInfo] = useState(infoFromDB);
  const [userInfo, setUserInfo] = useState(infoFromDB);

  const { id, user, discordTag, priceTier, following } = userInfo;

  const updateInfo = (key: string, value: string | number) => {
    const newUserInfo = {
      ...userInfo,
      [key]: value,
    };

    setUserInfo(newUserInfo);
  };

  const updatePriceInfo = (key: string, value: number) => {
    return () => updateInfo(key, value);
  };

  const unfollowUser = (event: any, idToRemove: string) => {
    event.stopPropagation();
    const newFollowers = userInfo.following.filter(
      ({ id }) => id !== idToRemove
    );
    const newUserInfo = {
      ...userInfo,
      following: newFollowers,
    };

    setUserInfo(newUserInfo);
    setSavedUserInfo(newUserInfo);
  };

  const infoHasChanged =
    user !== savedUserInfo.user || discordTag !== savedUserInfo.discordTag;

  const pricingHasChanged = priceTier !== savedUserInfo.priceTier;

  const [showModal, setShowModal] = useState(false);

  return (
    <div className="account page">
      <div className="account-header">
        <span>
          <ProfilePic userImage={img} size="large" />
          <h1>Your Account Info</h1>
        </span>

        <button onClick={(_) => copyToClipboard(`/community/user/${id}`)}>
          Copy Link to Profile
        </button>
      </div>
      <div>
        <div>
          <h2>Basic Info</h2>
          <span>
            <strong>ID</strong> <p>{stringID}</p>
          </span>
          <span>
            <strong>User Name</strong>
            <input
              value={user}
              onChange={(event) => updateInfo("user", event.target.value)}
            />
          </span>
          <span>
            <strong>Discord Tag</strong>
            <input
              value={discordTag ? discordTag : ""}
              onChange={(event) => updateInfo("discordTag", event.target.value)}
            />
          </span>

          <div className="confirm-button-shell">
            {infoHasChanged && (
              <button onClick={(_) => setSavedUserInfo(userInfo)}>
                Confirm Changes
              </button>
            )}
          </div>

          <h2>Following</h2>
          <ul className="following">
            {following.map(({ id, user }) => {
              return (
                <li key={id}>
                  <span>
                    <ProfilePic />
                    <Link to={`/community/user/${id}`} target="_blank">
                      {user}
                    </Link>
                  </span>
                  <button
                    className="warn"
                    onClick={(event) => unfollowUser(event, id)}
                  >
                    Unfollow
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
        <div id="pricing">
          {/* <h2> Pricing Tier</h2>
          <h3>Current Tier</h3>
          <div className="account-pricing">
            <h4>{priceOptions[priceTier].name}</h4>
            <span>
              <p>{priceOptions[priceTier].price}</p>
              <strong>USD / Month</strong>
            </span>
            <p>{priceOptions[priceTier].subtitle}</p>
            <ul>
              {priceOptions[priceTier].benefits.map((benefit, index) => (
                <li key={index}>{benefit}</li>
              ))}
            </ul>
          </div>

          <h3>Tier Options</h3>
          {priceOptions.reduce((options, option, index) => {
            if (priceTier !== index) {
              options.push(
                <FormatPriceTier
                  key={index}
                  option={option}
                  onClick={updatePriceInfo("priceTier", index)}
                />
              );
            }
            return options;
          }, [] as JSX.Element[])}

          {pricingHasChanged && (
            <div className="confirm-button-shell">
              <button onClick={(_) => setSavedUserInfo(userInfo)}>
                Confirm Changes
              </button>
            </div>
          )} */}
        </div>
      </div>
      <div className="danger-zone">
        <h2 className="warning">Danger Zone</h2>
        <button className="warn" onClick={(_) => setShowModal(!showModal)}>
          Delete Account
        </button>
      </div>

      <Modal showModal={showModal}>
        <div className="warning-modal">
          <h1 className="warning">Warning</h1>
          <p>This is permanent!</p>
          <p>There's not going back!</p>
          <p>
            All your information and <strong>maps</strong> will be lost
          </p>
          <div>
            <button onClick={(_) => setShowModal(!showModal)}>
              In that case, nevermind...
            </button>
            <button onClick={(_) => setShowModal(!showModal)}>DO IT!</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function FormatPriceTier({
  option,
  onClick,
}: {
  option: PriceOption;
  onClick: Function;
}) {
  const { name, price, subtitle, benefits } = option;
  return (
    <div className="account-pricing option" onClick={() => onClick()}>
      <h4>{name}</h4>
      <span>
        <p>{price}</p> <strong>USD / Month</strong>
      </span>
      <p>{subtitle}</p>
      <ul>
        {benefits.map((benefit, index) => (
          <li key={index}>{benefit}</li>
        ))}
      </ul>
    </div>
  );
}
