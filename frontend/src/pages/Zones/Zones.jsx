import { useEffect, useState } from "react";
import { getZones } from "../../services/zoneService";
import "./Zones.css";

/* Small inline SVG icons — no extra package/dependency required. */
const Icon = ({ name, size = 20 }) => {
  const paths = {
    zones: (
      <>
        <path d="M4 6.5 10 3l6 3.5v7L10 17l-6-3.5z" />
        <path d="M10 3v7m6-3.5-6 3.5-6-3.5" />
      </>
    ),

    people: (
      <>
        <circle cx="9" cy="8" r="3" />
        <path d="M3.5 17c.6-2.5 2.4-4 5.5-4s4.9 1.5 5.5 4" />
        <path d="M14 6.5a2.5 2.5 0 0 1 0 4.8M16 13c1.2.6 2 1.5 2.5 3" />
      </>
    ),

    location: (
      <>
        <path d="M12 20s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10Z" />
        <circle cx="12" cy="10" r="2" />
      </>
    ),

    alert: (
      <>
        <path d="m12 3 9 16H3L12 3Z" />
        <path d="M12 9v4m0 3h.01" />
      </>
    ),

    refresh: (
      <>
        <path d="M20 11a8 8 0 0 0-14.8-4L3 10" />
        <path d="M3 5v5h5M4 13a8 8 0 0 0 14.8 4L21 14" />
        <path d="M21 19v-5h-5" />
      </>
    ),

    chevron: <path d="m9 6 6 6-6 6" />,
  };

  return (
    <svg
      className="zones-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
};

function Zones() {
  const [zones, setZones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    loadZones();
  }, []);

  const loadZones = async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      const data = await getZones();

      const cleanZones = Array.isArray(data)
        ? data.filter(
          (zone) =>
            Number(zone.population_affected || 0) > 0 &&
            zone.state &&
            zone.state.toLowerCase() !== "india"
        )
        : [];

      setZones(cleanZones);
    } catch (error) {
      console.error("Zones API error:", error);
      setError("Failed to load disaster zones.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const getSeverityClass = (severity) => {
    const value = String(severity || "").toLowerCase();

    if (value === "critical") return "severity-critical";
    if (value === "high") return "severity-high";
    if (value === "medium") return "severity-medium";
    if (value === "low") return "severity-low";

    return "severity-default";
  };

  const getSeverityIcon = (severity) => {
    const value = String(severity || "").toLowerCase();

    if (value === "critical" || value === "high") {
      return "alert";
    }

    return "location";
  };

  const formatPopulation = (population) =>
    Number(population || 0).toLocaleString();

  const totalAffectedPopulation = zones.reduce(
    (total, zone) =>
      total + Number(zone.population_affected || 0),
    0
  );

  const highCount = zones.filter(
    (zone) =>
      String(zone.severity || "").toLowerCase() === "high"
  ).length;

  const mediumCount = zones.filter(
    (zone) =>
      String(zone.severity || "").toLowerCase() === "medium"
  ).length;

  const lowCount = zones.filter(
    (zone) =>
      String(zone.severity || "").toLowerCase() === "low"
  ).length;

  if (loading) {
    return (
      <div className="zones-page">
        <div className="zones-loading-card">
          <span className="zones-loading-spinner" />

          <div>
            <strong>Loading disaster zones</strong>
            <span>
              Preparing the latest zone information…
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="zones-page">
      <div className="zones-content">

        {/* HEADER */}
        <header className="zones-header">
          <div className="zones-title-wrap">
            <h1>Disaster Zones</h1>

            <p>
              Monitor affected areas, severity and population impact
            </p>
          </div>

          <button
            type="button"
            className={`zones-refresh-btn ${refreshing ? "is-refreshing" : ""
              }`}
            onClick={() => loadZones(true)}
            disabled={refreshing}
            aria-label="Refresh disaster zones"
          >
            <Icon name="refresh" size={18} />

            <span>
              {refreshing ? "Refreshing" : "Refresh"}
            </span>
          </button>
        </header>

        {error && (
          <div className="zones-error">
            {error}
          </div>
        )}

        {/* KPI OVERVIEW */}
        <section
          className="zones-overview"
          aria-label="Zone overview"
        >

          {/* TOTAL ZONES */}
          <div className="overview-card overview-card-primary">
            <div className="overview-icon">
              <Icon name="zones" size={22} />
            </div>

            <div className="overview-copy">
              <span>Total Zones</span>

              <strong>
                {zones.length}
              </strong>

              <small>
                Active disaster areas
              </small>
            </div>
          </div>

          {/* HIGH SEVERITY */}
          <div className="overview-card">
            <div className="overview-icon high-icon">
              <Icon name="alert" size={22} />
            </div>

            <div className="overview-copy">
              <span>High Severity</span>

              <strong>
                {highCount}
              </strong>

              <small>
                Requires close monitoring
              </small>
            </div>
          </div>

          {/* LOWER SEVERITY */}
          <div className="overview-card">
            <div className="overview-icon low-icon">
              <Icon name="location" size={22} />
            </div>

            <div className="overview-copy">
              <span>Lower Severity</span>

              <strong>
                {mediumCount + lowCount}
              </strong>

              <small>
                Medium + low zones
              </small>
            </div>
          </div>

        </section>

        {/* MAIN TABLE CARD */}
        <section className="zones-card">

          <div className="zones-card-header">

            <div>
              <h2>
                Active Disaster Zones
              </h2>

              <p>
                Current disaster-affected geographical areas
              </p>
            </div>

            <div className="zone-count">
              <span>
                {zones.length}
              </span>

              <small>
                ACTIVE ZONES
              </small>
            </div>

          </div>

          {zones.length === 0 ? (

            <div className="zones-empty">

              <div className="empty-icon">
                <Icon name="location" size={28} />
              </div>

              <h3>
                No disaster zones found
              </h3>

              <p>
                There are currently no disaster zones available.
              </p>

            </div>

          ) : (

            <div className="zone-table-wrapper">

              <table className="zone-table">

                <thead>
                  <tr>

                    <th className="col-number">
                      #
                    </th>

                    <th>
                      ZONE
                    </th>

                    <th>
                      STATE
                    </th>

                    <th>
                      DISTRICT
                    </th>

                    <th>
                      SEVERITY
                    </th>

                    <th className="col-population">
                      POPULATION AFFECTED
                    </th>

                    <th className="col-action">
                      <span className="sr-only">
                        View
                      </span>
                    </th>

                  </tr>
                </thead>

                <tbody>

                  {zones.map((zone, index) => (

                    <tr
                      key={zone.id}
                      className="zone-row"
                    >

                      <td className="zone-index">
                        <span>
                          {String(index + 1).padStart(2, "0")}
                        </span>
                      </td>

                      <td>

                        <div className="zone-identity">

                          <div className="zone-location-icon">
                            <Icon
                              name="location"
                              size={17}
                            />
                          </div>

                          <div>

                            <div className="zone-name">
                              Zone {index + 1}
                            </div>

                            <div className="zone-id">
                              ZONE ID · {zone.id}
                            </div>

                          </div>

                        </div>

                      </td>

                      <td>
                        <span className="location-text">
                          {zone.state || "-"}
                        </span>
                      </td>

                      <td>
                        <span className="location-text">
                          {zone.district || "-"}
                        </span>
                      </td>

                      <td>

                        <span
                          className={`severity-badge ${getSeverityClass(
                            zone.severity
                          )}`}
                        >

                          <Icon
                            name={getSeverityIcon(
                              zone.severity
                            )}
                            size={13}
                          />

                          {zone.severity || "Unknown"}

                        </span>

                      </td>

                      <td className="population-cell">

                        <strong>
                          {formatPopulation(
                            zone.population_affected
                          )}
                        </strong>

                        <span>
                          people
                        </span>

                      </td>

                      <td className="row-action">

                        <span
                          className="row-arrow"
                          aria-hidden="true"
                        >
                          <Icon
                            name="chevron"
                            size={16}
                          />
                        </span>

                      </td>

                    </tr>

                  ))}

                </tbody>

              </table>

            </div>

          )}

        </section>

      </div>
    </div>
  );
}

export default Zones;