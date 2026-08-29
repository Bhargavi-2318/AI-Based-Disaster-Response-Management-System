import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import "./Login.css";

function Login() {
  const navigate = useNavigate();

  const [intro, setIntro] = useState(() => {
    return sessionStorage.getItem("disasterAI_introShown") !== "true";
  });

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState("");

  const [modal, setModal] = useState(null);
  const [modalMessage, setModalMessage] = useState("");

  const [email, setEmail] = useState("");
  const [newUsername, setNewUsername] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const [requestName, setRequestName] = useState("");
  const [requestEmail, setRequestEmail] = useState("");
  const [requestReason, setRequestReason] = useState("");

  useEffect(() => {
    if (!intro) {
      return;
    }

    const timer = window.setTimeout(() => {
      sessionStorage.setItem(
        "disasterAI_introShown",
        "true"
      );

      setIntro(false);
    }, 3000);

    return () => window.clearTimeout(timer);
  }, [intro]);

  useEffect(() => {
    document.documentElement.classList.remove(
      "light",
      "light-theme",
      "theme-light"
    );

    document.body.classList.remove(
      "light",
      "light-theme",
      "theme-light"
    );

    document.documentElement.classList.add(
      "dark",
      "dark-theme"
    );

    document.body.classList.add(
      "dark",
      "dark-theme"
    );

    document.documentElement.setAttribute(
      "data-theme",
      "dark"
    );

    document.body.setAttribute(
      "data-theme",
      "dark"
    );
  }, []);

  const handleLogin = (event) => {
    event.preventDefault();

    const cleanUsername = username.trim();
    const cleanPassword = password.trim();

    if (!cleanUsername || !cleanPassword) {
      setError("Please enter username and password.");
      return;
    }

    setError("");

    /*
     * =====================================================
     * AUTHENTICATION FIX
     * =====================================================
     *
     * IMPORTANT:
     *
     * Do NOT clear authentication after login.
     *
     * The user must remain authenticated while navigating:
     *
     * Login
     *   -> Dashboard
     *   -> AI Analytics
     *   -> Live Map
     *   -> Zones
     *   -> Resources
     *   -> Depots
     *   -> Teams
     *   -> Live Feed
     *   -> Allocation
     *   -> Route & Dispatch
     *   -> Dashboard
     *
     * Session authentication is always created.
     *
     * If "Remember this device" is enabled,
     * localStorage authentication is also created.
     * =====================================================
     */

    /* Remove only stale authentication first */
    localStorage.removeItem("disasterAI_loggedIn");
    localStorage.removeItem("disasterAI_user");

    sessionStorage.removeItem("disasterAI_loggedIn");
    sessionStorage.removeItem("disasterAI_user");
    sessionStorage.removeItem("disasterAI_loginSession");


    /* =====================================================
       SESSION AUTHENTICATION
       ===================================================== */

    sessionStorage.setItem(
      "disasterAI_loggedIn",
      "true"
    );

    sessionStorage.setItem(
      "disasterAI_user",
      cleanUsername
    );

    sessionStorage.setItem(
      "disasterAI_loginSession",
      "true"
    );


    /* =====================================================
       REMEMBER THIS DEVICE
       ===================================================== */

    if (remember) {
      localStorage.setItem(
        "disasterAI_loggedIn",
        "true"
      );

      localStorage.setItem(
        "disasterAI_user",
        cleanUsername
      );

      sessionStorage.setItem(
        "disasterAI_remember",
        "true"
      );
    } else {
      localStorage.removeItem(
        "disasterAI_loggedIn"
      );

      localStorage.removeItem(
        "disasterAI_user"
      );

      sessionStorage.removeItem(
        "disasterAI_remember"
      );
    }


    /* =====================================================
       GO TO DASHBOARD
       ===================================================== */

    navigate("/dashboard", {
      replace: true,
    });
  };

  const openModal = (type) => {
    setError("");
    setModalMessage("");
    setModal(type);
  };

  const closeModal = () => {
    setModal(null);
    setModalMessage("");
  };

  const handleForgotPassword = (event) => {
    event.preventDefault();

    const cleanEmail = email.trim();

    if (!cleanEmail) {
      setModalMessage(
        "Please enter your registered email address."
      );
      return;
    }

    setModalMessage(
      "Password recovery request submitted. Please contact the system administrator to complete the password reset."
    );
  };

  const handleCreateAccount = (event) => {
    event.preventDefault();

    const cleanUsername = newUsername.trim();
    const cleanEmail = newEmail.trim();
    const cleanPassword = newPassword.trim();

    if (
      !cleanUsername ||
      !cleanEmail ||
      !cleanPassword
    ) {
      setModalMessage(
        "Please enter username, email and password."
      );
      return;
    }

    if (cleanPassword.length < 6) {
      setModalMessage(
        "Password must contain at least 6 characters."
      );
      return;
    }

    localStorage.setItem(
      "disasterAI_registeredUser",
      cleanUsername
    );

    localStorage.setItem(
      "disasterAI_registeredEmail",
      cleanEmail
    );

    localStorage.setItem(
      "disasterAI_registeredPassword",
      cleanPassword
    );

    setModalMessage(
      "Account created successfully. You can now sign in."
    );

    setNewUsername("");
    setNewEmail("");
    setNewPassword("");
  };

  const handleRequestAccess = (event) => {
    event.preventDefault();

    const cleanName = requestName.trim();
    const cleanEmail = requestEmail.trim();
    const cleanReason = requestReason.trim();

    if (
      !cleanName ||
      !cleanEmail ||
      !cleanReason
    ) {
      setModalMessage(
        "Please complete all fields."
      );
      return;
    }

    const request = {
      name: cleanName,
      email: cleanEmail,
      reason: cleanReason,
      requestedAt: new Date().toISOString(),
    };

    localStorage.setItem(
      "disasterAI_accessRequest",
      JSON.stringify(request)
    );

    setModalMessage(
      "Access request submitted successfully."
    );

    setRequestName("");
    setRequestEmail("");
    setRequestReason("");
  };

  if (intro) {
    return (
      <main className="intro-screen login-fixed-dark">
        <div className="intro-background" />
        <div className="intro-overlay" />

        <div className="intro-glow intro-glow-one" />
        <div className="intro-glow intro-glow-two" />

        <div className="intro-content">
          <div className="intro-ai">
            AI
          </div>

          <div className="intro-line" />

          <div className="intro-small">
            INTELLIGENT EMERGENCY RESPONSE PLATFORM
          </div>

          <h1>
            <span className="intro-white">
              INTELLIGENT
            </span>

            <span className="intro-gold">
              DISASTER RESPONSE
            </span>

            <span className="intro-white">
              COMMAND CENTER
            </span>
          </h1>

          <div className="intro-loading">
            <div className="loading-track">
              <div className="loading-progress" />
            </div>

            <div className="loading-text">
              INITIALIZING DISASTER INTELLIGENCE
              <span>...</span>
            </div>
          </div>
        </div>

        <div className="intro-footer">
          <span>AI-DRMS</span>
          <span>SECURE RESPONSE PLATFORM</span>
          <span>INDIA COVERAGE</span>
        </div>
      </main>
    );
  }

  return (
    <main className="login-page login-fixed-dark">
      <div className="login-background" />
      <div className="login-overlay" />

      <header className="login-header">
        <div className="brand">
          <div className="brand-icon">
            AI
          </div>

          <div className="brand-text">
            <div className="brand-name">
              DisasterAI
            </div>

            <div className="brand-subtitle">
              Command Center
            </div>
          </div>
        </div>

        <div className="secure-status">
          <span className="shield-icon">
            ◇
          </span>

          <span>
            SECURE CONNECTION
          </span>

          <span className="secure-dot" />
        </div>
      </header>

      <section className="login-content">
        <section className="login-intro">
          <div className="intelligence-badge">
            <span className="signal-icon">
              ●
            </span>

            LIVE DISASTER INTELLIGENCE
          </div>

          <h1>
            <span className="heading-white">
              Respond faster.
            </span>

            <span className="heading-gold">
              Protect smarter.
            </span>
          </h1>

          <p className="intro-description">
            AI-powered disaster monitoring, risk intelligence,
            resource allocation and emergency response
            coordination across India.
          </p>

          <div className="feature-row">
            <div className="feature-item">
              <span className="feature-icon">
                ◷
              </span>

              <span>
                24/7 MONITORING
              </span>
            </div>

            <div className="feature-divider" />

            <div className="feature-item">
              <span className="feature-icon">
                ▦
              </span>

              <span>
                AI RISK INTELLIGENCE
              </span>
            </div>

            <div className="feature-divider" />

            <div className="feature-item">
              <span className="feature-icon">
                ◆
              </span>

              <span>
                INDIA COVERAGE
              </span>
            </div>
          </div>
        </section>

        <section className="login-card">
          <div className="login-card-top">
            <div className="login-ai-icon">
              AI
            </div>

            <div className="login-card-heading">
              <div className="authorized-label">
                AUTHORIZED ACCESS
              </div>

              <h2>
                Welcome back
              </h2>

              <p>
                Sign in to enter the command center.
              </p>
            </div>
          </div>

          <form onSubmit={handleLogin}>
            <div className="form-group">
              <label htmlFor="username">
                USERNAME
              </label>

              <div className="input-wrapper">
                <span className="input-icon">
                  ♙
                </span>

                <input
                  id="username"
                  type="text"
                  value={username}
                  onChange={(event) => {
                    setUsername(event.target.value);
                    setError("");
                  }}
                  placeholder="Enter username"
                  autoComplete="username"
                />
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="password">
                PASSWORD
              </label>

              <div className="input-wrapper">
                <span className="input-icon">
                  ◆
                </span>

                <input
                  id="password"
                  type={
                    showPassword
                      ? "text"
                      : "password"
                  }
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    setError("");
                  }}
                  placeholder="Enter password"
                  autoComplete="current-password"
                />

                <button
                  type="button"
                  className="show-password"
                  onClick={() =>
                    setShowPassword(
                      (value) => !value
                    )
                  }
                >
                  {showPassword
                    ? "HIDE"
                    : "SHOW"}
                </button>
              </div>
            </div>

            <div className="login-options">
              <label className="remember-option">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(event) =>
                    setRemember(
                      event.target.checked
                    )
                  }
                />

                <span className="custom-checkbox">
                  {remember ? "✓" : ""}
                </span>

                <span>
                  Remember this device
                </span>
              </label>

              <span className="command-access">
                COMMAND ACCESS
              </span>
            </div>

            {error && (
              <div
                className="login-error"
                role="alert"
              >
                <span>!</span>
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              className="login-button"
            >
              <span>
                ENTER COMMAND CENTER
              </span>

              <span className="button-arrow">
                →
              </span>
            </button>
          </form>

          <div className="login-extra-options">
            <button
              type="button"
              className="login-link"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                openModal("forgot");
              }}
            >
              Forgot Password?
            </button>

            <span className="login-option-divider">
              |
            </span>

            <button
              type="button"
              className="login-link"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                openModal("create");
              }}
            >
              Create Account
            </button>

            <span className="login-option-divider">
              |
            </span>

            <button
              type="button"
              className="login-link"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                openModal("access");
              }}
            >
              Request Access
            </button>
          </div>

          <div className="login-card-footer">
            <div className="protected-text">
              <span>◆</span>

              <span>
                Protected disaster response environment
              </span>
            </div>

            <div className="encrypted">
              ENCRYPTED
            </div>
          </div>
        </section>
      </section>

      <footer className="login-footer">
        <span>
          AI-BASED DISASTER RESPONSE MANAGEMENT SYSTEM
        </span>

        <span>
          © 2026 DISASTERAI
        </span>
      </footer>

      {modal && (
        <div
          className="login-modal-overlay"
          onMouseDown={(event) => {
            if (
              event.target ===
              event.currentTarget
            ) {
              closeModal();
            }
          }}
        >
          <div
            className="login-modal"
            onMouseDown={(event) =>
              event.stopPropagation()
            }
          >
            <button
              type="button"
              className="modal-close"
              onClick={closeModal}
              aria-label="Close"
            >
              ×
            </button>

            {modal === "forgot" && (
              <>
                <div className="modal-icon">
                  ?
                </div>

                <div className="modal-label">
                  ACCOUNT RECOVERY
                </div>

                <h2>
                  Forgot Password?
                </h2>

                <p>
                  Enter your registered email address
                  to request password recovery.
                </p>

                <form
                  onSubmit={handleForgotPassword}
                  className="modal-form"
                >
                  <label>
                    EMAIL ADDRESS
                  </label>

                  <input
                    type="email"
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value);
                      setModalMessage("");
                    }}
                    placeholder="Enter your email"
                    autoComplete="email"
                  />

                  {modalMessage && (
                    <div className="modal-message">
                      {modalMessage}
                    </div>
                  )}

                  <button
                    type="submit"
                    className="modal-submit"
                  >
                    REQUEST PASSWORD RESET
                  </button>
                </form>
              </>
            )}

            {modal === "create" && (
              <>
                <div className="modal-icon">
                  +
                </div>

                <div className="modal-label">
                  NEW USER
                </div>

                <h2>
                  Create Account
                </h2>

                <p>
                  Create a new command center account.
                </p>

                <form
                  onSubmit={handleCreateAccount}
                  className="modal-form"
                >
                  <label>
                    USERNAME
                  </label>

                  <input
                    type="text"
                    value={newUsername}
                    onChange={(event) => {
                      setNewUsername(
                        event.target.value
                      );
                      setModalMessage("");
                    }}
                    placeholder="Choose username"
                    autoComplete="new-username"
                  />

                  <label>
                    EMAIL ADDRESS
                  </label>

                  <input
                    type="email"
                    value={newEmail}
                    onChange={(event) => {
                      setNewEmail(
                        event.target.value
                      );
                      setModalMessage("");
                    }}
                    placeholder="Enter your email"
                    autoComplete="email"
                  />

                  <label>
                    PASSWORD
                  </label>

                  <input
                    type="password"
                    value={newPassword}
                    onChange={(event) => {
                      setNewPassword(
                        event.target.value
                      );
                      setModalMessage("");
                    }}
                    placeholder="Create password"
                    autoComplete="new-password"
                  />

                  {modalMessage && (
                    <div className="modal-message">
                      {modalMessage}
                    </div>
                  )}

                  <button
                    type="submit"
                    className="modal-submit"
                  >
                    CREATE ACCOUNT
                  </button>
                </form>
              </>
            )}

            {modal === "access" && (
              <>
                <div className="modal-icon">
                  →
                </div>

                <div className="modal-label">
                  COMMAND ACCESS
                </div>

                <h2>
                  Request Access
                </h2>

                <p>
                  Submit your details to request
                  command center access.
                </p>

                <form
                  onSubmit={handleRequestAccess}
                  className="modal-form"
                >
                  <label>
                    FULL NAME
                  </label>

                  <input
                    type="text"
                    value={requestName}
                    onChange={(event) => {
                      setRequestName(
                        event.target.value
                      );
                      setModalMessage("");
                    }}
                    placeholder="Enter your name"
                  />

                  <label>
                    EMAIL ADDRESS
                  </label>

                  <input
                    type="email"
                    value={requestEmail}
                    onChange={(event) => {
                      setRequestEmail(
                        event.target.value
                      );
                      setModalMessage("");
                    }}
                    placeholder="Enter your email"
                    autoComplete="email"
                  />

                  <label>
                    REASON FOR ACCESS
                  </label>

                  <textarea
                    value={requestReason}
                    onChange={(event) => {
                      setRequestReason(
                        event.target.value
                      );
                      setModalMessage("");
                    }}
                    placeholder="Enter reason for access"
                    rows="4"
                  />

                  {modalMessage && (
                    <div className="modal-message">
                      {modalMessage}
                    </div>
                  )}

                  <button
                    type="submit"
                    className="modal-submit"
                  >
                    SUBMIT ACCESS REQUEST
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </main>
  );
}

export default Login;