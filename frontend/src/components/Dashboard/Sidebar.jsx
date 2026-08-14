import { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  Map,
  AlertTriangle,
  Package,
  Building2,
  Users,
  Radio,
  Zap,
  ShieldAlert,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import "./Sidebar.css";

const NAV_ITEMS = [
  { label: "Overview", to: "/", icon: LayoutDashboard },
  { label: "Live Map", to: "/map", icon: Map },
  { label: "Zones", to: "/zones", icon: AlertTriangle },
  { label: "Resources", to: "/resources", icon: Package },
  { label: "Depots", to: "/depots", icon: Building2 },
  { label: "Teams", to: "/teams", icon: Users },
  { label: "Live Feed", to: "/feed", icon: Radio },
  { label: "Allocation", to: "/allocation", icon: Zap },
];

export default function Sidebar() {
  const location = useLocation();

  const [collapsed, setCollapsed] = useState(() => {
    return localStorage.getItem("sidebarCollapsed") === "true";
  });

  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    localStorage.setItem("sidebarCollapsed", collapsed);
  }, [collapsed]);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  useEffect(() => {
    document.body.classList.toggle("sidebar-mobile-open", mobileOpen);

    return () => {
      document.body.classList.remove("sidebar-mobile-open");
    };
  }, [mobileOpen]);

  const toggleCollapsed = () => {
    setCollapsed((current) => !current);
  };

  const closeMobileSidebar = () => {
    setMobileOpen(false);
  };

  return (
    <>
      {/* Mobile menu trigger */}
      <button
        type="button"
        className="mobile-sidebar-trigger"
        onClick={() => setMobileOpen(true)}
        aria-label="Open navigation menu"
        aria-expanded={mobileOpen}
      >
        <Menu size={20} strokeWidth={2} />
      </button>

      {/* Mobile overlay */}
      {mobileOpen && (
        <button
          type="button"
          className="sidebar-mobile-overlay"
          onClick={closeMobileSidebar}
          aria-label="Close navigation menu"
        />
      )}

      <aside
        className={`sidebar ${collapsed ? "sidebar-collapsed" : ""} ${mobileOpen ? "sidebar-mobile-open" : ""
          }`}
      >
        {/* Logo */}
        <div className="sidebar-logo">
          <div className="sidebar-brand">
            <div className="sidebar-logo-icon">
              <ShieldAlert size={22} strokeWidth={2.1} />
            </div>

            <div className="sidebar-logo-text">
              <h1>DisasterAI</h1>
              <span>Command Center</span>
            </div>
          </div>

          {/* Desktop collapse button */}
          <button
            type="button"
            className="sidebar-collapse-btn"
            onClick={toggleCollapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <ChevronRight size={16} />
            ) : (
              <ChevronLeft size={16} />
            )}
          </button>

          {/* Mobile close button */}
          <button
            type="button"
            className="sidebar-mobile-close"
            onClick={closeMobileSidebar}
            aria-label="Close navigation menu"
          >
            <X size={19} />
          </button>
        </div>

        {/* Navigation */}
        <nav className="sidebar-nav" aria-label="Main navigation">
          <div className="nav-section-label">Navigation</div>

          {NAV_ITEMS.map(({ label, to, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              title={collapsed ? label : undefined}
              className={({ isActive }) =>
                `nav-item${isActive ? " active" : ""}`
              }
              onClick={closeMobileSidebar}
            >
              <span className="nav-icon">
                <Icon size={17} strokeWidth={2} />
              </span>

              <span className="nav-label">{label}</span>
            </NavLink>
          ))}
        </nav>

        {/* Footer */}
        <div className="sidebar-footer">
          <div className="status-indicator">
            <div className="status-dot" />
            <span className="status-text">API Online — :8000</span>
          </div>
        </div>
      </aside>
    </>
  );
}