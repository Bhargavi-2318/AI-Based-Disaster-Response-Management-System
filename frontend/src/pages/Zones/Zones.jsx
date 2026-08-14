import { useEffect, useState } from "react";
import { getZones } from "../../services/zoneService";
import "./Zones.css";

function Zones() {
  const [zones, setZones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    loadZones();
  }, []);

  const loadZones = async () => {
    try {
      setLoading(true);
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

  const formatPopulation = (population) => {
    return Number(population || 0).toLocaleString();
  };

  const totalAffectedPopulation = zones.reduce(
    (total, zone) =>
      total + Number(zone.population_affected || 0),
    0
  );

  if (loading) {
    return (
      <div className="zones-loading">
        Loading disaster zones...
      </div>
    );
  }

  return (
    <div className="zones-page">

      <div className="zones-header">
        <div>
          <h1>Disaster Zones</h1>
          <p>
            Monitor affected areas and disaster severity
          </p>
        </div>

        <div className="zones-summary">

          <div className="summary-item">
            <span className="summary-label">
              Total Zones
            </span>

            <span className="summary-value">
              {zones.length}
            </span>
          </div>

          <div className="summary-divider"></div>

          <div className="summary-item">
            <span className="summary-label">
              Population Affected
            </span>

            <span className="summary-value">
              {formatPopulation(totalAffectedPopulation)}
            </span>
          </div>

        </div>
      </div>

      {error && (
        <div className="zones-error">
          {error}
        </div>
      )}

      <div className="zones-card">

        <div className="zones-card-header">
          <div>
            <h2>Active Disaster Zones</h2>
            <p>
              Current disaster-affected geographical areas
            </p>
          </div>

          <span className="zone-count">
            {zones.length} Zones
          </span>
        </div>

        {zones.length === 0 ? (
          <div className="zones-empty">
            <h3>No disaster zones found</h3>
            <p>
              There are currently no disaster zones available.
            </p>
          </div>
        ) : (
          <div className="zone-table-wrapper">

            <table className="zone-table">

              <thead>
                <tr>
                  <th>#</th>
                  <th>Zone</th>
                  <th>State</th>
                  <th>District</th>
                  <th>Severity</th>
                  <th>Population Affected</th>
                </tr>
              </thead>

              <tbody>
                {zones.map((zone, index) => (
                  <tr key={zone.id}>

                    <td className="zone-index">
                      {index + 1}
                    </td>

                    <td>
                      <div className="zone-name">
                        Zone {index + 1}
                      </div>

                      <div className="zone-id">
                        ID: {zone.id}
                      </div>
                    </td>

                    <td>
                      {zone.state || "-"}
                    </td>

                    <td>
                      {zone.district || "-"}
                    </td>

                    <td>
                      <span
                        className={`severity-badge ${getSeverityClass(
                          zone.severity
                        )}`}
                      >
                        {zone.severity || "Unknown"}
                      </span>
                    </td>

                    <td className="population-cell">
                      {formatPopulation(
                        zone.population_affected
                      )}
                    </td>

                  </tr>
                ))}
              </tbody>

            </table>

          </div>
        )}

      </div>

    </div>
  );
}

export default Zones;