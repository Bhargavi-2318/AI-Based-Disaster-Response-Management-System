import api from "./api";
import { getTeams as getTeamsFromApi } from "./api";

/* ============================================================
   DISASTER DATA
============================================================ */

export const getDisasters = async () => {
  const response = await api.get("/disasters/");

  return (
    response.data?.value ||
    response.data ||
    []
  );
};

/* ============================================================
   RESOURCE DATA
============================================================ */

export const getResources = async () => {
  const response = await api.get("/api/resources/");

  return (
    response.data?.value ||
    response.data ||
    []
  );
};

/* ============================================================
   ALLOCATION HISTORY
============================================================ */

export const getAllocations = async () => {
  const response = await api.get(
    "/api/allocation/history"
  );

  return (
    response.data?.value ||
    response.data ||
    []
  );
};

/* ============================================================
   DELETE ALLOCATION
============================================================ */

export const deleteAllocation = async (id) => {
  const allocationId = Number(id);

  if (
    !Number.isInteger(allocationId) ||
    allocationId <= 0
  ) {
    throw new Error("Invalid allocation ID.");
  }

  const response = await api.delete(
    `/api/allocation/history/${allocationId}`
  );

  return response.data;
};

/* ============================================================
   AI ALLOCATION OPTIMIZER
============================================================ */

export const optimizeZoneAllocation = async (
  zoneId,
  selectedResourceIds = []
) => {
  const numericZoneId = Number(zoneId);

  const numericResourceIds = Array.isArray(
    selectedResourceIds
  )
    ? [
      ...new Set(
        selectedResourceIds
          .map((id) => Number(id))
          .filter(
            (id) =>
              Number.isInteger(id) &&
              id > 0
          )
      ),
    ]
    : [];

  if (
    !Number.isInteger(numericZoneId) ||
    numericZoneId <= 0
  ) {
    throw new Error("Invalid zone ID.");
  }

  if (numericResourceIds.length === 0) {
    throw new Error(
      "Please select at least one resource."
    );
  }

  const response = await api.post(
    "/api/allocation/optimize",
    null,
    {
      params: {
        zone_id: numericZoneId,
        selected_resource_ids:
          numericResourceIds,
      },
      paramsSerializer: {
        indexes: null,
      },
    }
  );

  return response.data;
};

/* ============================================================
   OPTIMIZE ALL ZONES
============================================================ */

export const optimizeAllZones = async () => {
  const response = await api.post(
    "/api/allocation/optimize-all"
  );

  return response.data;
};

/* ============================================================
   DEPOT ROUTING
============================================================ */

export const getNearestDepot = async (zoneId) => {
  const numericZoneId = Number(zoneId);

  if (
    !Number.isInteger(numericZoneId) ||
    numericZoneId <= 0
  ) {
    throw new Error("Invalid zone ID.");
  }

  const response = await api.get(
    "/api/allocation/nearest-depot",
    {
      params: {
        zone_id: numericZoneId,
      },
    }
  );

  return response.data;
};

/* ============================================================
   ALLOCATION ROUTE
============================================================ */

export const getAllocationRoute = async (
  zoneId,
  depotId
) => {
  const numericZoneId = Number(zoneId);
  const numericDepotId = Number(depotId);

  if (
    !Number.isInteger(numericZoneId) ||
    numericZoneId <= 0
  ) {
    throw new Error("Invalid zone ID.");
  }

  if (
    !Number.isInteger(numericDepotId) ||
    numericDepotId <= 0
  ) {
    throw new Error("Invalid depot ID.");
  }

  const response = await api.get(
    "/api/allocation/routes",
    {
      params: {
        zone_id: numericZoneId,
        depot_id: numericDepotId,
      },
    }
  );

  return response.data;
};

/* ============================================================
   MODULE 2 — DISPATCH ROUTE
============================================================ */

