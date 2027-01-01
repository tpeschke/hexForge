import { Link } from "react-router-dom";
import "./footer.css";
import { useSelector } from "react-redux";
import { isUserLoggedOn } from "../../store/slices/userSlice";
import { signInURL, signOutURL } from "../../../frontend-config";

export default function Footer() {
  const userIsLoggedIn = useSelector(isUserLoggedOn)

  const pages = [
    {
      link: "/",
      name: "Home",
    },
    {
      link: "/community",
      name: "Community",
    },
    {
      link: "",
      name: "Sign In / Up",
    },
    {
      link: "/faq",
      name: "FAQs",
    },
    {
      link: "/privacyPolicy",
      name: "Privacy Policy",
    },
    {
      link: "/termsOfService",
      name: "Terms of Service",
    },
    {
      link: "/contact",
      name: "Contact",
    },
  ];

  const outsideLinks = [
    {
      link: "https://stone-fish.com/",
      name: "Stone Fish Games",
    },
  ];

  return (
    <div className="footer">
      <div className="socials">
        <a href="https://discord.com/invite/G8GVTME" target="_blank">
          <i className="fa-brands fa-discord"></i>
        </a>
      </div>
      <div className="other-links">
        {pages.map(({ link, name }, index) => {
          if (link === "" && userIsLoggedIn) {
            return (
              <a href={signOutURL} key={index}>
                <button>Sign Out</button>
              </a>
            );
          } else if (link === "" && !userIsLoggedIn) {
            return (
              <a href={signInURL} key={index}>
                <button>Sign In / Up</button>
              </a>
            );
          }

          return (
            <Link to={link} key={index}>
              <button>{name}</button>
            </Link>
          );
        })}
      </div>
      <div className="other-links outside">
        {outsideLinks.map(({ link, name }, index) => {
          return (
            <a href={link} key={index} target="_blank">
              <button>{name}</button>
            </a>
          );
        })}
      </div>
    </div>
  );
}
