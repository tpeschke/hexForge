import { JSX, useEffect } from "react";
import { useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { infoHasBeenFetched, isUserLoggedOn } from "../store/slices/userSlice";

interface Props {
    children: JSX.Element,
    destination?: string
}

export default function LoggedInAuth({ children, destination = '/' }: Props) {
    const userInfoHasBeenFetched = useSelector(infoHasBeenFetched)
    const userIsLoggedIn = useSelector(isUserLoggedOn)
    const navigate = useNavigate()

    useEffect(() => {
        if (userInfoHasBeenFetched && !userIsLoggedIn) {
            navigate(destination)
        }
    }, [children, userInfoHasBeenFetched])

    return (
        <>
            {children}
        </>
    )
}