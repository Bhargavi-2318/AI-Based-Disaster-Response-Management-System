import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import MainLayout from "../layouts/MainLayout";

import Login from "../pages/Login/Login";

import Dashboard from "../pages/Dashboard/Dashboard";
import Zones from "../pages/Zones/Zones";
import MapView from "../pages/MapView/MapView";
import Resources from "../pages/Resources/Resources";
import Allocation from "../pages/Allocation/Allocation";
import Depots from "../pages/Depots/Depots";
import Teams from "../pages/Teams/Teams";
import LiveFeed from "../pages/LiveFeed/LiveFeed";

function isAuthenticated() {
  const localAuth =
    localStorage.getItem("disasterAI_loggedIn") === "true";

  const sessionAuth =
    sessionStorage.getItem("disasterAI_loggedIn") === "true";

  return localAuth || sessionAuth;
}

function ProtectedRoutes() {
  if (!isAuthenticated()) {
    return <Navigate to="/login" replace />;
  }

  return (
    <MainLayout>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/zones" element={<Zones />} />
        <Route path="/map" element={<MapView />} />
        <Route path="/resources" element={<Resources />} />
        <Route path="/allocation" element={<Allocation />} />
        <Route path="/depots" element={<Depots />} />
        <Route path="/teams" element={<Teams />} />
        <Route path="/feed" element={<LiveFeed />} />
        <Route path="/live-feed" element={<LiveFeed />} />

        <Route
          path="*"
          element={<Navigate to="/" replace />}
        />
      </Routes>
    </MainLayout>
  );
}

function AppRoutes() {
  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/login"
          element={<Login />}
        />

        <Route
          path="/*"
          element={<ProtectedRoutes />}
        />
      </Routes>
    </BrowserRouter>
  );
}

export default AppRoutes;