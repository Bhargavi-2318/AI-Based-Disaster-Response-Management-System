import api from "./api";
import { getTeams as getTeamsFromApi } from "./api";

export const getDisasters = async () => {
  const response = await api.get("/disasters/");

  return response.data?.value || response.data || [];
};

export const getResources = async () => {
  const response = await api.get("/api/resources/");

  return response.data?.value || response.data || [];
};

export const allocateResources = async (allocationData) => {
  const response = await api.post(
    "/allocate/",
    allocationData
  );

  return response.data;
};

export const getAllocations = async () => {
  const response = await api.get("/allocate/");

  return response.data?.value || response.data || [];
};

export const deleteAllocation = async (id) => {
  const response = await api.delete(
    `/allocate/${id}`
  );

  return response.data;
};


/* ================================
   TEAM DATA
================================ */

export const getTeams = async () => {
  const data = await getTeamsFromApi();

  return Array.isArray(data) ? data : [];
};


/* ================================
   ZONE TEAM ASSIGNMENT
================================ */

export const getZoneTeams = async (zoneId) => {
  const response = await api.get(
    `/teams/zone/${zoneId}`
  );

  return response.data?.value || response.data || [];
};


export const assignTeamToZone = async (
  teamId,
  zoneId
) => {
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


export const unassignTeamFromZone = async (
  teamId
) => {
  const response = await api.put(
    `/teams/${teamId}/unassign`
  );

  return response.data;
};