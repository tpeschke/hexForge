import { Routes, Route, Navigate } from "react-router-dom";
import Home from "./pages/Home/Home";
import Header from "./components/header/header";
import Footer from "./components/footer/footer";
import Community from "./pages/community/Community";

function RootLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    return (
        <html lang="en">
            <body>
                <Header />
                {children}
                <Footer />
            </body>
        </html>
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
            </Route>
            <Route path="*" element={<Navigate to='/' replace />} />
        </Routes>
    )
}