import { Link } from "react-router-dom";
import "./footer.css";

export default function Footer() {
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
      link: "/user/maps",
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
        {/* Replace with Icons */}
        <p>Discord</p>
        <p>Facebook</p>
      </div>
      <div className="other-links">
        {pages.map(({ link, name }, index) => {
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
