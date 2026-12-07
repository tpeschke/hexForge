import "./homeBanner.css";
import banner from './assets/banner.jpg'

export default function HomeBanner() {
  return (
    <div className="home-banner">
      <img
        src={banner}
        width={1690}
        height={1250}
        className="hidden md:block"
        alt="an example of the editor in action"
      />
      <div className="subtitle">
        <h2>Beautiful Maps, Made Simple</h2>
      </div>
    </div>
  );
}
