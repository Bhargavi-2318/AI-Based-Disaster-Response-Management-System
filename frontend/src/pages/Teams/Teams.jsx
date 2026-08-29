import { useEffect, useState } from "react";
import {
  getTeams,
  getZones,
  assignTeamToZone,
  unassignTeamFromZone,
} from "../../services/api";
import {
  Users,
  MapPin,
  Phone,
  RefreshCw,
  UserRound,
  UserPlus,
  UserMinus,
} from "lucide-react";
import "./Teams.css";

const STATUS_STYLES = {
  deployed: {
    color: "#10b981",
    background: "rgba(16,185,129,0.12)",
    border: "rgba(16,185,129,0.3)",
  },

  standby: {
    color: "#3b82f6",
    background: "rgba(59,130,246,0.12)",
    border: "rgba(59,130,246,0.3)",
  },

  transit: {
    color: "#f59e0b",
    background: "rgba(245,158,11,0.12)",
    border: "rgba(245,158,11,0.3)",
  },

  "in-transit": {
    color: "#f59e0b",
    background: "rgba(245,158,11,0.12)",
    border: "rgba(245,158,11,0.3)",
  },

  offline: {
    color: "#64748b",
    background: "rgba(100,116,139,0.12)",
    border: "rgba(100,116,139,0.3)",
  },
};