export const getDispatchRoute = async (
  zoneId,
  incidents = []
) => {
  const numericZoneId = Number(zoneId);

  if (
    !Number.isInteger(numericZoneId) ||
    numericZoneId <= 0
  ) {
    throw new Error("Invalid zone ID.");
  }

  const normalizedIncidents =
    Array.isArray(incidents)
      ? incidents
        .map((incident) => ({
          id: String(
            incident?.id ||
            "road-1"
          ),

          name: String(
            incident?.name ||
            "Reported road segment"
          ),

          latitude: Number(
            incident?.latitude
          ),

          longitude: Number(
            incident?.longitude
          ),

          status: String(
            incident?.status ||
            "open"
          ).toLowerCase(),

          radius_m: Number(
            incident?.radius_m || 250
          ),
        }))
        .filter(
          (incident) =>
            Number.isFinite(
              incident.latitude
            ) &&
            Number.isFinite(
              incident.longitude
            ) &&
            [
              "open",
              "blocked",
              "damaged",
            ].includes(
              incident.status
            )
        )
      : [];

  const response = await api.post(
    "/api/road-accessibility/dispatch-route",
    {
      zone_id: numericZoneId,
      incidents: normalizedIncidents,
    }
  );

  return response.data;
};

/* ============================================================
   ROAD ACCESSIBILITY CHECK
============================================================ */

export const checkRoadAccessibility = async (
  origin,
  destination,
  incidents = []
) => {
  if (!origin || !destination) {
    throw new Error(
      "Origin and destination are required."
    );
  }

  const response = await api.post(
    "/api/road-accessibility/check",
    {
      origin_latitude: Number(
        origin.lat
      ),

      origin_longitude: Number(
        origin.lon
      ),

      destination_latitude: Number(
        destination.lat
      ),

      destination_longitude: Number(
        destination.lon
      ),

      incidents:
        Array.isArray(incidents)
          ? incidents
          : [],
    }
  );

  return response.data;
};

/* ============================================================
   ROAD ACCESSIBILITY STATUS
============================================================ */

export const getRoadAccessibilityStatus =
  async () => {
    const response = await api.get(
      "/api/road-accessibility/status"
    );

    return response.data;
  };

/* ============================================================
   OPTIMIZER STATUS
============================================================ */

export const getAllocationOptimizerStatus =
  async () => {
    const response = await api.get(
      "/api/allocation/status"
    );

    return response.data;
  };

/* ============================================================
   TEAM DATA
============================================================ */

export const getTeams = async () => {
  const data =
    await getTeamsFromApi();

  return Array.isArray(data)
    ? data
    : [];
};

/* ============================================================
   ZONE TEAM ASSIGNMENT
============================================================ */

export const getZoneTeams = async (
  zoneId
) => {
  const numericZoneId = Number(zoneId);

  if (
    !Number.isInteger(numericZoneId) ||
    numericZoneId <= 0
  ) {
    throw new Error("Invalid zone ID.");
  }

  const response = await api.get(
    `/teams/zone/${numericZoneId}`
  );

  return (
    response.data?.value ||
    response.data ||
    []
  );
};

/* ============================================================
   ASSIGN TEAM
============================================================ */

export const assignTeamToZone = async (
  teamId,
  zoneId
) => {
  const numericTeamId = Number(teamId);
  const numericZoneId = Number(zoneId);

  if (
    !Number.isInteger(numericTeamId) ||
    numericTeamId <= 0
  ) {
    throw new Error("Invalid team ID.");
  }

  if (
    !Number.isInteger(numericZoneId) ||
    numericZoneId <= 0
  ) {
    throw new Error("Invalid zone ID.");
  }

  const response = await api.put(
    `/teams/${numericTeamId}/assign`,
    null,
    {
      params: {
        zone_id: numericZoneId,
      },
    }
  );

  return response.data;
};

/* ============================================================
   UNASSIGN TEAM
============================================================ */

export const unassignTeamFromZone = async (
  teamId
) => {
  const numericTeamId = Number(teamId);

  if (
    !Number.isInteger(numericTeamId) ||
    numericTeamId <= 0
  ) {
    throw new Error("Invalid team ID.");
  }

  const response = await api.put(
    `/teams/${numericTeamId}/unassign`
  );

  return response.data;
};