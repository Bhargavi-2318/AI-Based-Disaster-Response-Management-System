import axios from "axios";

const api = axios.create({
  baseURL: "http://127.0.0.1:8000",
  headers: {
    "Content-Type": "application/json",
  },
});

// ==============================
// ZONES
// ==============================

export const getZones = async () => {
  const response = await api.get("/api/zones/");
  return response.data;
};

// ==============================
// RESOURCES
// ==============================

export const getResources = async () => {
  const response = await api.get("/api/resources/");

  if (Array.isArray(response.data)) {
    return response.data;
  }

  if (Array.isArray(response.data?.value)) {
    return response.data.value;
  }

  return [];
};

// ==============================
// ALLOCATIONS
// ==============================

export const getAllocations = async () => {
  const response = await api.get("/allocate/");
  return response.data;
};

// ==============================
// DEPOTS
// ==============================

export const getDepots = async () => {
  const response = await api.get("/api/depots/");
  return response.data;
};

// ==============================
// FIELD TEAMS
// ==============================

export const getTeams = async () => {
  const response = await api.get("/teams/");
  return response.data;
};

export const getTeamSummary = async () => {
  const response = await api.get("/teams/summary");
  return response.data;
};

export const getZoneTeams = async (zoneId) => {
  const response = await api.get(`/teams/zone/${zoneId}`);
  return response.data;
};

export const assignTeamToZone = async (teamId, zoneId) => {
  const response = await api.put(
    `/teams/${teamId}/assign`,
    null,
    {
      params: {
        zone_id: zoneId,
      },
    }
  );

  return response.data;
};

export const unassignTeamFromZone = async (teamId) => {
  const response = await api.put(
    `/teams/${teamId}/unassign`
  );

  return response.data;
};

export const updateTeamStatus = async (
  teamId,
  status,
  location = null
) => {
  const response = await api.put(
    `/teams/${teamId}/status`,
    null,
    {
      params: {
        status,
        ...(location ? { location } : {}),
      },
    }
  );

  return response.data;
};

// ==============================
// LIVE DISASTER FEED
// ==============================

export const getLiveFeed = async () => {
  const response = await api.get("/api/feeds/live");
  return response.data;
};

// ==============================
// DASHBOARD ANALYTICS
// ==============================

export const getDashboardAnalytics = async () => {
  const response = await api.get(
    "/api/analytics/dashboard"
  );

  return response.data;
};

export default api;