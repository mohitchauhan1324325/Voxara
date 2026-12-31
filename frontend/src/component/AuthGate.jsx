
import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import App from "../App";
import Login from "./Login";
import Signup from "./Signup";
import LandingPage from "./LandingPage";

export default function AuthGate() {
    const { user, loading } = useAuth();

    const [page, setPage] = useState("landing");

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-950 text-white">
                Loading Voxara...
            </div>
        );
    }

    if (user) {
        return <App />;
    }

    if (page === "login") {
        return <Login onSwitch={() => setPage("signup")} />;
    }

    if (page === "signup") {
        return <Signup onSwitch={() => setPage("login")} />;
    }

    return (
        <LandingPage
            onGetStarted={() => setPage("signup")}
            onLogin={() => setPage("login")}
        />
    );
}