function Teams() {
  const [teams, setTeams] = useState([]);
  const [zones, setZones] = useState([]);

  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);

  const [filter, setFilter] = useState("all");

  const [selectedZone, setSelectedZone] = useState({});
  const [actionError, setActionError] = useState("");
  const [actionSuccess, setActionSuccess] = useState("");

  const detectDarkTheme = () => {
    const html = document.documentElement;
    const body = document.body;

    return (
      (html.className || "").includes("dark") ||
      (body?.className || "").includes("dark") ||
      html.getAttribute("data-theme") === "dark" ||
      body?.getAttribute("data-theme") === "dark" ||
      html.getAttribute("data-mode") === "dark" ||
      body?.getAttribute("data-mode") === "dark"
    );
  };

  const [isDarkTheme, setIsDarkTheme] = useState(
    detectDarkTheme()
  );

  useEffect(() => {
    const updateTheme = () => {
      setIsDarkTheme(detectDarkTheme());
    };

    updateTheme();

    const observer = new MutationObserver(updateTheme);

    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme", "data-mode"],
    });

    if (document.body) {
      observer.observe(document.body, {
        attributes: true,
        attributeFilter: ["class", "data-theme", "data-mode"],
      });
    }

    return () => observer.disconnect();
  }, []);

  // ==============================
  // LOAD TEAMS
  // ==============================

  const loadTeams = async () => {
    try {
      setLoading(true);

      const data = await getTeams();

      setTeams(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Teams API error:", error);
      setTeams([]);
    } finally {
      setLoading(false);
    }
  };

  // ==============================
  // LOAD ZONES
  // ==============================

  const loadZones = async () => {
    try {
      const data = await getZones();

      setZones(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Zones API error:", error);
      setZones([]);
    }
  };

  useEffect(() => {
    loadTeams();
    loadZones();
  }, []);

  // ==============================
  // REFRESH
  // ==============================

  const refreshAll = async () => {
    setActionError("");
    setActionSuccess("");

    await Promise.all([
      loadTeams(),
      loadZones(),
    ]);
  };

  // ==============================
  // ASSIGN TEAM
  // ==============================

  const handleAssign = async (teamId) => {
    const zoneId = selectedZone[teamId];

    if (!zoneId) {
      setActionError(
        "Please select a disaster zone before assigning the team."
      );
      return;
    }

    try {
      setActionLoading(`assign-${teamId}`);
      setActionError("");
      setActionSuccess("");

      await assignTeamToZone(
        teamId,
        Number(zoneId)
      );

      setActionSuccess(
        "Team successfully assigned to the disaster zone."
      );

      setSelectedZone((previous) => ({
        ...previous,
        [teamId]: "",
      }));

      await loadTeams();
    } catch (error) {
      console.error(
        "Assign team error:",
        error
      );

      setActionError(
        error?.response?.data?.detail ||
        "Failed to assign team to the selected zone."
      );
    } finally {
      setActionLoading(null);
    }
  };

  // ==============================
  // UNASSIGN TEAM
  // ==============================

  const handleUnassign = async (teamId) => {
    try {
      setActionLoading(`unassign-${teamId}`);
      setActionError("");
      setActionSuccess("");

      await unassignTeamFromZone(teamId);

      setActionSuccess(
        "Team successfully removed from the disaster zone."
      );

      await loadTeams();
    } catch (error) {
      console.error(
        "Unassign team error:",
        error
      );

      setActionError(
        error?.response?.data?.detail ||
        "Failed to unassign the team."
      );
    } finally {
      setActionLoading(null);
    }
  };

  // ==============================
  // FILTER COUNTS
  // ==============================

  const counts = {
    all: teams.length,

    deployed: teams.filter(
      (t) => t.status === "deployed"
    ).length,

    standby: teams.filter(
      (t) => t.status === "standby"
    ).length,

    transit: teams.filter(
      (t) =>
        t.status === "transit" ||
        t.status === "in-transit"
    ).length,

    offline: teams.filter(
      (t) => t.status === "offline"
    ).length,
  };

  // ==============================
  // FILTERED TEAMS
  // ==============================

  const filteredTeams =
    filter === "all"
      ? teams
      : filter === "transit"
        ? teams.filter(
          (t) =>
            t.status === "transit" ||
            t.status === "in-transit"
        )
        : teams.filter(
          (t) => t.status === filter
        );

  // ==============================
  // PERSONNEL
  // ==============================

  const totalPersonnel = teams.reduce(
    (total, team) =>
      total + Number(team.members || 0),
    0
  );

  // ==============================
  // ZONE NAME
  // ==============================

  const getZoneName = (zoneId) => {
    const zone = zones.find(
      (item) =>
        Number(item.id) === Number(zoneId)
    );

    if (!zone) {
      return `Zone #${zoneId}`;
    }

    return (
      zone.name ||
      zone.district ||
      zone.state ||
      `Zone #${zoneId}`
    );
  };

  return (
    <div className="teams-page">

      {/* =========================
          HEADER
      ========================= */}

      <div className="teams-header">

        <div>
          <h1>Field Teams</h1>

          <p>
            Manage and monitor disaster response
            teams across affected zones
          </p>
        </div>

        <button
          className="refresh-teams-btn"
          onClick={refreshAll}
          disabled={loading}
          style={{
            background: isDarkTheme
              ? "#2563eb"
              : "#0f172a",
            border: `1px solid ${isDarkTheme
                ? "#2563eb"
                : "#0f172a"
              }`,
            color: "#ffffff",
            boxShadow: isDarkTheme
              ? "0 8px 20px rgba(37, 99, 235, 0.25)"
              : "0 8px 20px rgba(15, 23, 42, 0.14)",
          }}
        >
          <RefreshCw
            size={17}
            className={
              loading ? "spin" : ""
            }
          />

          Refresh
        </button>

      </div>

      {/* =========================
          ACTION MESSAGE
      ========================= */}

      {actionError && (
        <div className="team-action-error">
          {actionError}
        </div>
      )}

      {actionSuccess && (
        <div className="team-action-success">
          {actionSuccess}
        </div>
      )}

      {/* =========================
          SUMMARY
      ========================= */}

      <div className="team-summary">

        <div className="summary-card">

          <div className="summary-icon">
            <Users size={22} />
          </div>

          <div>
            <span>Total Teams</span>

            <strong>
              {teams.length}
            </strong>
          </div>

        </div>

        <div className="summary-card">

          <div className="summary-icon">
            <UserRound size={22} />
          </div>

          <div>
            <span>Total Personnel</span>

            <strong>
              {totalPersonnel.toLocaleString()}
            </strong>
          </div>

        </div>

        <div className="summary-card deployed-summary">

          <span>Deployed</span>

          <strong>
            {counts.deployed}
          </strong>

        </div>

        <div className="summary-card standby-summary">

          <span>Standby</span>

          <strong>
            {counts.standby}
          </strong>

        </div>

      </div>

      {/* =========================
          FILTERS
      ========================= */}

      <div className="team-filter-bar">

        {[
          ["all", "All Teams"],
          ["deployed", "Deployed"],
          ["standby", "Standby"],
          ["transit", "In Transit"],
          ["offline", "Offline"],
        ].map(([value, label]) => (

          <button
            key={value}
            className={
              filter === value
                ? "team-filter active"
                : "team-filter"
            }
            onClick={() =>
              setFilter(value)
            }
            style={
              filter === value
                ? {
                  background: "#0f172a",
                  color: "#ffffff",
                  borderColor: "#0f172a",
                }
                : undefined
            }
          >
            {label}

            <span
              style={
                filter === value
                  ? {
                    color: "#ffffff",
                  }
                  : undefined
              }
            >
              {counts[value]}
            </span>

          </button>

        ))}

      </div>

      {/* =========================
          TEAM CARDS
      ========================= */}

      {loading ? (

        <div className="teams-loading">

          <RefreshCw
            size={30}
            className="spin"
          />

          <p>
            Loading field teams...
          </p>

        </div>

      ) : (

        <div className="teams-grid">

          {filteredTeams.map((team) => {

            const style =
              STATUS_STYLES[
              team.status
              ] ||
              STATUS_STYLES.offline;

            const isAssigned =
              team.zone_id !== null &&
              team.zone_id !== undefined;

            const isAssigning =
              actionLoading ===
              `assign-${team.id}`;

            const isUnassigning =
              actionLoading ===
              `unassign-${team.id}`;

            return (

              <div
                key={team.id}
                className="team-card"
                style={{
                  borderTopColor:
                    style.color,
                }}
              >

                {/* ======================
                    CARD HEADER
                ====================== */}

                <div className="team-card-header">

                  <div className="team-avatar">
                    <Users size={25} />
                  </div>

                  <div className="team-title">

                    <h2>
                      {team.team_name}
                    </h2>

                    <span>
                      {team.team_code ||
                        `TEAM-${team.id}`}
                    </span>

                  </div>

                  <div
                    className="team-status"
                    style={{
                      color: style.color,
                      background:
                        style.background,
                      borderColor:
                        style.border,
                    }}
                  >

                    <i
                      style={{
                        background:
                          style.color,
                      }}
                    />

                    {team.status ||
                      "offline"}

                  </div>

                </div>

                <div className="team-divider" />

                {/* ======================
                    TEAM INFORMATION
                ====================== */}

                <div className="team-info">

                  <div className="team-info-row">

                    <Users size={17} />

                    <span>
                      Personnel
                    </span>

                    <strong>
                      {team.members || 0}
                    </strong>

                  </div>

                  {team.location_txt && (

                    <div className="team-info-row">

                      <MapPin size={17} />

                      <span>
                        Location
                      </span>

                      <strong>
                        {team.location_txt}
                      </strong>

                    </div>

                  )}

                  {team.lead_name && (

                    <div className="team-info-row">

                      <UserRound size={17} />

                      <span>
                        Team Lead
                      </span>

                      <strong>
                        {team.lead_name}
                      </strong>

                    </div>

                  )}

                  {team.lead_phone && (

                    <div className="team-info-row">

                      <Phone size={17} />

                      <span>
                        Contact
                      </span>

                      <strong>
                        {team.lead_phone}
                      </strong>

                    </div>

                  )}

                </div>

                {/* ======================
                    ASSIGNED ZONE
                ====================== */}

                {isAssigned && (

                  <div className="assigned-zone">

                    <span>
                      Assigned Zone
                    </span>

                    <strong>
                      {getZoneName(
                        team.zone_id
                      )}
                    </strong>

                  </div>

                )}

                {/* ======================
                    TEAM ACTIONS
                ====================== */}

                {!isAssigned && (
                  <div className="team-assignment-box">

                    <div className="assignment-label">
                      <span>
                        Assign to Disaster Zone
                      </span>
                    </div>

                    <select
                      className="team-zone-select"
                      value={
                        selectedZone[
                        team.id
                        ] || ""
                      }
                      onChange={(event) =>
                        setSelectedZone(
                          (previous) => ({
                            ...previous,
                            [team.id]:
                              event.target.value,
                          })
                        )
                      }
                      disabled={
                        actionLoading !== null
                      }
                    >

                      <option value="">
                        Select zone
                      </option>

                      {zones.map((zone) => (

                        <option
                          key={zone.id}
                          value={zone.id}
                        >
                          {zone.name ||
                            zone.district ||
                            zone.state ||
                            `Zone #${zone.id}`}
                        </option>

                      ))}

                    </select>

                    <button
                      className="team-assign-btn"
                      onClick={() =>
                        handleAssign(
                          team.id
                        )
                      }
                      disabled={
                        !selectedZone[
                        team.id
                        ] ||
                        actionLoading !== null
                      }
                    >

                      {isAssigning ? (
                        <>
                          <RefreshCw
                            size={13}
                            className="spin"
                          />

                          Assigning...
                        </>
                      ) : (
                        <>
                          <UserPlus
                            size={13}
                          />

                          Assign to Zone
                        </>
                      )}

                    </button>

                  </div>
                )}

                {isAssigned && (

                  <button
                    className="team-unassign-btn"
                    onClick={() =>
                      handleUnassign(
                        team.id
                      )
                    }
                    disabled={
                      actionLoading !== null
                    }
                  >

                    {isUnassigning ? (
                      <>
                        <RefreshCw
                          size={13}
                          className="spin"
                        />

                        Removing...
                      </>
                    ) : (
                      <>
                        <UserMinus
                          size={13}
                        />

                        Unassign from Zone
                      </>
                    )}

                  </button>

                )}

                {/* ======================
                    TEAM FOOTER
                ====================== */}

                <div className="team-card-footer">

                  <span>
                    Team ID
                  </span>

                  <strong>
                    #{team.id}
                  </strong>

                </div>

              </div>

            );
          })}

          {/* =========================
              EMPTY
          ========================= */}

          {filteredTeams.length === 0 && (

            <div className="teams-empty">

              <Users size={42} />

              <h3>
                No Teams Found
              </h3>

              <p>
                No teams are available for
                the selected status.
              </p>

            </div>

          )}

        </div>

      )}

    </div>
  );
}

export default Teams;