import { Link, useLocation } from "react-router-dom";
import "./header.css";
import ProfilePic from "../profilePic/profilePic";

export default function Header() {
  const { pathname } = useLocation();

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
        {pathname === "/" && (
          <li className="hidden-menu-parent">
            <Link to="/user/maps">
              <button>Sign In / Up</button>
            </Link>
          </li>
        )}
        {pathname !== "/" && (
          <li className="hidden-menu-parent">
            <ProfilePic userID="TTkZiqVTRX" size="small" />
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
                <Link to="/">
                  <button className="invisible">Sign Out</button>
                </Link>
              </li>
            </ul>
          </li>
        )}
      </ul>
    </div>
  );
}
