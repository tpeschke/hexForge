import CommunityCreations from "./components/communityCreations/communityCreations";
import HomeBanner from "./components/homeBanner/homeBanner";
import Pricing from "./components/pricing/pricing";
import TryYourself from "./components/tryYourself/tryYourself";
import "./home.css";

export default function Home() {
  return (
    <div className="home page">
      <HomeBanner />
      <TryYourself />
      {/* <CommunityCreations /> */}
      {/* <Pricing /> */}
    </div>
  );
}
