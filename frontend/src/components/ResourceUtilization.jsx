import "./ResourceUtilization.css";

function ResourceUtilization() {
  const resources = [
    {
      name: "Food Packets",
      available: "9,110",
      deployed: "890",
      percentage: 9,
    },
    {
      name: "Water Bottles",
      available: "18,200",
      deployed: "1,800",
      percentage: 9,
    },
    {
      name: "Medical Kits",
      available: "4,690",
      deployed: "310",
      percentage: 6,
    },
    {
      name: "Rescue Ambulances",
      available: "90",
      deployed: "10",
      percentage: 10,
    },
    {
      name: "ORS Packets",
      available: "4,910",
      deployed: "90",
      percentage: 2,
    },
    {
      name: "Emergency Blankets",
      available: "5,000",
      deployed: "0",
      percentage: 0,
    },
  ];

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
          View Resources →
        </button>
      </div>

      <div className="resource-summary">
        <div className="resource-summary-card">
          <span>AVAILABLE</span>
          <strong>42,000</strong>
        </div>

        <div className="resource-summary-card">
          <span>DEPLOYED</span>
          <strong>3,100</strong>
        </div>

        <div className="resource-summary-card">
          <span>UTILIZATION</span>
          <strong>7%</strong>
        </div>
      </div>

      <div className="resource-list">
        {resources.map((resource) => (
          <div className="resource-row" key={resource.name}>
            <div className="resource-row-top">
              <strong>{resource.name}</strong>

              <span>
                {resource.available} available •{" "}
                {resource.deployed} deployed
              </span>
            </div>

            <div className="ru-progress-row">
              <div className="ru-progress-track">
                <div
                  className="ru-progress-fill"
                  style={{
                    width: `${resource.percentage}%`,
                  }}
                />
              </div>

              <span className="ru-progress-percentage">
                {resource.percentage}%
              </span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export default ResourceUtilization;