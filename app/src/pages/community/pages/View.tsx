import { useLocation } from "react-router-dom";

export default function View() {
  const { pathname } = useLocation();
  const [ , , , mapID] = pathname.split('/')

  return (
    <div className="view page">
      <p>I'm not doing this page until I'm combining the repos</p>
      <p>Viewing Map {mapID} as a Non-Owner</p>
      <p>Able to Toggle Between Hex and Drawn Map</p>
      <p>Needs Link to User</p>
      <p>Copy Map for those with the functionality</p>
    </div>
  );
}
