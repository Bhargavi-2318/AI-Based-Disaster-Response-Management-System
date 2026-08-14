import { useEffect, useMemo, useState } from "react";

import {
  getResources,
  getAllocations,
  getTeams,
  assignTeamToZone,
  unassignTeamFromZone,
} from "../../services/allocationService";

import "./AIResourceRecommendation.css";

function AIResourceRecommendation({ zone }) {
  const [allocation, setAllocation] = useState(null);
  const [resources, setResources] = useState([]);
  const [teams, setTeams] = useState([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [teamActionError, setTeamActionError] = useState("");
  const [assigningTeamId, setAssigningTeamId] = useState(null);

  useEffect(() => {
    if (!zone?.id) {
      setAllocation(null);
      setResources([]);
      setTeams([]);
      setError("");
      setTeamActionError("");
      return;
    }

    loadAIData(zone.id);
  }, [zone]);

  const loadAIData = async (zoneId) => {
    try {
      setLoading(true);
      setError("");

      const [
        allocationData,
        resourceData,
        teamData,
      ] = await Promise.all([
        getAllocations(),
        getResources(),
        getTeams(),
      ]);

      const allocations = Array.isArray(allocationData)
        ? allocationData
        : [];

      const allResources = Array.isArray(resourceData)
        ? resourceData
        : [];

      const allTeams = Array.isArray(teamData)
        ? teamData
        : [];

      const zoneAllocation = allocations.find(
        (item) =>
          Number(
            item.zone_id ??
            item.zoneId ??
            item.disaster_zone_id
          ) === Number(zoneId)
      );

      setAllocation(zoneAllocation || null);
      setResources(allResources);
      setTeams(allTeams);
    } catch (error) {
      console.error(
        "AI resource recommendation error:",
        error
      );

      setAllocation(null);
      setResources([]);
      setTeams([]);

      setError(
        "AI resource recommendation is currently unavailable."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleAssignTeam = async (teamId) => {
    if (!zone?.id || !teamId) {
      return;
    }

    try {
      setAssigningTeamId(teamId);
      setTeamActionError("");

      await assignTeamToZone(
        teamId,
        zone.id
      );

      await loadAIData(zone.id);
    } catch (error) {
      console.error(
        "Team assignment error:",
        error
      );

      setTeamActionError(
        error?.response?.data?.detail ||
        "Failed to assign the response team."
      );
    } finally {
      setAssigningTeamId(null);
    }
  };

  const handleUnassignTeam = async (teamId) => {
    if (!teamId) {
      return;
    }

    try {
      setAssigningTeamId(teamId);
      setTeamActionError("");

      await unassignTeamFromZone(teamId);

      await loadAIData(zone.id);
    } catch (error) {
      console.error(
        "Team unassignment error:",
        error
      );

      setTeamActionError(
        error?.response?.data?.detail ||
        "Failed to remove the response team."
      );
    } finally {
      setAssigningTeamId(null);
    }
  };

  if (!zone) {
    return null;
  }

  const plan =
    allocation?.allocation_plan ||
    allocation?.plan ||
    allocation ||
    {};

  const prediction =
    allocation?.ai_prediction ||
    allocation?.prediction ||
    {};

  const requiredDemand =
    plan.required_demand ||
    allocation?.required_demand ||
    {};

  const zoneResources = useMemo(() => {
    return resources.filter((resource) => {
      const resourceZoneId =
        resource.zone_id ??
        resource.zoneId ??
        resource.disaster_zone_id;

      return (
        resourceZoneId == null ||
        Number(resourceZoneId) === Number(zone.id)
      );
    });
  }, [resources, zone]);

  const resourceSummary = useMemo(() => {
    const categories = {
      food: 0,
      water: 0,
      medical: 0,
      shelter: 0,
    };

    zoneResources.forEach((resource) => {
      const category = String(
        resource.category ||
        resource.resource_type ||
        resource.type ||
        ""
      ).toLowerCase();

      const quantity = Number(
        resource.quantity_dispatched ??
        resource.quantity_allocated ??
        resource.quantity ??
        0
      );

      if (
        Object.prototype.hasOwnProperty.call(
          categories,
          category
        )
      ) {
        categories[category] += quantity;
      }
    });

    return categories;
  }, [zoneResources]);

  const recommendationData = [
    {
      key: "food",
      label: "Food",
      icon: "F",
      required: Number(
        prediction.food_needed ??
        prediction.food_required ??
        requiredDemand.food ??
        0
      ),
      allocated: resourceSummary.food,
    },
    {
      key: "water",
      label: "Water",
      icon: "W",
      required: Number(
        prediction.water_needed ??
        prediction.water_required ??
        requiredDemand.water ??
        0
      ),
      allocated: resourceSummary.water,
    },
    {
      key: "medical",
      label: "Medical",
      icon: "M",
      required: Number(
        prediction.medical_needed ??
        prediction.medical_required ??
        requiredDemand.medical ??
        0
      ),
      allocated: resourceSummary.medical,
    },
    {
      key: "shelter",
      label: "Shelter",
      icon: "S",
      required: Number(
        prediction.shelter_needed ??
        prediction.shelter_required ??
        requiredDemand.shelter ??
        0
      ),
      allocated: resourceSummary.shelter,
    },
  ];

  const priority = String(
    plan.priority ||
    allocation?.priority ||
    zone.severity ||
    "medium"
  ).toLowerCase();

  const getPriorityClass = () => {
    if (priority === "critical") {
      return "priority-critical";
    }

    if (priority === "high") {
      return "priority-high";
    }

    if (priority === "medium") {
      return "priority-medium";
    }

    return "priority-low";
  };

  const zoneTeams = useMemo(() => {
    return teams.filter((team) => {
      const teamZoneId =
        team.zone_id ??
        team.zoneId ??
        team.assigned_zone_id;

      return (
        teamZoneId != null &&
        Number(teamZoneId) === Number(zone.id)
      );
    });
  }, [teams, zone]);

  const availableTeams = useMemo(() => {
    return teams.filter((team) => {
      const status = String(
        team.status || ""
      ).toLowerCase();

      const teamZoneId =
        team.zone_id ??
        team.zoneId ??
        team.assigned_zone_id;

      const isAvailable =
        status === "standby" ||
        status === "available";

      const isUnassigned =
        teamZoneId == null;

      return (
        isAvailable &&
        isUnassigned
      );
    });
  }, [teams]);

  const personnelAssigned = zoneTeams.reduce(
    (total, team) =>
      total + Number(team.members || 0),
    0
  );

  if (loading) {
    return (
      <div className="ai-resource-panel">

        <div className="ai-resource-header">
          <div>
            <span className="ai-resource-label">
              AI RESOURCE INTELLIGENCE
            </span>

            <h3>
              Resource Recommendation
            </h3>

            <p>
              AI demand prediction and allocation
              analysis for this disaster zone
            </p>
          </div>

          <span className="ai-resource-badge">
            AI
          </span>
        </div>

        <div className="ai-resource-loading">
          <div className="ai-loader"></div>

          <span>
            Loading resource intelligence...
          </span>
        </div>

      </div>
    );
  }

  if (error) {
    return (
      <div className="ai-resource-panel">

        <div className="ai-resource-header">
          <div>
            <span className="ai-resource-label">
              AI RESOURCE INTELLIGENCE
            </span>

            <h3>
              Resource Recommendation
            </h3>
          </div>

          <span className="ai-resource-badge">
            AI
          </span>
        </div>

        <div className="ai-resource-error">
          <p>{error}</p>

          <button
            onClick={() =>
              loadAIData(zone.id)
            }
          >
            Retry
          </button>
        </div>

      </div>
    );
  }

  return (
    <div className="ai-resource-panel">

      {/* =========================
          HEADER
      ========================= */}

      <div className="ai-resource-header">

        <div>
          <span className="ai-resource-label">
            AI RESOURCE INTELLIGENCE
          </span>

          <h3>
            Resource Recommendation
          </h3>

          <p>
            AI demand prediction and allocation
            analysis for this disaster zone
          </p>
        </div>

        <span className="ai-resource-badge">
          AI
        </span>

      </div>


      {/* =========================
          PRIORITY
      ========================= */}

      <div className="allocation-priority-card">

        <div>
          <span>
            ALLOCATION PRIORITY
          </span>

          <strong className={getPriorityClass()}>
            {priority.toUpperCase()}
          </strong>
        </div>

        <div className="allocation-feasibility">

          <span>
            STATUS
          </span>

          <strong>
            {plan.feasible === false
              ? "LIMITED"
              : "READY"}
          </strong>

        </div>

      </div>


      {/* =========================
          RESOURCE RECOMMENDATIONS
      ========================= */}

      <div className="resource-grid">

        {recommendationData.map(
          (resource) => {

            const percentage =
              resource.required > 0
                ? Math.min(
                  100,
                  Math.round(
                    (resource.allocated /
                      resource.required) *
                    100
                  )
                )
                : 0;

            return (
              <div
                className="resource-recommendation-card"
                key={resource.key}
              >

                <div className="resource-card-top">

                  <div className="resource-icon">
                    {resource.icon}
                  </div>

                  <div>
                    <strong>
                      {resource.label}
                    </strong>

                    <span>
                      AI Recommended
                    </span>
                  </div>

                </div>

                <div className="resource-values">

                  <div>
                    <span>
                      Required
                    </span>

                    <strong>
                      {Math.round(
                        resource.required
                      ).toLocaleString()}
                    </strong>
                  </div>

                  <div>
                    <span>
                      Available
                    </span>

                    <strong>
                      {Math.round(
                        resource.allocated
                      ).toLocaleString()}
                    </strong>
                  </div>

                </div>

                <div className="resource-progress">

                  <div
                    className="resource-progress-bar"
                    style={{
                      width: `${percentage}%`,
                    }}
                  />

                </div>

                <span className="resource-percentage">
                  {percentage}% covered
                </span>

              </div>
            );
          }
        )}

      </div>


      {/* =========================
          LOGISTICS
      ========================= */}

      <div className="allocation-logistics">

        <div className="logistics-item">
          <span>
            Nearest Depot
          </span>

          <strong>
            {plan.depot_name ||
              plan.depot ||
              "Not available"}
          </strong>
        </div>

        <div className="logistics-item">
          <span>
            Distance
          </span>

          <strong>
            {plan.distance_km != null
              ? `${Number(
                plan.distance_km
              ).toFixed(1)} km`
              : "-"}
          </strong>
        </div>

        <div className="logistics-item">
          <span>
            Estimated Travel
          </span>

          <strong>
            {plan.estimated_hours != null
              ? `${Number(
                plan.estimated_hours
              ).toFixed(1)} hrs`
              : "-"}
          </strong>
        </div>

      </div>


      {/* =========================
          RESPONSE TEAMS
      ========================= */}

      <div className="emergency-team-section">

        <div className="section-heading">

          <div>
            <span>
              RESPONSE TEAMS
            </span>

            <h4>
              Emergency Team Support
            </h4>
          </div>

          <strong>
            {zoneTeams.length}
          </strong>

        </div>


        {/* TEAM ERROR */}

        {teamActionError && (
          <div className="team-action-error">
            {teamActionError}
          </div>
        )}


        {/* =========================
            ASSIGNED TEAMS
        ========================= */}

        {zoneTeams.length > 0 && (
          <div className="team-support-list">

            {zoneTeams.map((team) => (

              <div
                className="team-support-card"
                key={team.id}
              >

                <div className="team-support-main">

                  <div className="team-support-icon">
                    T
                  </div>

                  <div>
                    <strong>
                      {team.team_name ||
                        "Response Team"}
                    </strong>

                    <span>
                      {team.team_code ||
                        `TEAM-${team.id}`}
                    </span>
                  </div>

                </div>


                <div className="team-support-details">

                  <div>
                    <span>
                      Personnel
                    </span>

                    <strong>
                      {team.members || 0}
                    </strong>
                  </div>

                  <div>
                    <span>
                      Status
                    </span>

                    <strong
                      className={`team-status-value ${String(
                        team.status || "offline"
                      ).toLowerCase()}`}
                    >
                      {team.status ||
                        "offline"}
                    </strong>
                  </div>

                </div>


                {team.location_txt && (
                  <div className="team-support-location">
                    Location:{" "}
                    {team.location_txt}
                  </div>
                )}


                <button
                  className="team-unassign-btn"
                  onClick={() =>
                    handleUnassignTeam(
                      team.id
                    )
                  }
                  disabled={
                    assigningTeamId ===
                    team.id
                  }
                >
                  {assigningTeamId ===
                    team.id
                    ? "Removing..."
                    : "Unassign Team"}
                </button>

              </div>

            ))}

          </div>
        )}


        {/* =========================
            AVAILABLE TEAMS
        ========================= */}

        {availableTeams.length > 0 && (
          <div className="team-availability-box">

            <div className="team-availability-header">

              <strong>
                {availableTeams.length}
              </strong>

              <span>
                standby teams available
              </span>

            </div>


            <div className="team-support-list">

              {availableTeams
                .slice(0, 3)
                .map((team) => (

                  <div
                    className="team-support-card available"
                    key={team.id}
                  >

                    <div className="team-support-main">

                      <div className="team-support-icon">
                        T
                      </div>

                      <div>
                        <strong>
                          {team.team_name ||
                            "Response Team"}
                        </strong>

                        <span>
                          {team.team_code ||
                            `TEAM-${team.id}`}
                        </span>
                      </div>

                    </div>


                    <div className="team-support-details">

                      <div>
                        <span>
                          Personnel
                        </span>

                        <strong>
                          {team.members || 0}
                        </strong>
                      </div>

                      <div>
                        <span>
                          Status
                        </span>

                        <strong
                          className={`team-status-value ${String(
                            team.status || "standby"
                          ).toLowerCase()}`}
                        >
                          {team.status ||
                            "standby"}
                        </strong>
                      </div>

                    </div>


                    {team.location_txt && (
                      <div className="team-support-location">
                        Location:{" "}
                        {team.location_txt}
                      </div>
                    )}


                    <button
                      className="team-assign-btn"
                      onClick={() =>
                        handleAssignTeam(
                          team.id
                        )
                      }
                      disabled={
                        assigningTeamId ===
                        team.id
                      }
                    >
                      {assigningTeamId ===
                        team.id
                        ? "Assigning..."
                        : "Assign Team"}
                    </button>

                  </div>

                ))}

            </div>

          </div>
        )}


        {/* =========================
            NO TEAMS
        ========================= */}

        {zoneTeams.length === 0 &&
          availableTeams.length === 0 && (
            <div className="no-team-message">
              No response teams are currently
              available for this zone.
            </div>
          )}


        {/* =========================
            PERSONNEL SUMMARY
        ========================= */}

        {zoneTeams.length > 0 && (
          <div className="team-personnel-summary">

            <span>
              Assigned Personnel
            </span>

            <strong>
              {personnelAssigned}
            </strong>

          </div>
        )}

      </div>


      {/* =========================
          WARNINGS
      ========================= */}

      {Array.isArray(plan.warnings) &&
        plan.warnings.length > 0 && (

          <div className="allocation-warnings">

            <div className="warning-title">
              RESOURCE WARNINGS
            </div>

            {plan.warnings.map(
              (warning, index) => (

                <div
                  className="warning-item"
                  key={index}
                >
                  {warning}
                </div>

              )
            )}

          </div>
        )}


      {/* =========================
          AI ACTION
      ========================= */}

      <div className="ai-recommendation-message">

        <span>
          AI ACTION
        </span>

        <p>
          {priority === "critical" ||
            priority === "high"
            ? "Immediate resource deployment is recommended for this zone."
            : "Maintain monitored resource readiness and deploy according to demand."}
        </p>

      </div>

    </div>
  );
}

export default AIResourceRecommendation;