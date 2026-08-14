import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import "./Login.css";

function Login() {
  const navigate = useNavigate();

  const [intro, setIntro] = useState(true);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setIntro(false);
    }, 3000);

    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const localAuth =
      localStorage.getItem("disasterAI_loggedIn") === "true";

    const sessionAuth =
      sessionStorage.getItem("disasterAI_loggedIn") === "true";

    if (localAuth || sessionAuth) {
      navigate("/", { replace: true });
    }
  }, [navigate]);

  const handleLogin = (event) => {
    event.preventDefault();

    const cleanUsername = username.trim();

    if (!cleanUsername || !password.trim()) {
      setError("Please enter username and password.");
      return;
    }

    setError("");

    if (remember) {
      localStorage.setItem("disasterAI_loggedIn", "true");
      localStorage.setItem("disasterAI_user", cleanUsername);

      sessionStorage.removeItem("disasterAI_loggedIn");
      sessionStorage.removeItem("disasterAI_user");
    } else {
      sessionStorage.setItem("disasterAI_loggedIn", "true");
      sessionStorage.setItem("disasterAI_user", cleanUsername);

      localStorage.removeItem("disasterAI_loggedIn");
      localStorage.removeItem("disasterAI_user");
    }

    navigate("/", { replace: true });
  };

  if (intro) {
    return (
      <main className="intro-screen">
        <div className="intro-background" />
        <div className="intro-overlay" />

        <div className="intro-glow intro-glow-one" />
        <div className="intro-glow intro-glow-two" />

        <div className="intro-content">
          <div className="intro-ai">AI</div>

          <div className="intro-line" />

          <div className="intro-small">
            INTELLIGENT EMERGENCY RESPONSE PLATFORM
          </div>

          <h1>
            <span className="intro-white">AI-BASED</span>
            <span className="intro-gold">DISASTER RESPONSE</span>
            <span className="intro-white">MANAGEMENT SYSTEM</span>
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
    <main className="login-page">
      <div className="login-background" />
      <div className="login-overlay" />

      <header className="login-header">
        <div className="brand">
          <div className="brand-icon">AI</div>

          <div className="brand-text">
            <div className="brand-name">DisasterAI</div>
            <div className="brand-subtitle">Command Center</div>
          </div>
        </div>

        <div className="secure-status">
          <span className="shield-icon">◇</span>
          <span>SECURE CONNECTION</span>
          <span className="secure-dot" />
        </div>
      </header>

      <section className="login-content">
        <section className="login-intro">
          <div className="intelligence-badge">
            <span className="signal-icon">●</span>
            LIVE DISASTER INTELLIGENCE
          </div>

          <h1>
            <span className="heading-white">Respond faster.</span>
            <span className="heading-gold">Protect smarter.</span>
          </h1>

          <p className="intro-description">
            AI-powered disaster monitoring, risk intelligence,
            resource allocation and emergency response
            coordination across India.
          </p>

          <div className="feature-row">
            <div className="feature-item">
              <span className="feature-icon">◷</span>
              <span>24/7 MONITORING</span>
            </div>

            <div className="feature-divider" />

            <div className="feature-item">
              <span className="feature-icon">▦</span>
              <span>AI RISK INTELLIGENCE</span>
            </div>

            <div className="feature-divider" />

            <div className="feature-item">
              <span className="feature-icon">◆</span>
              <span>INDIA COVERAGE</span>
            </div>
          </div>
        </section>

        <section className="login-card">
          <div className="login-card-top">
            <div className="login-ai-icon">AI</div>

            <div className="login-card-heading">
              <div className="authorized-label">
                AUTHORIZED ACCESS
              </div>

              <h2>Welcome back</h2>

              <p>Sign in to enter the command center.</p>
            </div>
          </div>

          <form onSubmit={handleLogin}>
            <div className="form-group">
              <label htmlFor="username">USERNAME</label>

              <div className="input-wrapper">
                <span className="input-icon">♙</span>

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
              <label htmlFor="password">PASSWORD</label>

              <div className="input-wrapper">
                <span className="input-icon">◆</span>

                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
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
                    setShowPassword((value) => !value)
                  }
                >
                  {showPassword ? "HIDE" : "SHOW"}
                </button>
              </div>
            </div>

            <div className="login-options">
              <label className="remember-option">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(event) =>
                    setRemember(event.target.checked)
                  }
                />

                <span className="custom-checkbox">
                  {remember ? "✓" : ""}
                </span>

                <span>Remember this device</span>
              </label>

              <span className="command-access">
                COMMAND ACCESS
              </span>
            </div>

            {error && (
              <div className="login-error" role="alert">
                <span>!</span>
                {error}
              </div>
            )}

            <button
              type="submit"
              className="login-button"
            >
              <span>ENTER COMMAND CENTER</span>
              <span className="button-arrow">→</span>
            </button>
          </form>

          <div className="login-card-footer">
            <div className="protected-text">
              <span>◆</span>
              Protected disaster response environment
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

        <span>© 2026 DISASTERAI</span>
      </footer>
    </main>
  );
}

export default Login;