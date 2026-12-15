import { useEffect } from "react";
import AllRoutes from "./routes/AllRoutes";
import { isUserLoggedOn, setUser } from "./store/slices/userSlice";
import "./styles.css";
import { useDispatch, useSelector } from "react-redux";
import { getHelper } from "./utils/requestHelper";
import { checkIfLoggedIn } from "../frontend-config";

export default function App() {
  // const [rows, setRows] = useState<number | null>(15);
  // const [hexesPerRow, setHexesPerRow] = useState<number | null>(7);

  // if (rows && hexesPerRow) {
  //   return <MapPage rows={rows} hexesPerRow={hexesPerRow} />;
  // }
  // return <StartPage setRows={setRows} setHexesPerRow={setHexesPerRow} />;

  const userIsLoggedIn = useSelector(isUserLoggedOn)
  const dispatch = useDispatch()

  useEffect(() => {
    if (!userIsLoggedIn) {
      getHelper(checkIfLoggedIn).then(data => {
        dispatch(setUser(data))
      })
    }
  }, []);

  return <AllRoutes />
}
