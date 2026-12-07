import { Routes, Route, Navigate } from "react-router-dom";
import Home from "./pages/Home/Home";
import Header from "./components/header/header";
import Footer from "./components/footer/footer";
import Community from "./pages/community/Community";
import View from "./pages/community/pages/View";
import UserView from "./pages/community/pages/UserView/UserView";

function RootLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    return (
        <div className="body">
            <Header />
            {children}
            <Footer />
        </div>
    );
}

export default () => {
    return (
        <Routes>
            <Route index element={
                <RootLayout>
                    <Home />
                </RootLayout>
            } />
            <Route path='community'>
                <Route index element={
                    <RootLayout>
                        <Community />
                    </RootLayout>
                } />
                <Route path='view/:mapID' element={
                    <RootLayout>
                        <View />
                    </RootLayout>
                } />
                <Route path='user/:userID' element={
                    <RootLayout>
                        <UserView />
                    </RootLayout>
                } />
            </Route>
            <Route path="*" element={<Navigate to='/' replace />} />
        </Routes>
    )
}