import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import Home from "../pages/Home/Home";
import Header from "../components/header/header";
import Footer from "../components/footer/footer";
import Community from "../pages/community/Community";
import View from "../pages/community/pages/View";
import UserView from "../pages/community/pages/UserView/UserView";
import FAQ from "../pages/Faq/Faq";
import PrivacyPolicy from "../pages/PrivacyPolicy/PrivacyPolicy";
import TermsOfService from "../pages/TermsOfService/TermsofService";
import Contact from "../pages/Contact/Contact";
import { useEffect } from "react";
import UserMaps from "../pages/User/maps/UserMaps";
import Account from "../pages/User/account/Account";
import MapPage from "../pages/MapPage/MapPage";
import LoggedInAuth from "./LoggedInAuth";

export function RootLayout({
    pathname,
    children,
}: Readonly<{
    pathname: string,
    children: React.ReactNode;
}>) {
    useEffect(() => {
        window.scrollTo(0, 0);
    }, [pathname]);

    return (
        <div className="body">
            <Header pathname={pathname} />
            {children}
            <Footer />
        </div>
    );
}

export default () => {
    const { pathname } = useLocation();

    return (
        <Routes>
            <Route index element={
                <RootLayout pathname={pathname}>
                    <Home />
                </RootLayout>
            } />
            <Route path='user'>
                <Route path='maps' element={
                    <LoggedInAuth>
                        <RootLayout pathname={pathname}>
                            <UserMaps />
                        </RootLayout>
                    </LoggedInAuth>
                } />
                <Route path='account' element={
                    <LoggedInAuth>
                        <RootLayout pathname={pathname}>
                            <Account />
                        </RootLayout>
                    </LoggedInAuth>
                } />
                <Route path='editor/:mapID' element={
                    <LoggedInAuth>
                        <RootLayout pathname={pathname}>
                            <MapPage />
                        </RootLayout>
                    </LoggedInAuth>
                } />
            </Route>
            <Route path='community'>
                <Route index element={
                    <RootLayout pathname={pathname}>
                        <Community />
                    </RootLayout>
                } />
                <Route path='view/:mapID' element={
                    <RootLayout pathname={pathname}>
                        <View pathname={pathname} />
                    </RootLayout>
                } />
                <Route path='user/:userID' element={
                    <RootLayout pathname={pathname}>
                        <UserView pathname={pathname} />
                    </RootLayout>
                } />
            </Route>
            <Route path='faq' element={
                <RootLayout pathname={pathname}>
                    <FAQ />
                </RootLayout>
            } />
            <Route path='privacyPolicy' element={
                <RootLayout pathname={pathname}>
                    <PrivacyPolicy />
                </RootLayout>
            } />
            <Route path='termsOfService' element={
                <RootLayout pathname={pathname}>
                    <TermsOfService />
                </RootLayout>
            } />
            <Route path='contact' element={
                <RootLayout pathname={pathname}>
                    <Contact />
                </RootLayout>
            } />
            <Route path="*" element={<Navigate to='/' replace />} />
        </Routes>
    )
}