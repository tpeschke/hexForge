import { Link } from "react-router-dom";
import "./header.css";
import ProfilePic from "../profilePic/profilePic";
import { signInURL, signOutURL } from "../../../frontend-config";
import { useSelector } from "react-redux";
import { getUserImage, isUserLoggedOn } from "../../store/slices/userSlice";

export default function Header({ pathname }: { pathname: string }) {
  const userIsLoggedIn = useSelector(isUserLoggedOn)
   const userImage = useSelector(getUserImage)

  return (
    <div className="header">
      <Link to="/">
        <h1>
          <em>H</em>ex<em>F</em>orge
        </h1>
      </Link>
      <ul>
        <li>
          <Link to="/community">
            <button className="invisible" disabled={pathname === "/community"}>
              Community
            </button>
          </Link>
        </li>
        {!userIsLoggedIn && (
          <li className="hidden-menu-parent">
            <a className='header-spacer' href={signInURL} data-tooltip-id="my-tooltip" data-tooltip-content="Log In">
              <button>Sign In / Up</button>
            </a>
          </li>
        )}
        {userIsLoggedIn && (
          <li className="hidden-menu-parent">
            <ProfilePic userImage={userImage} size="small" />
            <ul className="hidden-menu">
              <li>
                <Link to="/user/maps">
                  <button
                    className="invisible"
                    disabled={pathname === "/user/maps"}
                  >
                    Your Maps
                  </button>
                </Link>
              </li>
              <li>
                <Link to="/user/account">
                  <button
                    className="invisible"
                    disabled={pathname === "/user/account"}
                  >
                    Your Account
                  </button>
                </Link>
              </li>
              <li>
                <a className='header-spacer' href={signOutURL} data-tooltip-id="my-tooltip" data-tooltip-content="Log Out">
                  <button className="invisible">Sign Out</button>
                </a>
              </li>
            </ul>
          </li>
        )}
      </ul>
    </div>
  );
}
