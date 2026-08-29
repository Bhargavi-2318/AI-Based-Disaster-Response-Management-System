import { useNavigate } from "react-router-dom";

import Sidebar from "../components/Dashboard/Sidebar";
import Navbar from "../components/Layout/Navbar";


function MainLayout({ children }) {
  const navigate = useNavigate();


  /* =========================================================
     LOGOUT
     ========================================================= */

  const handleLogout = () => {

    /* Clear local authentication */
    localStorage.removeItem("disasterAI_loggedIn");
    localStorage.removeItem("disasterAI_user");

    /* Clear session authentication */
    sessionStorage.removeItem("disasterAI_loggedIn");
    sessionStorage.removeItem("disasterAI_user");
    sessionStorage.removeItem("disasterAI_loginSession");
    sessionStorage.removeItem("disasterAI_remember");

    /* Show intro after logout */
    sessionStorage.setItem(
      "disasterAI_show_intro",
      "true"
    );

    /* Go to login */
    navigate("/login", {
      replace: true,
    });
  };


  return (
    <div
      style={{
        display: "flex",
        minHeight: "100vh",
        background: "#080d18",
      }}
    >

      <Sidebar />

      <div
        style={{
          flex: 1,
          minWidth: 0,
          display: "flex",
          flexDirection: "column",
          background: "#080d18",
        }}
      >

        <Navbar onLogout={handleLogout} />

        <main
          style={{
            flex: 1,
            padding: "24px",
            overflowY: "auto",
            background: "#080d18",
          }}
        >
          {children}
        </main>

      </div>

    </div>
  );
}

export default MainLayout;