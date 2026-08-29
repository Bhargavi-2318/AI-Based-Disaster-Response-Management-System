import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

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
import RouteDispatch from "../pages/RouteDispatch/RouteDispatch";


/* =========================================================
   AUTHENTICATION
   ========================================================= */

function isAuthenticated() {
  const localAuth =
    localStorage.getItem("disasterAI_loggedIn") === "true";

  const sessionAuth =
    sessionStorage.getItem("disasterAI_loggedIn") === "true";

  return localAuth || sessionAuth;
}


/* =========================================================
   PROTECTED ROUTE
   ========================================================= */

function ProtectedRoute({ children }) {
  if (!isAuthenticated()) {
    return <Navigate to="/login" replace />;
  }

  return children;
}


/* =========================================================
   ROOT
   IMPORTANT:
   "/" ALWAYS opens Login.
   It must NOT redirect to Dashboard even when logged in.
   ========================================================= */

function RootRoute() {
  return <Navigate to="/login" replace />;
}


/* =========================================================
   LOGIN
   ========================================================= */

function LoginRoute() {
  return <Login />;
}


/* =========================================================
   UNKNOWN URL
   ========================================================= */

function UnknownRoute() {
  return <Navigate to="/login" replace />;
}


/* =========================================================
   APP ROUTES
   ========================================================= */

function AppRoutes() {
  return (
    <BrowserRouter>
      <Routes>

        {/* =========================
            ROOT
           ========================= */}

        <Route
          path="/"
          element={<RootRoute />}
        />


        {/* =========================
            LOGIN
           ========================= */}

        <Route
          path="/login"
          element={<LoginRoute />}
        />


        {/* =========================
            DASHBOARD
           ========================= */}

        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <MainLayout>
                <Dashboard />
              </MainLayout>
            </ProtectedRoute>
          }
        />


        {/* =========================
            AI ANALYTICS
           ========================= */}

        <Route
          path="/ai-analytics"
          element={
            <ProtectedRoute>
              <MainLayout>
                <Dashboard />
              </MainLayout>
            </ProtectedRoute>
          }
        />


        {/* =========================
            ZONES
           ========================= */}

        <Route
          path="/zones"
          element={
            <ProtectedRoute>
              <MainLayout>
                <Zones />
              </MainLayout>
            </ProtectedRoute>
          }
        />


        {/* =========================
            LIVE MAP
           ========================= */}

        <Route
          path="/map"
          element={
            <ProtectedRoute>
              <MainLayout>
                <MapView />
              </MainLayout>
            </ProtectedRoute>
          }
        />


        {/* =========================
            RESOURCES
           ========================= */}

        <Route
          path="/resources"
          element={
            <ProtectedRoute>
              <MainLayout>
                <Resources />
              </MainLayout>
            </ProtectedRoute>
          }
        />


        {/* =========================
            ALLOCATION
           ========================= */}

        <Route
          path="/allocation"
          element={
            <ProtectedRoute>
              <MainLayout>
                <Allocation />
              </MainLayout>
            </ProtectedRoute>
          }
        />


        {/* =========================
            ROUTE & DISPATCH
           ========================= */}

        <Route
          path="/route-dispatch"
          element={
            <ProtectedRoute>
              <MainLayout>
                <RouteDispatch />
              </MainLayout>
            </ProtectedRoute>
          }
        />


        {/* =========================
            DEPOTS
           ========================= */}

        <Route
          path="/depots"
          element={
            <ProtectedRoute>
              <MainLayout>
                <Depots />
              </MainLayout>
            </ProtectedRoute>
          }
        />


        {/* =========================
            TEAMS
           ========================= */}

        <Route
          path="/teams"
          element={
            <ProtectedRoute>
              <MainLayout>
                <Teams />
              </MainLayout>
            </ProtectedRoute>
          }
        />


        {/* =========================
            LIVE FEED
           ========================= */}

        <Route
          path="/feed"
          element={
            <ProtectedRoute>
              <MainLayout>
                <LiveFeed />
              </MainLayout>
            </ProtectedRoute>
          }
        />


        <Route
          path="/live-feed"
          element={
            <ProtectedRoute>
              <MainLayout>
                <LiveFeed />
              </MainLayout>
            </ProtectedRoute>
          }
        />


        {/* =========================
            UNKNOWN URL
           ========================= */}

        <Route
          path="*"
          element={<UnknownRoute />}
        />

      </Routes>
    </BrowserRouter>
  );
}


export default AppRoutes;