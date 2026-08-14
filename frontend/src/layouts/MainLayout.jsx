import Sidebar from "../components/Dashboard/Sidebar";
import Navbar from "../components/Layout/Navbar";

function MainLayout({ children }) {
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
        <Navbar />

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