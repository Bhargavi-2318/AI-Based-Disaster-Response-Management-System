import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import "./Navbar.css";
import { getZones } from "../../services/zoneService";

function Navbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const isDashboardPage = location.pathname === "/dashboard" || location.pathname === "/";

  const [zones, setZones] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");

  const [notifications, setNotifications] = useState([
    {
      id: 1,
      type: "high",
      title: "High Risk Alert",
      message: "3 high-risk disaster zones detected.",
    },
    {
      id: 2,
      type: "medium",
      title: "Resource Update",
      message: "Medical resources require attention.",
    },
    {
      id: 3,
      type: "low",
      title: "System Update",
      message: "Disaster monitoring is active.",
    },
  ]);

  const storedUsername =
    localStorage.getItem("disasterAI_user") ||
    sessionStorage.getItem("disasterAI_user");

  const [username, setUsername] = useState(
    storedUsername && /^Admin\s*[1-3]$/i.test(storedUsername.trim())
      ? storedUsername.trim()
      : "Admin 1"
  );

  useEffect(() => {
    if (!storedUsername || !/^Admin\s*[1-3]$/i.test(storedUsername.trim())) {
      localStorage.setItem("disasterAI_user", "Admin 1");
      sessionStorage.setItem("disasterAI_user", "Admin 1");
    }
  }, [storedUsername]);

  const [theme, setTheme] = useState(
    localStorage.getItem("adminTheme") || "dark"
  );

  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [activeModal, setActiveModal] = useState(null);

  const [newUsername, setNewUsername] = useState(username);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [preferences, setPreferences] = useState({
    alerts: true,
    resourceUpdates: true,
    systemUpdates: true,
  });

  const [security, setSecurity] = useState({
    twoFactor: false,
    loginAlerts: true,
  });

  const [systemSettings, setSystemSettings] = useState({
    autoRefresh: true,
    soundAlerts: false,
  });

  const notificationRef = useRef(null);
  const profileRef = useRef(null);

  useEffect(() => {
    const savedPreferences = localStorage.getItem(
      "notificationPreferences"
    );

    const savedSecurity = localStorage.getItem(
      "securitySettings"
    );

    const savedSystemSettings = localStorage.getItem(
      "systemSettings"
    );

    if (savedPreferences) {
      setPreferences(JSON.parse(savedPreferences));
    }

    if (savedSecurity) {
      setSecurity(JSON.parse(savedSecurity));
    }

    if (savedSystemSettings) {
      setSystemSettings(JSON.parse(savedSystemSettings));
    }
  }, []);

  useEffect(() => {
    const loadZones = async () => {
      try {
        const data = await getZones();
        setZones(data);
      } catch (error) {
        console.error("Failed to load zones for search:", error);
        setZones([]);
      }
    };

    loadZones();
  }, []);

  useLayoutEffect(() => {
    const html = document.documentElement;
    const body = document.body;

    const resolvedTheme =
      theme === "system"
        ? window.matchMedia("(prefers-color-scheme: light)").matches
          ? "light"
          : "dark"
        : theme;

    const themeClasses = [
      "light",
      "light-theme",
      "theme-light",
      "dark",
      "dark-theme",
      "theme-dark",
    ];

    themeClasses.forEach((className) => {
      html.classList.remove(className);
      body.classList.remove(className);
    });

    if (resolvedTheme === "light") {
      html.classList.add("light", "light-theme", "theme-light");
      body.classList.add("light", "light-theme", "theme-light");
    } else {
      html.classList.add("dark", "dark-theme", "theme-dark");
      body.classList.add("dark", "dark-theme", "theme-dark");
    }

    html.setAttribute("data-theme", resolvedTheme);
    body.setAttribute("data-theme", resolvedTheme);

    html.style.colorScheme = resolvedTheme;

    localStorage.setItem("adminTheme", theme);

    return () => {
      const currentHtml = document.documentElement;
      const currentBody = document.body;

      themeClasses.forEach((className) => {
        currentHtml.classList.remove(className);
        currentBody.classList.remove(className);
      });

      currentHtml.removeAttribute("data-theme");
      currentBody.removeAttribute("data-theme");
      currentHtml.style.removeProperty("color-scheme");
    };
  }, [theme]);

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (
        notificationRef.current &&
        !notificationRef.current.contains(event.target)
      ) {
        setShowNotifications(false);
      }

      if (
        profileRef.current &&
        !profileRef.current.contains(event.target)
      ) {
        setShowProfile(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);

    return () => {
      document.removeEventListener(
        "mousedown",
        handleOutsideClick
      );
    };
  }, []);

  const deleteNotification = (id) => {
    setNotifications((current) =>
      current.filter(
        (notification) => notification.id !== id
      )
    );
  };

  const openModal = (modal) => {
    setShowProfile(false);
    setShowNotifications(false);
    setActiveModal(modal);
  };

  const closeModal = () => {
    setActiveModal(null);

    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
  };

  const handleLogout = () => {
    localStorage.removeItem("disasterAI_loggedIn");
    localStorage.removeItem("disasterAI_user");

    sessionStorage.removeItem("disasterAI_loggedIn");
    sessionStorage.removeItem("disasterAI_user");

    setShowProfile(false);
    setShowNotifications(false);
    setActiveModal(null);

    navigate("/login", { replace: true });
  };

  const saveUsername = () => {
    const trimmedUsername = newUsername.trim();

    if (trimmedUsername.length < 3) {
      alert("Username must contain at least 3 characters.");
      return;
    }

    setUsername(trimmedUsername);

    localStorage.setItem(
      "adminUsername",
      trimmedUsername
    );

    closeModal();
  };

  const changePassword = () => {
    if (
      !currentPassword ||
      !newPassword ||
      !confirmPassword
    ) {
      alert("Please fill all password fields.");
      return;
    }

    if (newPassword.length < 8) {
      alert(
        "New password must contain at least 8 characters."
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      alert(
        "New password and confirm password do not match."
      );
      return;
    }

    alert("Password changed successfully.");

    closeModal();
  };

  const savePreferences = (updatedPreferences) => {
    setPreferences(updatedPreferences);

    localStorage.setItem(
      "notificationPreferences",
      JSON.stringify(updatedPreferences)
    );
  };

  const saveSecurity = (updatedSecurity) => {
    setSecurity(updatedSecurity);

    localStorage.setItem(
      "securitySettings",
      JSON.stringify(updatedSecurity)
    );
  };

  const saveSystemSettings = (updatedSettings) => {
    setSystemSettings(updatedSettings);

    localStorage.setItem(
      "systemSettings",
      JSON.stringify(updatedSettings)
    );
  };

  const handleThemeChange = (selectedTheme) => {
    setTheme(selectedTheme);
  };

  const filteredZones = searchQuery.trim()
    ? zones.filter((zone) => {
      const query = searchQuery.trim().toLowerCase();

      return [
        zone.name,
        zone.state,
        zone.district,
        zone.disaster_type,
        zone.severity,
        zone.description,
      ].some((value) =>
        String(value || "").toLowerCase().includes(query)
      );
    })
    : [];

  return (
    <>
      {isDashboardPage && (
        <header className="navbar">
          <div className="navbar-title">
            <h2>Command Dashboard</h2>
            <p>
              Real-time Disaster Response Management
            </p>
          </div>

          <div className="navbar-actions">

            {/* SEARCH */}
            <div className="navbar-search-wrapper">
              <div className="navbar-search">
                <span>⌕</span>

                <input
                  type="text"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Search disasters, zones..."
                  aria-label="Search disasters and zones"
                />

                {searchQuery && (
                  <button
                    type="button"
                    className="search-clear"
                    onClick={() => setSearchQuery("")}
                    aria-label="Clear search"
                  >
                    ×
                  </button>
                )}
              </div>

              {searchQuery.trim() && (
                <div className="search-results">
                  <div className="search-results-header">
                    <span>Search Results</span>
                    <small>{filteredZones.length} found</small>
                  </div>

                  {filteredZones.length === 0 ? (
                    <div className="search-no-results">
                      <strong>No results found</strong>
                      <span>
                        Try a zone, state, disaster type or risk level.
                      </span>
                    </div>
                  ) : (
                    filteredZones.map((zone) => (
                      <button
                        type="button"
                        className="search-result-item"
                        key={zone.id}
                        onClick={() => {
                          setSearchQuery(zone.name);
                        }}
                      >
                        <div className="search-result-main">
                          <strong>{zone.name}</strong>
                          <span>
                            {zone.district}, {zone.state}
                          </span>
                        </div>

                        <div className="search-result-meta">
                          <span className={`search-risk ${zone.severity}`}>
                            {zone.severity.toUpperCase()}
                          </span>
                          <span className="search-disaster">
                            {zone.disaster_type}
                          </span>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* NOTIFICATIONS */}
            <div
              className="notification-wrapper"
              ref={notificationRef}
            >
              <button
                className="notification-btn"
                onClick={() => {
                  setShowNotifications(
                    !showNotifications
                  );

                  setShowProfile(false);
                }}
                aria-label="Notifications"
              >
                🔔

                {notifications.length > 0 && (
                  <span className="notification-badge">
                    {notifications.length}
                  </span>
                )}
              </button>

              {showNotifications && (
                <div className="notification-panel">

                  <div className="notification-header">
                    <div>
                      <h3>Notifications</h3>

                      <p>
                        Recent system activity
                      </p>
                    </div>

                    <span>
                      {notifications.length} New
                    </span>
                  </div>

                  {notifications.length === 0 ? (
                    <div className="no-notifications">
                      <span>✓</span>
                      <p>No new notifications</p>
                    </div>
                  ) : (
                    notifications.map(
                      (notification) => (
                        <div
                          className="notification-item"
                          key={notification.id}
                        >
                          <span
                            className={`notification-dot ${notification.type}`}
                          ></span>

                          <div className="notification-content">
                            <strong>
                              {notification.title}
                            </strong>

                            <p>
                              {notification.message}
                            </p>
                          </div>

                          <button
                            className="notification-delete"
                            onClick={() =>
                              deleteNotification(
                                notification.id
                              )
                            }
                            title="Delete notification"
                          >
                            ×
                          </button>
                        </div>
                      )
                    )
                  )}
                </div>
              )}
            </div>

            {/* PROFILE */}
            <div
              className="profile-wrapper"
              ref={profileRef}
            >
              <button
                className="profile-btn"
                onClick={() => {
                  setShowProfile(!showProfile);

                  setShowNotifications(false);
                }}
              >
                <span className="profile-avatar">
                  {username.charAt(0).toUpperCase()}
                </span>

                <span className="profile-info">
                  <strong>{username}</strong>

                  <small>
                    Administrator
                  </small>
                </span>

                <span className="profile-arrow">
                  {showProfile ? "⌃" : "⌄"}
                </span>
              </button>

              {showProfile && (
                <div className="profile-dropdown">

                  {/* PROFILE HEADER */}
                  <div className="profile-dropdown-header">
                    <div className="profile-avatar large">
                      {username.charAt(0).toUpperCase()}
                    </div>

                    <div>
                      <strong>
                        {username}
                      </strong>

                      <p>
                        System Administrator
                      </p>
                    </div>
                  </div>

                  <div className="profile-divider"></div>

                  {/* PROFILE */}
                  <button
                    className="profile-menu-item"
                    onClick={() =>
                      openModal("profile")
                    }
                  >
                    <span>👤</span>

                    <div>
                      <strong>Profile</strong>

                      <small>
                        View account details
                      </small>
                    </div>
                  </button>

                  {/* USERNAME */}
                  <button
                    className="profile-menu-item"
                    onClick={() =>
                      openModal("username")
                    }
                  >
                    <span>✏️</span>

                    <div>
                      <strong>
                        Change Username
                      </strong>

                      <small>
                        Update your username
                      </small>
                    </div>
                  </button>

                  {/* PASSWORD */}
                  <button
                    className="profile-menu-item"
                    onClick={() =>
                      openModal("password")
                    }
                  >
                    <span>🔑</span>

                    <div>
                      <strong>
                        Change Password
                      </strong>

                      <small>
                        Update account password
                      </small>
                    </div>
                  </button>

                  {/* APPEARANCE */}
                  <button
                    className="profile-menu-item"
                    onClick={() =>
                      openModal("appearance")
                    }
                  >
                    <span>🎨</span>

                    <div>
                      <strong>
                        Appearance
                      </strong>

                      <small>
                        Dark, light or system theme
                      </small>
                    </div>
                  </button>

                  {/* NOTIFICATION SETTINGS */}
                  <button
                    className="profile-menu-item"
                    onClick={() =>
                      openModal("notifications")
                    }
                  >
                    <span>🔔</span>

                    <div>
                      <strong>
                        Notification Preferences
                      </strong>

                      <small>
                        Manage alert preferences
                      </small>
                    </div>
                  </button>

                  {/* SECURITY */}
                  <button
                    className="profile-menu-item"
                    onClick={() =>
                      openModal("security")
                    }
                  >
                    <span>🛡️</span>

                    <div>
                      <strong>
                        Security
                      </strong>

                      <small>
                        Account security settings
                      </small>
                    </div>
                  </button>

                  {/* SYSTEM */}
                  <button
                    className="profile-menu-item"
                    onClick={() =>
                      openModal("system")
                    }
                  >
                    <span>⚙️</span>

                    <div>
                      <strong>
                        System Settings
                      </strong>

                      <small>
                        Dashboard preferences
                      </small>
                    </div>
                  </button>

                  <div className="profile-divider"></div>

                  {/* LOGOUT */}
                  <button
                    className="profile-menu-item logout"
                    onClick={() =>
                      openModal("logout")
                    }
                  >
                    <span>↪</span>

                    <div>
                      <strong>
                        Logout
                      </strong>

                      <small>
                        Sign out of admin account
                      </small>
                    </div>
                  </button>
                </div>
              )}
            </div>

            {/* LIVE STATUS */}
            <div className="navbar-status">
              <span className="live-dot"></span>
              <span>Live</span>
            </div>

          </div>
        </header>
      )}

      {/* SETTINGS MODALS */}
      {isDashboardPage && activeModal && (
        <div
          className="settings-overlay"
          onMouseDown={(event) => {
            if (
              event.target === event.currentTarget
            ) {
              closeModal();
            }
          }}
        >
          <div className="settings-modal">

            {/* PROFILE MODAL */}
            {activeModal === "profile" && (
              <>
                <div className="modal-header">
                  <div>
                    <span className="modal-label">
                      ACCOUNT
                    </span>

                    <h2>
                      Administrator Profile
                    </h2>

                    <p>
                      Manage your account information.
                    </p>
                  </div>

                  <button
                    className="modal-close"
                    onClick={closeModal}
                  >
                    ×
                  </button>
                </div>

                <div className="profile-card">
                  <div className="profile-avatar modal-avatar">
                    {username.charAt(0).toUpperCase()}
                  </div>

                  <div>
                    <h3>{username}</h3>

                    <p>
                      System Administrator
                    </p>

                    <span>
                      Administrator Access
                    </span>
                  </div>
                </div>

                <div className="account-info-grid">
                  <div>
                    <label>
                      Username
                    </label>

                    <strong>
                      {username}
                    </strong>
                  </div>

                  <div>
                    <label>
                      Role
                    </label>

                    <strong>
                      Administrator
                    </strong>
                  </div>

                  <div>
                    <label>
                      Account Status
                    </label>

                    <strong className="status-text">
                      Active
                    </strong>
                  </div>

                  <div>
                    <label>
                      Access Level
                    </label>

                    <strong>
                      Full Access
                    </strong>
                  </div>
                </div>
              </>
            )}

            {/* USERNAME MODAL */}
            {activeModal === "username" && (
              <>
                <div className="modal-header">
                  <div>
                    <span className="modal-label">
                      ACCOUNT
                    </span>

                    <h2>
                      Change Username
                    </h2>

                    <p>
                      Update the administrator display name.
                    </p>
                  </div>

                  <button
                    className="modal-close"
                    onClick={closeModal}
                  >
                    ×
                  </button>
                </div>

                <div className="form-group">
                  <label>
                    Current Username
                  </label>

                  <input
                    value={username}
                    disabled
                  />
                </div>

                <div className="form-group">
                  <label>
                    New Username
                  </label>

                  <input
                    value={newUsername}
                    onChange={(event) =>
                      setNewUsername(
                        event.target.value
                      )
                    }
                    placeholder="Enter new username"
                  />
                </div>

                <div className="modal-actions">
                  <button
                    className="secondary-btn"
                    onClick={closeModal}
                  >
                    Cancel
                  </button>

                  <button
                    className="primary-btn"
                    onClick={saveUsername}
                  >
                    Save Username
                  </button>
                </div>
              </>
            )}

            {/* PASSWORD MODAL */}
            {activeModal === "password" && (
              <>
                <div className="modal-header">
                  <div>
                    <span className="modal-label">
                      SECURITY
                    </span>

                    <h2>
                      Change Password
                    </h2>

                    <p>
                      Use a strong password to protect the account.
                    </p>
                  </div>

                  <button
                    className="modal-close"
                    onClick={closeModal}
                  >
                    ×
                  </button>
                </div>

                <div className="form-group">
                  <label>
                    Current Password
                  </label>

                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(event) =>
                      setCurrentPassword(
                        event.target.value
                      )
                    }
                    placeholder="Enter current password"
                  />
                </div>

                <div className="form-group">
                  <label>
                    New Password
                  </label>

                  <input
                    type="password"
                    value={newPassword}
                    onChange={(event) =>
                      setNewPassword(
                        event.target.value
                      )
                    }
                    placeholder="Minimum 8 characters"
                  />
                </div>

                <div className="form-group">
                  <label>
                    Confirm New Password
                  </label>

                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(event) =>
                      setConfirmPassword(
                        event.target.value
                      )
                    }
                    placeholder="Confirm new password"
                  />
                </div>

                <div className="security-note">
                  Password must contain at least 8 characters.
                </div>

                <div className="modal-actions">
                  <button
                    className="secondary-btn"
                    onClick={closeModal}
                  >
                    Cancel
                  </button>

                  <button
                    className="primary-btn"
                    onClick={changePassword}
                  >
                    Update Password
                  </button>
                </div>
              </>
            )}

            {/* APPEARANCE MODAL */}
            {activeModal === "appearance" && (
              <>
                <div className="modal-header">
                  <div>
                    <span className="modal-label">
                      INTERFACE
                    </span>

                    <h2>
                      Appearance
                    </h2>

                    <p>
                      Choose your command center theme.
                    </p>
                  </div>

                  <button
                    className="modal-close"
                    onClick={closeModal}
                  >
                    ×
                  </button>
                </div>

                <div className="theme-options">

                  <button
                    className={`theme-option ${theme === "dark"
                      ? "selected"
                      : ""
                      }`}
                    onClick={() =>
                      handleThemeChange("dark")
                    }
                  >
                    <span className="theme-preview dark-preview"></span>

                    <div>
                      <strong>
                        Dark
                      </strong>

                      <small>
                        Recommended for command centers
                      </small>
                    </div>

                    {theme === "dark" && (
                      <span>✓</span>
                    )}
                  </button>

                  <button
                    className={`theme-option ${theme === "light"
                      ? "selected"
                      : ""
                      }`}
                    onClick={() =>
                      handleThemeChange("light")
                    }
                  >
                    <span className="theme-preview light-preview"></span>

                    <div>
                      <strong>
                        Light
                      </strong>

                      <small>
                        Bright interface appearance
                      </small>
                    </div>

                    {theme === "light" && (
                      <span>✓</span>
                    )}
                  </button>

                  <button
                    className={`theme-option ${theme === "system"
                      ? "selected"
                      : ""
                      }`}
                    onClick={() =>
                      handleThemeChange("system")
                    }
                  >
                    <span className="theme-preview system-preview"></span>

                    <div>
                      <strong>
                        System
                      </strong>

                      <small>
                        Follow your device preference
                      </small>
                    </div>

                    {theme === "system" && (
                      <span>✓</span>
                    )}
                  </button>

                </div>
              </>
            )}

            {/* NOTIFICATION SETTINGS */}
            {activeModal === "notifications" && (
              <>
                <div className="modal-header">
                  <div>
                    <span className="modal-label">
                      ALERTS
                    </span>

                    <h2>
                      Notification Preferences
                    </h2>

                    <p>
                      Choose which alerts you want to receive.
                    </p>
                  </div>

                  <button
                    className="modal-close"
                    onClick={closeModal}
                  >
                    ×
                  </button>
                </div>

                <div className="setting-list">

                  <label className="setting-row">
                    <div>
                      <strong>
                        Disaster Alerts
                      </strong>

                      <small>
                        Receive high-risk disaster alerts.
                      </small>
                    </div>

                    <input
                      type="checkbox"
                      checked={preferences.alerts}
                      onChange={(event) =>
                        savePreferences({
                          ...preferences,
                          alerts:
                            event.target.checked,
                        })
                      }
                    />
                  </label>

                  <label className="setting-row">
                    <div>
                      <strong>
                        Resource Updates
                      </strong>

                      <small>
                        Receive resource availability updates.
                      </small>
                    </div>

                    <input
                      type="checkbox"
                      checked={
                        preferences.resourceUpdates
                      }
                      onChange={(event) =>
                        savePreferences({
                          ...preferences,
                          resourceUpdates:
                            event.target.checked,
                        })
                      }
                    />
                  </label>

                  <label className="setting-row">
                    <div>
                      <strong>
                        System Updates
                      </strong>

                      <small>
                        Receive system status notifications.
                      </small>
                    </div>

                    <input
                      type="checkbox"
                      checked={
                        preferences.systemUpdates
                      }
                      onChange={(event) =>
                        savePreferences({
                          ...preferences,
                          systemUpdates:
                            event.target.checked,
                        })
                      }
                    />
                  </label>

                </div>
              </>
            )}

            {/* SECURITY */}
            {activeModal === "security" && (
              <>
                <div className="modal-header">
                  <div>
                    <span className="modal-label">
                      SECURITY
                    </span>

                    <h2>
                      Security Settings
                    </h2>

                    <p>
                      Protect administrator access.
                    </p>
                  </div>

                  <button
                    className="modal-close"
                    onClick={closeModal}
                  >
                    ×
                  </button>
                </div>

                <div className="setting-list">

                  <label className="setting-row">
                    <div>
                      <strong>
                        Two-Factor Authentication
                      </strong>

                      <small>
                        Add an extra layer of account protection.
                      </small>
                    </div>

                    <input
                      type="checkbox"
                      checked={security.twoFactor}
                      onChange={(event) =>
                        saveSecurity({
                          ...security,
                          twoFactor:
                            event.target.checked,
                        })
                      }
                    />
                  </label>

                  <label className="setting-row">
                    <div>
                      <strong>
                        Login Alerts
                      </strong>

                      <small>
                        Notify when a new login occurs.
                      </small>
                    </div>

                    <input
                      type="checkbox"
                      checked={security.loginAlerts}
                      onChange={(event) =>
                        saveSecurity({
                          ...security,
                          loginAlerts:
                            event.target.checked,
                        })
                      }
                    />
                  </label>

                </div>

                <div className="security-status">
                  <span></span>
                  Security monitoring is active
                </div>
              </>
            )}

            {/* SYSTEM SETTINGS */}
            {activeModal === "system" && (
              <>
                <div className="modal-header">
                  <div>
                    <span className="modal-label">
                      SYSTEM
                    </span>

                    <h2>
                      System Settings
                    </h2>

                    <p>
                      Configure dashboard behavior.
                    </p>
                  </div>

                  <button
                    className="modal-close"
                    onClick={closeModal}
                  >
                    ×
                  </button>
                </div>

                <div className="setting-list">

                  <label className="setting-row">
                    <div>
                      <strong>
                        Automatic Refresh
                      </strong>

                      <small>
                        Automatically refresh live disaster data.
                      </small>
                    </div>

                    <input
                      type="checkbox"
                      checked={
                        systemSettings.autoRefresh
                      }
                      onChange={(event) =>
                        saveSystemSettings({
                          ...systemSettings,
                          autoRefresh:
                            event.target.checked,
                        })
                      }
                    />
                  </label>

                  <label className="setting-row">
                    <div>
                      <strong>
                        Sound Alerts
                      </strong>

                      <small>
                        Play sound for critical disaster alerts.
                      </small>
                    </div>

                    <input
                      type="checkbox"
                      checked={
                        systemSettings.soundAlerts
                      }
                      onChange={(event) =>
                        saveSystemSettings({
                          ...systemSettings,
                          soundAlerts:
                            event.target.checked,
                        })
                      }
                    />
                  </label>

                </div>
              </>
            )}

            {/* LOGOUT */}
            {activeModal === "logout" && (
              <div className="logout-modal">

                <div className="logout-icon">
                  !
                </div>

                <h2>
                  Sign out of Admin?
                </h2>

                <p>
                  You will be signed out of the
                  current administrator session.
                </p>

                <div className="modal-actions">

                  <button
                    className="secondary-btn"
                    onClick={closeModal}
                  >
                    Cancel
                  </button>

                  <button
                    className="danger-btn"
                    onClick={handleLogout}
                  >
                    Sign Out
                  </button>

                </div>

              </div>
            )}

          </div>
        </div>
      )}
    </>
  );
}

export default Navbar;