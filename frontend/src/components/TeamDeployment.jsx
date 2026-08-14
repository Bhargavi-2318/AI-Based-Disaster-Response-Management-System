import "./TeamDeployment.css";

function TeamDeployment() {
  const teamStatus = [
    {
      count: 5,
      label: "Deployed",
      type: "deployed",
    },
    {
      count: 2,
      label: "In Transit",
      type: "transit",
    },
    {
      count: 3,
      label: "Standby",
      type: "standby",
    },
    {
      count: 0,
      label: "Offline",
      type: "offline",
    },
  ];

  return (
    <section className="team-deployment">
      <div className="team-deployment-header">
        <div>
          <span className="team-deployment-eyebrow">
            EMERGENCY OPERATIONS
          </span>

          <h2>Team Deployment</h2>
        </div>

        <button className="team-view-btn">
          View Teams →
        </button>
      </div>

      <div className="team-main-summary">
        <div>
          <span>RESPONSE TEAMS</span>
          <strong>10</strong>
        </div>

        <span className="team-members">
          195 members
        </span>
      </div>

      <div className="team-status-grid">
        {teamStatus.map((status) => (
          <div
            className="team-status-card"
            key={status.label}
          >
            <div
              className={`team-status-dot ${status.type}`}
            />

            <div className="team-status-content">
              <strong>{status.count}</strong>
              <span>{status.label}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="team-assignment">
        <div>
          <span>ASSIGNMENT STATUS</span>
          <strong>9 Assigned</strong>
        </div>

        <strong className="team-unassigned">
          1 Unassigned
        </strong>
      </div>
    </section>
  );
}

export default TeamDeployment;