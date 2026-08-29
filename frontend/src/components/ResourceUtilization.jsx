import "./ResourceUtilization.css";
import { useEffect, useMemo, useState } from "react";

const API_BASE = "http://localhost:8000";

function formatNumber(value) {
  return new Intl.NumberFormat("en-IN").format(Number(value || 0));
}

function displayName(category) {
  const names = {
    water: "Water",
    food: "Food",
    medical: "Medical",
    personnel: "Personnel",
    ambulance: "Ambulance",
    shelter: "Shelter",
  };

  return names[category] || category;
}

function ResourceUtilization() {
  const [data, setData] = useState(null);

  useEffect(() => {
    let cancelled = false;

    fetch(`${API_BASE}/api/analytics/resource-utilization`)
      .then((response) => {
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        return response.json();
      })
      .then((result) => {
        if (!cancelled) {
          setData(result);
        }
      })
      .catch((error) => {
        console.error("Resource utilization fetch failed:", error);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const resources = data?.categories || [];

  const totals = useMemo(() => {
    const available = resources.reduce(
      (sum, resource) => sum + Number(resource.available || 0),
      0
    );

    const deployed = resources.reduce(
      (sum, resource) => sum + Number(resource.deployed || 0),
      0
    );

    const total = available + deployed;

    return {
      available,
      deployed,
      utilization: total > 0 ? (deployed / total) * 100 : 0,
    };
  }, [resources]);

  return (
    <section className="resource-utilization">
      <div className="resource-section-header">
        <div>
          <span className="resource-eyebrow">
            RESOURCE OPERATIONS
          </span>

          <h2>Resource Utilization</h2>
        </div>

        <button className="resource-view-btn">
          View Resources ?
        </button>
      </div>

      <div className="resource-summary">
        <div className="resource-summary-card">
          <span>AVAILABLE</span>
          <strong>{formatNumber(totals.available)}</strong>
        </div>

        <div className="resource-summary-card">
          <span>DEPLOYED</span>
          <strong>{formatNumber(totals.deployed)}</strong>
        </div>

        <div className="resource-summary-card">
          <span>UTILIZATION</span>
          <strong>{totals.utilization.toFixed(1)}%</strong>
        </div>
      </div>

      <div className="resource-list">
        {resources.length === 0 ? (
          <div>No resource data available.</div>
        ) : (
          resources.map((resource) => {
            const percentage = Number(
              resource.utilization_pct || 0
            );

            return (
              <div
                className="resource-row"
                key={resource.category}
              >
                <div className="resource-row-top">
                  <strong>
                    {displayName(resource.category)}
                  </strong>

                  <span>
                    {formatNumber(resource.available)} available •{" "}
                    {formatNumber(resource.deployed)} deployed
                  </span>
                </div>

                <div className="ru-progress-row">
                  <div className="ru-progress-track">
                    <div
                      className="ru-progress-fill"
                      style={{
                        width: `${Math.min(percentage, 100)}%`,
                      }}
                    />
                  </div>

                  <span className="ru-progress-percentage">
                    {percentage.toFixed(1)}%
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}

export default ResourceUtilization;
