import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3 as ResourceUtilizationIcon,
  CheckCircle2,
  Clock3,
  History,
  MapPin,
  Navigation,
  Package,
  Radio,
  Route as RouteIcon,
  ShieldCheck,
  Target,
  Timer,
  Truck,
  Users,
} from "lucide-react";

import {
  MapContainer,
  TileLayer,
  Polyline,
  Circle,
  CircleMarker,
  Popup,
  useMap,
} from "react-leaflet";

import "leaflet/dist/leaflet.css";

import { getZones } from "../../services/zoneService";

import {
  getAllocations,
  getTeams,
  getZoneTeams,
  assignTeamToZone,
} from "../../services/allocationService";

import { getDepots } from "../../services/api";

import "./RouteDispatch.css";


const formatNumber = (value) =>
  Number(value || 0).toLocaleString("en-IN");


/* ============================================================
   CONFIRMED ALLOCATION SOURCE DEPOT RESOLUTION
   ============================================================ */
const getSourceDepotId = (item) =>
  item?.depot_id ??
  item?.source_depot_id ??
  item?.resource_depot_id ??
  item?.resource?.depot_id ??
  item?.depot?.id ??
  null;

const getSourceDepotName = (item) =>
  item?.depot_name ||
  item?.source_depot_name ||
  item?.resource_depot_name ||
  item?.resource?.depot_name ||
  item?.depot?.name ||
  (getSourceDepotId(item)
    ? `Depot ${getSourceDepotId(item)}`
    : "—");


/* ============================================================
   ALLOCATION ID RESOLUTION - READ ONLY
   Backend allocation records expose the primary key as
   `allocation_id`, while some frontend responses may expose it
   as `id`. Mission Control must consume the existing ID only.
   ============================================================ */
const getAllocationId = (item) => {
  const value =
    item?.allocation_id ??
    item?.id ??
    null;

  const numericId = Number(value);

  return Number.isInteger(numericId) &&
    numericId > 0
    ? numericId
    : null;
};


const getRiskClass = (value) => {
  const risk = String(value || "low").toLowerCase();

  if (risk === "high" || risk === "critical") {
    return "risk-high";
  }

  if (risk === "medium") {
    return "risk-medium";
  }

  return "risk-low";
};


const getZoneRisk = (zone) =>
  String(
    zone?.risk_level ||
    zone?.risk ||
    zone?.severity ||
    "low"
  ).toUpperCase();


const getZoneState = (zone) =>
  zone?.state || zone?.region || "";


const getZoneLatitude = (zone) =>
  zone?.latitude ?? zone?.lat ?? null;


const getZoneLongitude = (zone) =>
  zone?.longitude ?? zone?.lng ?? null;


/* ============================================================
   REAL-TIME DISASTER IMPACT MAP HELPERS
   Uses the existing DisasterZone records already loaded by this page.
   No new disaster/impact records are created here.
   ============================================================ */
const getImpactColor = (zone) => {
  const risk = getZoneRisk(zone).toLowerCase();

  if (risk === "critical") return "#991b1b";
  if (risk === "high") return "#dc2626";
  if (risk === "medium") return "#f59e0b";
  return "#16a34a";
};

const getImpactRadiusMeters = (zone) => {
  const explicitKm = Number(
    zone?.impact_radius_km ??
    zone?.affected_radius_km ??
    zone?.damage_radius_km ??
    zone?.radius_km
  );

  if (Number.isFinite(explicitKm) && explicitKm > 0) {
    return Math.min(Math.max(explicitKm * 1000, 250), 15000);
  }

  // When the backend does not expose a radius, derive a stable
  // visualization radius from the real affected-population value.
  const population = Number(zone?.population_affected ?? 0);
  if (population > 100000) return 5000;
  if (population > 50000) return 4000;
  if (population > 10000) return 3000;
  if (population > 0) return 2000;
  return 1200;
};

const getImpactStatus = (zone) => {
  const active = Number(zone?.is_active ?? 1) === 1;
  return active ? "ACTIVE IMPACT" : "INACTIVE";
};


const API_BASE_URL =
  import.meta.env.VITE_API_URL ||
  "http://127.0.0.1:8000";


/* ============================================================
   ROUTE & DISPATCH PAGE STATE PERSISTENCE
   Keep the last user-selected zone and its loaded route patch
   when the user navigates to another page and returns.
   This is frontend-only session state; no backend data is changed.
   ============================================================ */
const ROUTE_DISPATCH_SELECTED_ZONE_KEY =
  "route_dispatch_selected_zone_v1";

const ROUTE_DISPATCH_ZONE_CACHE_KEY =
  "route_dispatch_zone_cache_v1";

const readRouteDispatchZoneCache = () => {
  try {
    const raw = sessionStorage.getItem(
      ROUTE_DISPATCH_ZONE_CACHE_KEY
    );

    if (!raw) {
      return {};
    }

    const parsed = JSON.parse(raw);

    return parsed && typeof parsed === "object"
      ? parsed
      : {};
  } catch {
    return {};
  }
};

const readRouteDispatchCachedState = (zoneId) => {
  if (!zoneId) {
    return null;
  }

  const cache = readRouteDispatchZoneCache();

  return cache[String(zoneId)] || null;
};

const saveRouteDispatchCachedState = (zoneId, state) => {
  if (!zoneId || !state) {
    return;
  }

  try {
    const cache = readRouteDispatchZoneCache();

    cache[String(zoneId)] = {
      ...state,
      cached_at: new Date().toISOString(),
    };

    sessionStorage.setItem(
      ROUTE_DISPATCH_ZONE_CACHE_KEY,
      JSON.stringify(cache)
    );
  } catch {
    // Session storage can be unavailable in private/restricted browsers.
  }
};


const fetchJson = async (url) => {
  const response = await fetch(url, {
    method: "GET",
    headers: {
      Accept: "application/json",
    },
  });

  const rawText = await response.text();

  let data = null;

  if (rawText.trim()) {
    try {
      data = JSON.parse(rawText);
    } catch {
      throw new Error(
        `Backend returned invalid JSON (HTTP ${response.status}).`
      );
    }
  }

  if (!response.ok) {
    throw new Error(
      data?.detail ||
      `Backend request failed (HTTP ${response.status}).`
    );
  }

  if (data === null) {
    throw new Error(
      "Backend returned an empty response."
    );
  }

  return data;
};


/* ============================================================
   ROUTE MAP HELPERS
   ============================================================ */

const getRouteLatLngs = (coordinates) => {
  if (!Array.isArray(coordinates)) {
    return [];
  }

  return coordinates
    .filter(
      (point) =>
        Array.isArray(point) &&
        point.length >= 2 &&
        Number.isFinite(Number(point[0])) &&
        Number.isFinite(Number(point[1]))
    )
    .map((point) => [
      Number(point[1]),
      Number(point[0]),
    ]);
};


const getRouteCoordinates = (routeLike) =>
  Array.isArray(routeLike?.route_coordinates)
    ? routeLike.route_coordinates
    : Array.isArray(routeLike?.coordinates)
      ? routeLike.coordinates
      : [];

const routesAreVisuallySame = (first, second) => {
  const a = getRouteCoordinates(first);
  const b = getRouteCoordinates(second);

  if (a.length < 2 || b.length < 2) {
    return false;
  }

  if (a.length === b.length) {
    const step = Math.max(1, Math.floor(a.length / 6));
    let compared = 0;
    let matches = 0;

    for (let index = 0; index < a.length; index += step) {
      const pointA = a[index];
      const pointB = b[index];
      if (!Array.isArray(pointA) || !Array.isArray(pointB)) continue;

      const lonA = Number(pointA[0]);
      const latA = Number(pointA[1]);
      const lonB = Number(pointB[0]);
      const latB = Number(pointB[1]);

      if (![lonA, latA, lonB, latB].every(Number.isFinite)) continue;

      compared += 1;
      if (
        Math.abs(lonA - lonB) < 0.0008 &&
        Math.abs(latA - latB) < 0.0008
      ) {
        matches += 1;
      }
    }

    return compared > 0 && matches / compared >= 0.92;
  }

  const firstPoint = a[Math.floor(a.length / 2)];
  const secondPoint = b[Math.floor(b.length / 2)];

  if (!Array.isArray(firstPoint) || !Array.isArray(secondPoint)) {
    return false;
  }

  return (
    Math.abs(Number(firstPoint[0]) - Number(secondPoint[0])) < 0.0008 &&
    Math.abs(Number(firstPoint[1]) - Number(secondPoint[1])) < 0.0008
  );
};

const pickDistinctFeasibleRoute = (data, baseRoute) => {
  const alternatives = Array.isArray(data?.alternative_routes)
    ? data.alternative_routes
    : [];

  const candidates = alternatives.filter((item) => {
    const coordinates = getRouteCoordinates(item);
    return item?.feasible !== false && coordinates.length > 1;
  });

  const distinct = candidates.find(
    (item) => !routesAreVisuallySame(item, baseRoute)
  );

  if (distinct) {
    return distinct;
  }

  const selected =
    data?.selected_route ||
    data?.route ||
    null;

  if (
    selected &&
    selected?.feasible !== false &&
    getRouteCoordinates(selected).length > 1 &&
    !routesAreVisuallySame(selected, baseRoute)
  ) {
    return selected;
  }

  return candidates[0] || selected || null;
};


const fetchOsrmAlternativeRoutes = async (routeLike) => {
  const origin = routeLike?.origin;
  const destination = routeLike?.destination;

  const originLat = Number(origin?.lat);
  const originLon = Number(origin?.lon);
  const destinationLat = Number(destination?.lat);
  const destinationLon = Number(destination?.lon);

  if (![originLat, originLon, destinationLat, destinationLon].every(Number.isFinite)) {
    return [];
  }

  const url =
    `https://router.project-osrm.org/route/v1/driving/` +
    `${originLon},${originLat};${destinationLon},${destinationLat}` +
    `?alternatives=true&overview=full&geometries=geojson&steps=false`;

  try {
    const response = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
    });

    if (!response.ok) {
      return [];
    }

    const data = await response.json();
    const routes = Array.isArray(data?.routes) ? data.routes : [];

    return routes.slice(1, 4).map((item, index) => ({
      id: `osrm-alternative-${index + 1}`,
      source: "OSRM",
      name: `Alternative Route ${index + 1}`,
      feasible: true,
      distance_km: Number(item?.distance || 0) / 1000,
      estimated_hours: Number(item?.duration || 0) / 3600,
      route_coordinates: Array.isArray(item?.geometry?.coordinates)
        ? item.geometry.coordinates
        : [],
      coordinates: Array.isArray(item?.geometry?.coordinates)
        ? item.geometry.coordinates
        : [],
    })).filter((item) => item.route_coordinates.length > 1);
  } catch {
    return [];
  }
};

function RouteMapViewport({ points }) {
  const map = useMap();

  useEffect(() => {
    if (!points.length) {
      return;
    }

    const safePoints = points.filter(
      ([lat, lon]) =>
        Number.isFinite(Number(lat)) &&
        Number.isFinite(Number(lon))
    );

    if (!safePoints.length) {
      return;
    }

    const uniquePoints = Array.from(
      new Map(
        safePoints.map(([lat, lon]) => [
          `${Number(lat).toFixed(6)},${Number(lon).toFixed(6)}`,
          [Number(lat), Number(lon)],
        ])
      ).values()
    );

    // When all vehicles share the same source-depot coordinates,
    // Leaflet cannot calculate a useful bounds zoom and may fall
    // back to an extremely wide/world view. Keep the map focused
    // on the actual operational location instead.
    if (uniquePoints.length === 1) {
      map.setView(uniquePoints[0], 11, {
        animate: false,
      });
      return;
    }

    const bounds = uniquePoints.map(
      ([lat, lon]) => [lat, lon]
    );

    map.fitBounds(bounds, {
      padding: [55, 55],
      maxZoom: 11,
      animate: false,
    });
  }, [map, points]);

  return null;
}


export default function RouteDispatch() {
  const [zones, setZones] = useState([]);
  const [teams, setTeams] = useState([]);
  const [depots, setDepots] = useState([]);

  /* ============================================================
     ROUTE & DISPATCH SELECTED ZONE PERSISTENCE
     Keep the user's selected disaster zone while navigating between
     application pages. sessionStorage is intentionally used so the
     selection survives page navigation/re-mounts but resets when the
     browser session is closed.
     ============================================================ */
  const [selectedZoneId, setSelectedZoneId] = useState(() => {
    try {
      return sessionStorage.getItem(
        ROUTE_DISPATCH_SELECTED_ZONE_KEY
      ) || "";
    } catch {
      return "";
    }
  });

  const [selectedTeamId, setSelectedTeamId] = useState("");

  const [nearestDepot, setNearestDepot] = useState(null);
  const [route, setRoute] = useState(null);
  const [allocationHistory, setAllocationHistory] = useState([]);
  const [confirmedAllocations, setConfirmedAllocations] = useState([]);
  const [zoneTeams, setZoneTeams] = useState([]);

  const [loadingZones, setLoadingZones] = useState(true);
  const [loadingRoute, setLoadingRoute] = useState(false);
  const [loadingAllocations, setLoadingAllocations] = useState(false);
  const [assigningTeam, setAssigningTeam] = useState(false);

  /* ============================================================
     REAL-TIME OPERATIONAL REFRESH
     Poll the existing APIs without recalculating routes or
     ============================================================ */
  const [refreshingOperationalData, setRefreshingOperationalData] = useState(false);
  const [lastOperationalRefresh, setLastOperationalRefresh] = useState(null);
  const refreshInFlightRef = useRef(false);

  // Prevent a slower previous-zone route response from overwriting
  // the currently selected zone's route/depot data.
  const routeRequestIdRef = useRef(0);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [roadAccessibility, setRoadAccessibility] = useState(null);
  const [roadAccessibilityLoading, setRoadAccessibilityLoading] = useState(false);
  const [osrmAlternativeRoutes, setOsrmAlternativeRoutes] = useState([]);

  // Read-only routing and vehicle information.
  const [dispatchResult, setDispatchResult] = useState(null);
  // Preserve the pre-incident route so the blocked/damaged path can be shown
  // separately from the route selected after accessibility validation.
  const [baseRouteForAccessibility, setBaseRouteForAccessibility] = useState(null);

  /* ============================================================
     MISSION CONTROL
     ============================================================ */
  const [mission, setMission] = useState(null);
  const [missionLoading, setMissionLoading] = useState(false);
  const [missionError, setMissionError] = useState("");
  const [missionSuccess, setMissionSuccess] = useState("");
  const [commanderName, setCommanderName] = useState("Emergency Commander");

  /* ============================================================
     MISSION SUCCESS TOAST
     UI-only notification behavior.
     Automatically dismiss after 5 seconds.
     Existing mission/API/data logic remains unchanged.
     ============================================================ */
  useEffect(() => {
    if (!missionSuccess) {
      return;
    }

    const timer = setTimeout(() => {
      setMissionSuccess("");
    }, 5000);

    return () => clearTimeout(timer);
  }, [missionSuccess]);
  const [overrideLevel, setOverrideLevel] = useState("");
  const [overrideScore, setOverrideScore] = useState("");
  const [overrideReason, setOverrideReason] = useState(
    "Operational conditions require a commander review of the AI priority."
  );
  const [missionTeamId, setMissionTeamId] = useState("");
  const [missionVehicleId, setMissionVehicleId] = useState("");
  const [dispatchValidation, setDispatchValidation] = useState(null);
  const [trackingData, setTrackingData] = useState(null);
  const [teamTrackingById, setTeamTrackingById] = useState({});

  // Keep the Mission Control form populated when an existing mission is
  // restored from session cache or refreshed from the backend.
  useEffect(() => {
    if (!mission) return;

    setCommanderName((current) =>
      String(current || "").trim()
        ? current
        : "Emergency Commander"
    );

    setOverrideReason((current) =>
      String(current || "").trim()
        ? current
        : "Operational conditions require a commander review of the AI priority."
    );
  }, [mission]);

  /* ============================================================
     OPERATIONAL STATISTICS & KPIs
     Read-only aggregation of
     No database records are created, changed, or deleted.
     ============================================================ */
  const [operationalMissions, setOperationalMissions] = useState([]);
  const [resourceUtilizationData, setResourceUtilizationData] = useState([]);
  const [resourceInventoryData, setResourceInventoryData] = useState([]);
  const [missionAllocationLinksByMissionId, setMissionAllocationLinksByMissionId] = useState({});

  /* ============================================================
     LIVE AI DEMAND FORECASTS
     Reuses the existing demand prediction endpoint already used
     by the Dashboard. Forecasts are read-only and are not written
     back to zones, allocations, missions, or inventory.
     ============================================================ */
  const [zoneDemandForecasts, setZoneDemandForecasts] = useState({});
  const [zoneDemandLoading, setZoneDemandLoading] = useState(false);
  const [zoneDemandError, setZoneDemandError] = useState("");


  const selectedZone = useMemo(
    () =>
      zones.find(
        (zone) =>
          String(zone.id) === String(selectedZoneId)
      ) || null,
    [zones, selectedZoneId]
  );


  const allocationRecordCount = confirmedAllocations.length;


  /* ============================================================
     ROUTE & DISPATCH SESSION CACHE
     Save the loaded Route Patch for the currently selected zone so
     leaving this page does not destroy the visible route/depot/
     transport data. The next visit restores it immediately and
     then refreshes it from the existing backend API.
     ============================================================ */
  useEffect(() => {
    if (!selectedZoneId || !route) {
      return;
    }

    saveRouteDispatchCachedState(
      selectedZoneId,
      {
        nearestDepot,
        route,
        dispatchResult,
        baseRouteForAccessibility,
        roadAccessibility,
        zoneTeams,
        mission,
        missionError,
        missionSuccess,
        dispatchValidation,
        trackingData,
        missionTeamId,
        missionVehicleId,
      }
    );
  }, [
    selectedZoneId,
    nearestDepot,
    route,
    dispatchResult,
    baseRouteForAccessibility,
    roadAccessibility,
    zoneTeams,
    mission,
    missionError,
    missionSuccess,
    dispatchValidation,
    trackingData,
    missionTeamId,
    missionVehicleId,
  ]);


  /* ============================================================
     OPERATIONAL KPI DATA
     These cards are intentionally calculated from the live data
     already loaded by this Route & Dispatch page. They are not
     dashboard placeholders and they do not create or modify data.
     ============================================================ */
  const operationalKpis = useMemo(() => {
    const activeIncidents = zones.filter(
      (zone) => Number(zone?.is_active ?? 1) === 1
    ).length;

    const resourcesDeployed = allocationHistory
      .filter((item) => {
        const status = String(item?.status || '').toLowerCase();
        return status === 'allocated' || status === 'confirmed';
      })
      .reduce(
        (total, item) =>
          total +
          Number(
            item?.allocated_quantity ??
            item?.quantity ??
            0
          ),
        0
      );

    const personnel = teams.reduce(
      (total, team) =>
        total +
        Number(
          team?.members ??
          team?.personnel_count ??
          team?.personnel ??
          0
        ),
      0
    );

    // The current DisasterZone schema exposes population_affected,
    // not a separate population_assisted field. Keep the KPI tied
    // to the real project field instead of inventing a value.
    const peopleAffected = zones.reduce(
      (total, zone) =>
        total + Number(zone?.population_affected ?? 0),
      0
    );

    return {
      activeIncidents,
      resourcesDeployed,
      personnel,
      peopleAffected,
    };
  }, [zones, allocationHistory, teams]);

  /* ============================================================
     OPERATIONAL STATISTICS
     Uses only existing allocation, mission and analytics APIs.
     ============================================================ */
  const operationalStatistics = useMemo(() => {
    const missions = Array.isArray(operationalMissions)
      ? operationalMissions
      : [];

    const completedMissions = missions.filter((item) => {
      const status = String(item?.status || "").toLowerCase();
      return status === "completed" || status === "delivered";
    });

    const totalMissionCount = missions.length;

    const deliveryPerformance =
      totalMissionCount > 0
        ? (completedMissions.length / totalMissionCount) * 100
        : 0;

    const coveredZoneIds = new Set(
      completedMissions
        .map((item) => item?.zone_id)
        .filter((value) => value != null)
        .map((value) => String(value))
    );

    const activeZoneIds = new Set(
      zones
        .filter((zone) => Number(zone?.is_active ?? 1) === 1)
        .map((zone) => String(zone.id))
    );

    const coverageAchieved =
      activeZoneIds.size > 0
        ? (Array.from(coveredZoneIds).filter((id) =>
          activeZoneIds.has(id)
        ).length / activeZoneIds.size) * 100
        : 0;

    const deliveryDurations = completedMissions
      .map((missionItem) => {
        const started = missionItem?.started_at
          ? new Date(missionItem.started_at).getTime()
          : NaN;
        const completed = missionItem?.completed_at
          ? new Date(missionItem.completed_at).getTime()
          : NaN;

        if (
          !Number.isFinite(started) ||
          !Number.isFinite(completed) ||
          completed < started
        ) {
          return null;
        }

        return (completed - started) / 60000;
      })
      .filter((value) => Number.isFinite(value));

    const averageDeliveryTime =
      deliveryDurations.length > 0
        ? deliveryDurations.reduce((sum, value) => sum + value, 0) /
        deliveryDurations.length
        : 0;

    const resourceCategories = Array.isArray(resourceUtilizationData)
      ? resourceUtilizationData
      : [];

    const totalResourceUtilization =
      resourceCategories.length > 0
        ? resourceCategories.reduce(
          (sum, item) => sum + Number(item?.utilization_pct || 0),
          0
        ) / resourceCategories.length
        : 0;

    return {
      totalResourcesDeployed: allocationHistory
        .filter((item) => {
          const status = String(item?.status || "").toLowerCase();
          return status === "allocated" || status === "confirmed";
        })
        .reduce(
          (total, item) =>
            total +
            Number(
              item?.allocated_quantity ??
              item?.quantity ??
              0
            ),
          0
        ),
      deliveryPerformance,
      coverageAchieved,
      averageDeliveryTime,
      totalResourceUtilization,
      totalMissionCount,
      completedMissionCount: completedMissions.length,
      resourceCategoryCount: resourceCategories.length,
    };
  }, [
    operationalMissions,
    resourceUtilizationData,
    allocationHistory,
    zones,
  ]);

  /* ============================================================
     POST-EVENT ANALYTICS Historical, read-only analytics from existing operational records.
     ============================================================ */
  const postEventAnalytics = useMemo(() => {
    const missions = Array.isArray(operationalMissions)
      ? operationalMissions
      : [];

    const normalizeStatus = (item) =>
      String(item?.status || "").trim().toLowerCase();

    const deliveredMissions = missions.filter((item) => {
      const status = normalizeStatus(item);
      return status === "delivered" || status === "completed";
    });

    const delayedMissions = missions.filter(
      (item) => normalizeStatus(item) === "delayed"
    );

    const failedMissions = missions.filter(
      (item) => normalizeStatus(item) === "failed"
    );

    const durationMinutes = missions
      .map((item) => {
        const started = item?.started_at
          ? new Date(item.started_at).getTime()
          : NaN;
        const completed = item?.completed_at
          ? new Date(item.completed_at).getTime()
          : NaN;

        if (
          !Number.isFinite(started) ||
          !Number.isFinite(completed) ||
          completed < started
        ) {
          return null;
        }

        return (completed - started) / 60000;
      })
      .filter((value) => Number.isFinite(value));

    const dispatchMinutes = missions
      .map((item) => {
        const created = item?.created_at
          ? new Date(item.created_at).getTime()
          : NaN;
        const started = item?.started_at
          ? new Date(item.started_at).getTime()
          : NaN;

        if (
          !Number.isFinite(created) ||
          !Number.isFinite(started) ||
          started < created
        ) {
          return null;
        }

        return (started - created) / 60000;
      })
      .filter((value) => Number.isFinite(value));

    const average = (values) =>
      values.length > 0
        ? values.reduce((sum, value) => sum + value, 0) / values.length
        : 0;

    const allocationByZone = new Map();

    allocationHistory.forEach((item) => {
      const zoneId = item?.zone_id;
      if (zoneId == null) return;

      const key = String(zoneId);
      const existing = allocationByZone.get(key) || {
        zoneId,
        zoneName:
          item?.zone_name ||
          item?.disaster_name ||
          `Zone ${zoneId}`,
        allocated: 0,
      };

      existing.allocated += Number(
        item?.allocated_quantity ?? item?.quantity ?? 0
      ) || 0;

      allocationByZone.set(key, existing);
    });

    const completedZoneIds = new Set(
      deliveredMissions
        .map((item) => item?.zone_id)
        .filter((value) => value != null)
        .map((value) => String(value))
    );

    const zoneCoverage = Array.from(allocationByZone.values())
      .map((item) => ({
        ...item,
        serviceStatus: completedZoneIds.has(String(item.zoneId))
          ? "SERVED"
          : "NOT YET SERVED",
        coverage: completedZoneIds.has(String(item.zoneId)) ? 100 : 0,
      }))
      .sort((a, b) => b.allocated - a.allocated);

    const priorityMap = new Map();

    missions.forEach((item) => {
      const priority = String(
        item?.priority_level ||
        item?.ai_priority_level ||
        "unknown"
      ).toUpperCase();

      const existing = priorityMap.get(priority) || {
        priority,
        total: 0,
        delivered: 0,
      };

      existing.total += 1;
      if (
        normalizeStatus(item) === "delivered" ||
        normalizeStatus(item) === "completed"
      ) {
        existing.delivered += 1;
      }

      priorityMap.set(priority, existing);
    });

    const priorityPerformance = Array.from(priorityMap.values())
      .map((item) => ({
        ...item,
        performance:
          item.total > 0 ? (item.delivered / item.total) * 100 : 0,
      }))
      .sort((a, b) => b.total - a.total);

    const teamMap = new Map();

    missions.forEach((item) => {
      const teamId = item?.team_id;
      if (teamId == null) return;

      const team = teams.find(
        (candidate) => String(candidate?.id) === String(teamId)
      );

      const key = String(teamId);
      const existing = teamMap.get(key) || {
        teamId,
        teamName:
          team?.team_name ||
          team?.name ||
          `Team ${teamId}`,
        missions: 0,
        delivered: 0,
      };

      existing.missions += 1;
      if (
        normalizeStatus(item) === "delivered" ||
        normalizeStatus(item) === "completed"
      ) {
        existing.delivered += 1;
      }

      teamMap.set(key, existing);
    });

    const teamPerformance = Array.from(teamMap.values())
      .map((item) => ({
        ...item,
        performance:
          item.missions > 0
            ? (item.delivered / item.missions) * 100
            : 0,
      }))
      .sort((a, b) => b.missions - a.missions);

    const vehicleMissionCount = missions.reduce((count, item) => {
      if (
        item?.vehicle_id != null ||
        item?.vehicle_code ||
        item?.vehicle_name ||
        (Array.isArray(item?.vehicles) && item.vehicles.length > 0) ||
        (Array.isArray(item?.mission_vehicles) &&
          item.mission_vehicles.length > 0)
      ) {
        return count + 1;
      }
      return count;
    }, 0);

    return {
      totalMissions: missions.length,
      deliveredMissions: deliveredMissions.length,
      delayedMissions: delayedMissions.length,
      failedMissions: failedMissions.length,
      averageMissionDuration: average(durationMinutes),
      averageDispatchTime: average(dispatchMinutes),
      zoneCoverage,
      priorityPerformance,
      teamPerformance,
      vehicleMissionCount,
      vehicleUtilizationAvailable: vehicleMissionCount > 0,
    };
  }, [operationalMissions, allocationHistory, teams]);

  /* ============================================================
     LIVE AI DEMAND FORECAST LOADER
     The Dashboard already uses POST /predict/demand/{zoneId}.
     Reuse the same endpoint and the same demand-field mapping here
     so 4.14 shows the actual AI forecast instead of reading a
     non-existent predicted_demand field from DisasterZone.
     ============================================================ */
  useEffect(() => {
    const activeZones = zones.filter(
      (zone) => zone?.is_active !== 0 && (zone?.id ?? zone?.zone_id) != null
    );

    if (activeZones.length === 0) {
      setZoneDemandForecasts({});
      setZoneDemandError("");
      setZoneDemandLoading(false);
      return;
    }

    let cancelled = false;

    const normalizeDemand = (data) => ({
      food_needed: Number(
        data?.food_needed ??
        data?.prediction?.food_needed ??
        data?.adjusted_demand?.food_needed ??
        data?.food ??
        0
      ),
      water_needed: Number(
        data?.water_needed ??
        data?.prediction?.water_needed ??
        data?.adjusted_demand?.water_needed ??
        data?.water ??
        0
      ),
      medical_needed: Number(
        data?.medical_needed ??
        data?.prediction?.medical_needed ??
        data?.adjusted_demand?.medical_needed ??
        data?.medical ??
        0
      ),
      shelter_needed: Number(
        data?.shelter_needed ??
        data?.prediction?.shelter_needed ??
        data?.adjusted_demand?.shelter_needed ??
        data?.shelter ??
        0
      ),
    });

    const loadZoneDemandForecasts = async () => {
      setZoneDemandLoading(true);
      setZoneDemandError("");

      const results = await Promise.allSettled(
        activeZones.map(async (zone) => {
          const zoneId = zone?.id ?? zone?.zone_id;

          const response = await fetch(
            `${API_BASE_URL}/predict/demand/${zoneId}`,
            {
              method: "POST",
              headers: {
                Accept: "application/json",
              },
            }
          );

          const rawText = await response.text();
          let data = null;

          if (rawText.trim()) {
            try {
              data = JSON.parse(rawText);
            } catch {
              throw new Error(
                `Demand prediction returned invalid JSON for zone ${zoneId}.`
              );
            }
          }

          if (!response.ok) {
            throw new Error(
              data?.detail ||
              `Demand prediction failed for zone ${zoneId}: HTTP ${response.status}`
            );
          }

          const demand = normalizeDemand(data);
          const values = [
            demand.food_needed,
            demand.water_needed,
            demand.medical_needed,
            demand.shelter_needed,
          ];

          const validValues = values.filter((value) =>
            Number.isFinite(value)
          );

          const totalDemand = validValues.reduce(
            (total, value) => total + Math.max(0, value),
            0
          );

          return {
            zoneId: String(zoneId),
            demand,
            totalDemand: Number.isFinite(totalDemand)
              ? totalDemand
              : null,
          };
        })
      );

      if (cancelled) {
        return;
      }

      const nextForecasts = {};
      let failedCount = 0;

      results.forEach((result) => {
        if (result.status === "fulfilled") {
          nextForecasts[result.value.zoneId] = result.value;
        } else {
          failedCount += 1;
        }
      });

      setZoneDemandForecasts(nextForecasts);

      if (failedCount > 0) {
        setZoneDemandError(
          `${failedCount} zone demand forecast${failedCount === 1 ? "" : "s"} could not be loaded.`
        );
      }

      setZoneDemandLoading(false);
    };

    loadZoneDemandForecasts().catch((error) => {
      if (!cancelled) {
        setZoneDemandForecasts({});
        setZoneDemandError(
          error?.message ||
          "Zone-wise demand forecasts could not be loaded."
        );
        setZoneDemandLoading(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [zones]);


  /* ============================================================
     DELIVERY PERFORMANCE ANALYTICS
     Read-only analytics from the existing Mission records.
     No database records are created, changed, or deleted.

     Definitions:
     - Total: all existing missions
     - Dispatched: current status = dispatched
     - In Transit: current status = in_transit
     - Delivered: delivered OR completed (successful terminal delivery)
     - Delayed: current status = delayed, when supported by the backend
     - Failed: failed OR cancelled, when supported by the backend
     - Average Delivery Time: started_at -> completed_at
     - On-Time Rate: N/A because the current data model exposes no
       delivery deadline / SLA / expected-delivery timestamp
     ============================================================ */
  const deliveryPerformanceAnalytics = useMemo(() => {
    const missions = Array.isArray(operationalMissions)
      ? operationalMissions
      : [];

    const normalizeStatus = (mission) =>
      String(mission?.status || "").trim().toLowerCase();

    const total = missions.length;

    const dispatched = missions.filter(
      (mission) => normalizeStatus(mission) === "dispatched"
    ).length;

    const inTransit = missions.filter(
      (mission) => normalizeStatus(mission) === "in_transit"
    ).length;

    const delivered = missions.filter((mission) => {
      const status = normalizeStatus(mission);
      return status === "delivered" || status === "completed";
    }).length;

    const delayed = missions.filter(
      (mission) => normalizeStatus(mission) === "delayed"
    ).length;

    const failed = missions.filter((mission) => {
      const status = normalizeStatus(mission);
      return status === "failed" || status === "cancelled";
    }).length;

    const deliveryDurations = missions
      .filter((mission) => {
        const status = normalizeStatus(mission);
        return status === "delivered" || status === "completed";
      })
      .map((mission) => {
        const started = mission?.started_at
          ? new Date(mission.started_at).getTime()
          : NaN;
        const completed = mission?.completed_at
          ? new Date(mission.completed_at).getTime()
          : NaN;

        if (
          !Number.isFinite(started) ||
          !Number.isFinite(completed) ||
          completed < started
        ) {
          return null;
        }

        return (completed - started) / 60000;
      })
      .filter((value) => Number.isFinite(value));

    const averageDeliveryTime =
      deliveryDurations.length > 0
        ? deliveryDurations.reduce((sum, value) => sum + value, 0) /
        deliveryDurations.length
        : null;

    return {
      total,
      dispatched,
      inTransit,
      delivered,
      delayed,
      failed,
      averageDeliveryTime,
      timedMissionCount: deliveryDurations.length,
      onTimeRate: null,
    };
  }, [operationalMissions]);

  /* ============================================================
     RESOURCE UTILIZATION ANALYTICS
     Uses only existing Resource, Allocation History, Mission and
     MissionAllocation data. No database records are modified.

     Definitions:
     - Available: Resource.quantity_available
     - Allocated: unique allocation-history quantities by category
     - Dispatched: Resource.quantity_deployed (existing operational
       deployed quantity; no separate dispatched field exists)
     - Delivered: unique allocations linked to completed/delivered missions
     - Remaining: Resource.quantity_available - Resource.quantity_deployed
     - Utilization: existing analytics API utilization_pct
     ============================================================ */
  const resourceUtilizationAnalytics = useMemo(() => {
    const resources = Array.isArray(resourceInventoryData)
      ? resourceInventoryData
      : [];

    const allocations = Array.isArray(allocationHistory)
      ? allocationHistory
      : [];

    const missions = Array.isArray(operationalMissions)
      ? operationalMissions
      : [];

    const utilization = Array.isArray(resourceUtilizationData)
      ? resourceUtilizationData
      : [];

    const resourceById = new Map();
    resources.forEach((resource) => {
      const id = Number(resource?.id);
      if (Number.isInteger(id) && id > 0) {
        resourceById.set(id, resource);
      }
    });

    const resolveAllocationCategory = (item) => {
      const directCategory = String(
        item?.category ||
        item?.resource_category ||
        ""
      ).trim().toLowerCase();

      if (directCategory) return directCategory;

      const resource = resourceById.get(Number(item?.resource_id));
      return String(
        resource?.category ||
        resource?.resource_type ||
        ""
      ).trim().toLowerCase();
    };

    const allocationTotals = new Map();
    allocations.forEach((item) => {
      const category = resolveAllocationCategory(item);
      if (!category) return;

      const quantity = Number(
        item?.allocated_quantity ??
        item?.quantity ??
        0
      );

      allocationTotals.set(
        category,
        (allocationTotals.get(category) || 0) +
        (Number.isFinite(quantity) ? quantity : 0)
      );
    });

    const deliveredAllocationIds = new Set();

    missions.forEach((mission) => {
      const status = String(
        mission?.status || ""
      ).trim().toLowerCase();

      if (
        status !== "completed" &&
        status !== "delivered"
      ) {
        return;
      }

      const linkedIds =
        missionAllocationLinksByMissionId[
        String(mission?.id)
        ] || [];

      linkedIds.forEach((id) => {
        const numericId = Number(id);
        if (Number.isInteger(numericId) && numericId > 0) {
          deliveredAllocationIds.add(numericId);
        }
      });
    });

    const deliveredByCategory = new Map();

    allocations.forEach((item) => {
      const allocationId = Number(
        item?.id ??
        item?.allocation_id ??
        NaN
      );

      if (
        !Number.isInteger(allocationId) ||
        !deliveredAllocationIds.has(allocationId)
      ) {
        return;
      }

      const category = resolveAllocationCategory(item);
      if (!category) return;

      const quantity = Number(
        item?.allocated_quantity ??
        item?.quantity ??
        0
      );

      deliveredByCategory.set(
        category,
        (deliveredByCategory.get(category) || 0) +
        (Number.isFinite(quantity) ? quantity : 0)
      );
    });

    const inventoryByCategory = new Map();

    resources.forEach((resource) => {
      const category = String(
        resource?.category ||
        resource?.resource_type ||
        ""
      ).trim().toLowerCase();

      if (!category) return;

      const existing = inventoryByCategory.get(category) || {
        total: 0,
        available: 0,
        deployed: 0,
      };

      existing.total += Number(resource?.quantity_total || 0);
      existing.available += Number(resource?.quantity_available || 0);
      existing.deployed += Number(resource?.quantity_deployed || 0);

      inventoryByCategory.set(category, existing);
    });

    const categories = new Set([
      ...inventoryByCategory.keys(),
      ...allocationTotals.keys(),
      ...utilization.map((item) =>
        String(item?.category || "").trim().toLowerCase()
      ).filter(Boolean),
    ]);

    return Array.from(categories)
      .map((category) => {
        const inventory =
          inventoryByCategory.get(category) || {
            total: 0,
            available: 0,
            deployed: 0,
          };

        const utilizationRecord =
          utilization.find(
            (item) =>
              String(item?.category || "")
                .trim()
                .toLowerCase() === category
          );

        const allocated = allocationTotals.get(category) || 0;
        const delivered = deliveredByCategory.has(category)
          ? deliveredByCategory.get(category)
          : Number(inventory.deployed || 0);
        const remaining = Math.max(
          Number(inventory.available || 0) -
          Number(inventory.deployed || 0),
          0
        );

        const utilizationPct = Number(
          utilizationRecord?.utilization_pct
        );

        return {
          category,
          total: Number(inventory.total || 0),
          available: Number(inventory.available || 0),
          allocated,
          dispatched: Number(inventory.deployed || 0),
          delivered,
          remaining,
          utilizationPct: Number.isFinite(utilizationPct)
            ? utilizationPct
            : inventory.total > 0
              ? (inventory.deployed / inventory.total) * 100
              : 0,
          status:
            utilizationRecord?.status ||
            "healthy",
        };
      })
      .sort((a, b) =>
        a.category.localeCompare(b.category)
      );
  }, [
    resourceInventoryData,
    allocationHistory,
    operationalMissions,
    resourceUtilizationData,
    missionAllocationLinksByMissionId,
  ]);

  const resourceUtilizationTotals = useMemo(() => {
    return resourceUtilizationAnalytics.reduce(
      (totals, item) => ({
        total: totals.total + item.total,
        available: totals.available + item.available,
        allocated: totals.allocated + item.allocated,
        dispatched: totals.dispatched + item.dispatched,
        delivered: totals.delivered + item.delivered,
        remaining: totals.remaining + item.remaining,
      }),
      {
        total: 0,
        available: 0,
        allocated: 0,
        dispatched: 0,
        delivered: 0,
        remaining: 0,
      }
    );
  }, [resourceUtilizationAnalytics]);

  /* ============================================================
     ZONE-WISE OPERATIONAL ANALYTICS Read-only aggregation from existing zone, allocation, mission and AI demand forecast records.
     ============================================================ */
  const zoneWiseOperationalAnalytics = useMemo(() => {
    const missions = Array.isArray(operationalMissions)
      ? operationalMissions
      : [];

    const allocations = Array.isArray(allocationHistory)
      ? allocationHistory
      : [];

    const getStatusPriority = (status) => {
      const normalized = String(status || "").toLowerCase();

      if (normalized === "failed") return 6;
      if (normalized === "delayed") return 5;
      if (normalized === "in_transit") return 4;
      if (normalized === "dispatched") return 3;
      if (normalized === "delivered" || normalized === "completed") return 2;
      if (normalized === "planned" || normalized === "allocated") return 1;

      return 0;
    };

    return zones.map((zone) => {
      const zoneId = String(zone?.id);

      const zoneAllocations = allocations.filter(
        (item) =>
          String(item?.zone_id ?? item?.zoneId ?? "") === zoneId
      );

      const zoneMissions = missions.filter(
        (item) => String(item?.zone_id ?? "") === zoneId
      );

      const allocatedResources = zoneAllocations.reduce(
        (total, item) =>
          total +
          Number(
            item?.allocated_quantity ??
            item?.quantity ??
            0
          ),
        0
      );

      const deliveredMissionStatuses = new Set([
        "delivered",
        "completed",
      ]);

      const deliveredAllocationIds = new Set();

      zoneMissions.forEach((missionItem) => {
        const status = String(
          missionItem?.status || ""
        ).trim().toLowerCase();

        if (!deliveredMissionStatuses.has(status)) {
          return;
        }

        const linkedAllocationIds =
          missionAllocationLinksByMissionId[
          String(missionItem?.id)
          ] || [];

        linkedAllocationIds.forEach((allocationId) => {
          const numericId = Number(allocationId);

          if (
            Number.isInteger(numericId) &&
            numericId > 0
          ) {
            deliveredAllocationIds.add(numericId);
          }
        });
      });

      const deliveredAllocationRecords =
        zoneAllocations.filter((allocationItem) => {
          const allocationId = getAllocationId(
            allocationItem
          );

          return (
            allocationId !== null &&
            deliveredAllocationIds.has(allocationId)
          );
        });

      const linkedDeliveredQuantity =
        deliveredAllocationRecords.reduce(
          (total, allocationItem) =>
            total +
            Number(
              allocationItem?.allocated_quantity ??
              allocationItem?.quantity ??
              0
            ),
          0
        );

      const explicitDeliveredQuantityValues =
        zoneMissions
          .filter((item) =>
            deliveredMissionStatuses.has(
              String(item?.status || "")
                .trim()
                .toLowerCase()
            )
          )
          .map((item) => {
            const value =
              item?.delivered_quantity ??
              item?.resources_delivered ??
              null;

            const numericValue = Number(value);

            return Number.isFinite(numericValue)
              ? numericValue
              : null;
          })
          .filter((value) => value !== null);

      const deliveredResources =
        deliveredAllocationRecords.length > 0
          ? linkedDeliveredQuantity
          : explicitDeliveredQuantityValues.length > 0
            ? explicitDeliveredQuantityValues.reduce(
              (total, value) => total + value,
              0
            )
            : null;

      const forecast =
        zoneDemandForecasts[String(zone?.id)] ||
        zoneDemandForecasts[String(zone?.zone_id)] ||
        null;

      const predictedDemandValue = Number(
        forecast?.totalDemand ??
        zone?.predicted_demand ??
        zone?.demand ??
        NaN
      );

      const predictedDemand = Number.isFinite(predictedDemandValue)
        ? predictedDemandValue
        : null;

      let coverageAchieved = null;

      if (
        predictedDemand !== null &&
        predictedDemand > 0 &&
        deliveredResources !== null
      ) {
        coverageAchieved = Math.min(
          (deliveredResources / predictedDemand) * 100,
          100
        );
      } else if (zoneMissions.length > 0) {
        const deliveredMissionExists = zoneMissions.some((item) => {
          const status = String(item?.status || "").toLowerCase();

          return status === "delivered" || status === "completed";
        });

        coverageAchieved = deliveredMissionExists ? 100 : 0;
      }

      const sortedMissions = [...zoneMissions].sort(
        (a, b) =>
          getStatusPriority(b?.status) -
          getStatusPriority(a?.status)
      );

      const currentMissionStatus =
        sortedMissions.length > 0
          ? String(sortedMissions[0]?.status || "UNKNOWN")
            .replaceAll("_", " ")
            .toUpperCase()
          : "NO MISSION";

      const assistanceValues = zoneMissions
        .map((item) => {
          const value = Number(
            item?.assistance_delivered ?? NaN
          );

          return Number.isFinite(value) ? value : null;
        })
        .filter((value) => value !== null);

      const assistanceDelivered =
        assistanceValues.length > 0
          ? assistanceValues.reduce(
            (total, value) => total + value,
            0
          )
          : null;

      return {
        zoneId,
        zoneName:
          zone?.name ||
          zone?.zone_name ||
          `Zone ${zone?.id}`,
        disasterType:
          zone?.disaster_type ??
          zone?.disaster ??
          zone?.type ??
          null,
        priority:
          zone?.risk_level ??
          zone?.risk ??
          zone?.severity ??
          null,
        predictedDemand,
        allocatedResources,
        deliveredResources,
        coverageAchieved,
        missionCount: zoneMissions.length,
        missionStatus: currentMissionStatus,
        affectedPopulation: Number(zone?.population_affected ?? 0),
        assistanceDelivered,
      };
    });
  }, [
    zones,
    allocationHistory,
    operationalMissions,
    missionAllocationLinksByMissionId,
    zoneDemandForecasts,
  ]);

  // The dispatch endpoint already stores these values on the route object.
  // Use dispatchResult first and route as a safe fallback so the card never
  // shows NOT CHECKED while valid dispatch data is already on screen.
  const transportRequiredUnits =
    dispatchResult?.transport_required_units ??
    route?.transport_required_units ??
    confirmedAllocations.reduce(
      (total, item) =>
        total +
        Number(
          item?.allocated_quantity ??
          item?.quantity ??
          0
        ),
      0
    );

  const vehiclesRequired =
    dispatchResult?.vehicles_required ??
    route?.vehicles_required ??
    null;

  const transportCapacityStatus =
    dispatchResult?.transport_capacity_status ??
    route?.transport_capacity_status ??
    null;

  const transportDispatchStatus =
    dispatchResult?.transport_dispatch_status ??
    route?.transport_dispatch_status ??
    dispatchResult?.transport_dispatch ??
    route?.transport_dispatch ??
    null;

  const transportFeasible =
    typeof dispatchResult?.transport_feasible === "boolean"
      ? dispatchResult.transport_feasible
      : typeof route?.transport_feasible === "boolean"
        ? route.transport_feasible
        : false;

  const availableVehicleCount =
    dispatchResult?.available_vehicle_count ??
    route?.available_vehicle_count ??
    0;

  const availableVehicleCapacity =
    dispatchResult?.available_vehicle_capacity_units ??
    route?.available_vehicle_capacity_units ??
    0;

  const vehicleAvailable =
    dispatchResult?.vehicle_available ??
    route?.vehicle_available ??
    false;

  const dispatchStatus =
    dispatchResult?.dispatch_status ??
    route?.dispatch_status ??
    (transportFeasible ? "DISPATCH_READY" : "NOT_READY");

  const selectedDispatchDepot =
    dispatchResult?.selected_depot ??
    (route
      ? {
        depot_name: route.depot_name,
        name: route.depot_name,
        vehicle_fleet: route.vehicle_fleet,
      }
      : null);

  const depotChanged =
    dispatchResult?.depot_changed ??
    route?.depot_changed ??
    false;

  const feasibleCandidates =
    dispatchResult?.feasible_candidates ??
    route?.feasible_candidates ??
    null;

  const dispatchSelectionReason =
    dispatchResult?.selection_reason ??
    route?.selection_reason ??
    null;

  const allocationDataModified =
    dispatchResult?.allocation_data_modified ??
    route?.allocation_data_modified ??
    false;

  const dispatchDecisionMessage = useMemo(() => {
    if (!dispatchResult) {
      return null;
    }

    if (allocationDataModified) {
      return "Dispatch blocked: Confirmed allocation data was reported as modified. Investigate before dispatch.";
    }

    if (route?.feasible === false || dispatchResult?.feasible === false) {
      return "Dispatch blocked: no feasible road route is currently available for the selected zone.";
    }

    if (transportFeasible === false) {
      const required = formatNumber(transportRequiredUnits);
      const capacity = formatNumber(availableVehicleCapacity);
      const requiredVehicles =
        vehiclesRequired == null ? "the required number of" : formatNumber(vehiclesRequired);
      const availableVehicles = formatNumber(availableVehicleCount);

      return `Route is feasible, but transport capacity is insufficient: ${required} units required vs ${capacity} units available. ${requiredVehicles} vehicles required vs ${availableVehicles} available. Dispatch is NOT READY.`;
    }

    if (transportFeasible === true) {
      if (depotChanged) {
        return "The nearest depot was not feasible, so the best feasible alternative depot and road route were selected. Transport capacity is available and dispatch is READY.";
      }

      return "The selected road route and vehicle capacity are feasible for the exact confirmed allocation. Dispatch is READY.";
    }

    return dispatchSelectionReason || "Transport validation is pending.";
  }, [
    dispatchResult,
    allocationDataModified,
    route?.feasible,
    transportFeasible,
    transportRequiredUnits,
    availableVehicleCapacity,
    vehiclesRequired,
    availableVehicleCount,
    depotChanged,
    dispatchSelectionReason,
  ]);


  const vehicleFleet =
    dispatchResult?.vehicle_fleet ??
    selectedDispatchDepot?.vehicle_fleet ??
    route?.vehicle_fleet ??
    null;

  // Vehicle selection: the backend returns the exact vehicles
  // selected for the confirmed allocation. Keep this read-only.
  const selectedVehicles = Array.isArray(
    dispatchResult?.selected_vehicles
  )
    ? dispatchResult.selected_vehicles
    : Array.isArray(selectedDispatchDepot?.selected_vehicles)
      ? selectedDispatchDepot.selected_vehicles
      : Array.isArray(route?.selected_vehicles)
        ? route.selected_vehicles
        : [];

  // Map data prefers exact selected vehicles. When the dispatch response
  // contains only fleet inventory, use those fleet records as the map source.
  // This keeps the map read-only while still making the vehicle layer useful.
  const mapVehicles = useMemo(() => {
    if (selectedVehicles.length > 0) {
      return selectedVehicles;
    }

    const fleetVehicles = Array.isArray(vehicleFleet?.vehicles)
      ? vehicleFleet.vehicles
      : [];

    return fleetVehicles.map((vehicle) => ({
      ...vehicle,
      quantity_used:
        vehicle?.quantity_used ??
        vehicle?.available_quantity ??
        vehicle?.quantity ??
        1,
    }));
  }, [selectedVehicles, vehicleFleet]);

  const mapVehicleCount = useMemo(
    () =>
      mapVehicles.reduce(
        (total, vehicle) =>
          total +
          Number(
            vehicle?.quantity_used ??
            vehicle?.available_quantity ??
            vehicle?.quantity ??
            1
          ),
        0
      ),
    [mapVehicles]
  );

  const vehicleSelectionFeasible =
    typeof dispatchResult?.vehicle_selection_feasible === "boolean"
      ? dispatchResult.vehicle_selection_feasible
      : typeof selectedDispatchDepot?.vehicle_selection_feasible === "boolean"
        ? selectedDispatchDepot.vehicle_selection_feasible
        : typeof route?.vehicle_selection_feasible === "boolean"
          ? route.vehicle_selection_feasible
          : selectedVehicles.length > 0 &&
          (vehiclesRequired == null ||
            selectedVehicles.reduce(
              (total, vehicle) =>
                total + Number(vehicle?.quantity_used ?? 0),
              0
            ) >= Number(vehiclesRequired));

  const totalSelectedVehicleUnits = selectedVehicles.reduce(
    (total, vehicle) =>
      total + Number(vehicle?.quantity_used ?? 0),
    0
  );

  const totalAllocatedQuantity = confirmedAllocations.reduce(
    (total, item) =>
      total +
      Number(
        item?.allocated_quantity ??
        item?.quantity ??
        0
      ),
    0
  );

  /*
   * Mission Control vehicle options
   *
   * The existing /api/road-accessibility/dispatch-route response evaluates
   * every active depot and returns each depot's read-only vehicle_fleet.
   * Use those existing fleet records to populate the dropdown instead of
   * limiting the UI to selected_vehicles (which is only the capacity
   * selection made by the backend).
   *
   * This is frontend-only: no vehicle, depot, allocation, or mission record
   * is created, updated, deleted, or reset here.
   *
   * The National/rapid-response reusable vehicle is allowed to remain in
   * the option list even when it is already represented by an existing
   * mission record. No "COMMON" or reusable label is exposed in the UI.
   */
  const dispatchVehicles = useMemo(() => {
    const byId = new Map();

    const addVehicle = (vehicle, fallbackQuantity = 1) => {
      const vehicleId =
        vehicle?.vehicle_id ??
        vehicle?.id ??
        null;

      if (vehicleId == null) {
        return;
      }

      const normalized = {
        ...vehicle,
        vehicle_id: vehicleId,
        quantity_used:
          Number(
            vehicle?.quantity_used ??
            vehicle?.selected_quantity ??
            vehicle?.available_quantity ??
            vehicle?.quantity ??
            fallbackQuantity
          ) || 1,
      };

      const key = String(vehicleId);
      const existing = byId.get(key);

      if (!existing) {
        byId.set(key, normalized);
        return;
      }

      // Prefer the richer existing record, while preserving a usable
      // quantity from whichever read-only source contains it.
      byId.set(key, {
        ...existing,
        ...normalized,
        vehicle_code:
          existing.vehicle_code ||
          normalized.vehicle_code,
        vehicle_type:
          existing.vehicle_type ||
          normalized.vehicle_type,
        capacity_units:
          existing.capacity_units ??
          normalized.capacity_units,
        quantity_used:
          Number(existing.quantity_used) > 0
            ? existing.quantity_used
            : normalized.quantity_used,
      });
    };

    // Every active-depot candidate contains a read-only vehicle_fleet.
    const candidates = Array.isArray(dispatchResult?.candidates)
      ? dispatchResult.candidates
      : [];

    candidates.forEach((candidate) => {
      const fleetVehicles =
        Array.isArray(candidate?.vehicle_fleet?.vehicles)
          ? candidate.vehicle_fleet.vehicles
          : [];

      fleetVehicles.forEach((vehicle) =>
        addVehicle(
          vehicle,
          vehicle?.available_quantity ?? 1
        )
      );
    });

    // Also include the selected-depot fleet as a direct fallback.
    const selectedFleetVehicles =
      Array.isArray(vehicleFleet?.vehicles)
        ? vehicleFleet.vehicles
        : [];

    selectedFleetVehicles.forEach((vehicle) =>
      addVehicle(
        vehicle,
        vehicle?.available_quantity ?? 1
      )
    );

    // Preserve the backend's exact selected vehicle even if the fleet
    // representation is unavailable in a cached/older response.
    selectedVehicles.forEach((vehicle) =>
      addVehicle(
        vehicle,
        vehicle?.quantity_used ?? 1
      )
    );

    return Array.from(byId.values()).sort((a, b) => {
      const codeA = String(a?.vehicle_code || "").toLowerCase();
      const codeB = String(b?.vehicle_code || "").toLowerCase();
      return codeA.localeCompare(codeB);
    });
  }, [
    dispatchResult,
    vehicleFleet,
    selectedVehicles,
  ]);

  /*
   * Mission team availability is zone-specific.
   *
   * The selected disaster zone determines which field team(s) can be
   * assigned. Prefer the team's explicit state/region/city/zone fields;
   * when those fields are not present, infer the state from the existing
   * team name/code/location text. The existing zone-team relationship is
   * also accepted as a fallback.
   *
   * This only filters the already-loaded teams on the frontend. It does
   * not create, delete, or modify team/zone records.
   */
  const normalizeLocationText = (value) =>
    String(value ?? "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();

  const stateAliases = {
    "andhra pradesh": ["andhra pradesh", "andhra", "ap"],
    "arunachal pradesh": ["arunachal pradesh", "arunachal"],
    "assam": ["assam"],
    "bihar": ["bihar"],
    "chhattisgarh": ["chhattisgarh"],
    "goa": ["goa"],
    "gujarat": ["gujarat"],
    "haryana": ["haryana"],
    "himachal pradesh": ["himachal pradesh", "himachal"],
    "jharkhand": ["jharkhand"],
    "karnataka": ["karnataka"],
    "kerala": ["kerala"],
    "madhya pradesh": ["madhya pradesh", "madhya"],
    "maharashtra": ["maharashtra"],
    "manipur": ["manipur"],
    "meghalaya": ["meghalaya"],
    "mizoram": ["mizoram"],
    "nagaland": ["nagaland"],
    "odisha": ["odisha", "orissa"],
    "punjab": ["punjab"],
    "rajasthan": ["rajasthan"],
    "sikkim": ["sikkim"],
    "tamil nadu": ["tamil nadu", "tamilnadu", "tn"],
    "telangana": ["telangana", "ts"],
    "tripura": ["tripura"],
    "uttar pradesh": ["uttar pradesh", "up"],
    "uttarakhand": ["uttarakhand", "uttaranchal"],
    "west bengal": ["west bengal", "bengal"],
    "delhi": ["delhi", "nct delhi"],
  };

  const cityToState = {
    chennai: "tamil nadu",
    coimbatore: "tamil nadu",
    madurai: "tamil nadu",
    salem: "tamil nadu",
    trichy: "tamil nadu",
    tiruchirappalli: "tamil nadu",
    vizag: "andhra pradesh",
    visakhapatnam: "andhra pradesh",
    vijayawada: "andhra pradesh",
    tirupati: "andhra pradesh",
    ahmedabad: "gujarat",
    surat: "gujarat",
    vadodara: "gujarat",
    rajkot: "gujarat",
    bhubaneswar: "odisha",
    cuttack: "odisha",
    kolkata: "west bengal",
    bengaluru: "karnataka",
    bangalore: "karnataka",
    hyderabad: "telangana",
    mumbai: "maharashtra",
    pune: "maharashtra",
    jaipur: "rajasthan",
    delhi: "delhi",
  };

  const getTeamLocationText = (team) =>
    [
      team?.state,
      team?.state_name,
      team?.region,
      team?.region_name,
      team?.city,
      team?.location,
      team?.location_txt,
      team?.zone_name,
      team?.zone,
      team?.team_state,
      team?.team_region,
      team?.team_city,
      team?.team_location,
    ]
      .filter((value) => value != null && String(value).trim())
      .map(normalizeLocationText)
      .join(" ");

  const getTeamSearchText = (team) =>
    [
      getTeamLocationText(team),
      team?.name,
      team?.team_name,
      team?.team_code,
    ]
      .filter((value) => value != null && String(value).trim())
      .map(normalizeLocationText)
      .join(" ");

  const getZoneSearchText = (zone) =>
    [
      zone?.state,
      zone?.state_name,
      zone?.region,
      zone?.region_name,
      zone?.city,
      zone?.district,
      zone?.location,
      zone?.zone_name,
      zone?.name,
      zone?.disaster_name,
    ]
      .filter((value) => value != null && String(value).trim())
      .map(normalizeLocationText)
      .join(" ");

  const resolveStateFromText = (text) => {
    const normalized = normalizeLocationText(text);

    if (!normalized) {
      return "";
    }

    for (const [state, aliases] of Object.entries(stateAliases)) {
      if (
        aliases.some((alias) => {
          const normalizedAlias = normalizeLocationText(alias);
          return (
            normalized === normalizedAlias ||
            normalized.includes(` ${normalizedAlias} `) ||
            normalized.startsWith(`${normalizedAlias} `) ||
            normalized.endsWith(` ${normalizedAlias}`)
          );
        })
      ) {
        return state;
      }
    }

    for (const [city, state] of Object.entries(cityToState)) {
      if (
        normalized === city ||
        normalized.includes(` ${city} `) ||
        normalized.startsWith(`${city} `) ||
        normalized.endsWith(` ${city}`)
      ) {
        return state;
      }
    }

    return "";
  };

  const selectedZoneState = resolveStateFromText(
    getZoneSearchText(selectedZone)
  );

  /*
   * TEAM SELECTION RULE
   *
   * For every selected disaster zone, the Mission Control dropdown must
   * contain ONLY:
   *
   *   1. One team belonging to the selected zone/state
   *   2. One National Team that is common to every zone
   *
   * The National Team is intentionally reusable across zones. A National
   * Team already assigned to one zone must still remain selectable for
   * another zone.
   *
   * This is frontend filtering only. Existing team/zone/mission records are
   * not created, deleted, reset, or modified by this logic.
   */
  const isNationalTeam = (team) => {
    if (!team) {
      return false;
    }

    if (
      team?.is_national === true ||
      team?.isNational === true ||
      team?.national === true
    ) {
      return true;
    }

    const explicitScope = [
      team?.team_type,
      team?.type,
      team?.category,
      team?.classification,
      team?.scope,
      team?.deployment_scope,
      team?.coverage_scope,
      team?.level,
      team?.organization_type,
    ]
      .filter((value) => value != null && String(value).trim())
      .map(normalizeLocationText)
      .join(" ");

    const teamText = getTeamSearchText(team);

    return (
      explicitScope.includes("national") ||
      /\bnational\s+team\b/.test(teamText) ||
      /\bnational\s+response\s+team\b/.test(teamText) ||
      /\bnational\s+rapid\s+response\s+team\b/.test(teamText) ||
      /\bpan\s+india\b/.test(teamText) ||
      /\ball\s+india\b/.test(teamText)
    );
  };

  const getTeamId = (team) =>
    String(team?.id ?? team?.team_id ?? "");

  const getTeamDisplayName = (team) =>
    team?.name ||
    team?.team_name ||
    team?.team_code ||
    `Team ${team?.id ?? team?.team_id ?? ""}`;

  // Preserve the backend's existing team name exactly.
  // National/rapid-response status is determined by isNationalTeam()
  // and must never rewrite the visible team name.
  const getMissionTeamDisplayName = (team) =>
    getTeamDisplayName(team);

  const zoneAssignedTeamIds = new Set(
    (Array.isArray(zoneTeams) ? zoneTeams : [])
      .map((team) => team?.id ?? team?.team_id)
      .filter((teamId) => teamId != null)
      .map((teamId) => String(teamId))
  );

  const activeMissionStatuses = new Set([
    "planned",
    "dispatched",
    "in_progress",
    "in transit",
    "in_transit",
  ]);

  const assignedTeamIds = new Set(
    (Array.isArray(operationalMissions) ? operationalMissions : [])
      .filter((item) => {
        const status = String(item?.status || "")
          .trim()
          .toLowerCase()
          .replaceAll("-", "_")
          .replace(/\s+/g, "_");

        return activeMissionStatuses.has(status);
      })
      .map((item) => item?.team_id ?? item?.teamId)
      .filter((teamId) => teamId != null)
      .map((teamId) => String(teamId))
  );

  const currentMissionTeamId =
    mission?.team_id != null
      ? String(mission.team_id)
      : "";

  const getTeamStatus = (team) =>
    String(team?.status || "")
      .trim()
      .toLowerCase()
      .replaceAll("-", "_")
      .replace(/\s+/g, "_");

  const isOperationallySelectable = (team) =>
    ![
      "offline",
      "inactive",
      "unavailable",
    ].includes(getTeamStatus(team));

  const isRegularTeamSelectable = (team) =>
    isOperationallySelectable(team) ||
    zoneAssignedTeamIds.has(getTeamId(team));

  /*
   * Find the zone-specific team first.
   *
   * State is authoritative when it can be resolved. Direct zone/location
   * matching is used only when the zone state cannot be resolved.
   */
  const zoneTeamCandidates = teams
    .filter((team) => {
      if (isNationalTeam(team)) {
        return false;
      }

      if (!isRegularTeamSelectable(team)) {
        return false;
      }

      const teamId = getTeamId(team);
      const teamLocationText = getTeamLocationText(team);
      const teamSearchText = getTeamSearchText(team);
      const teamState = resolveStateFromText(
        teamLocationText || teamSearchText
      );

      const zoneText = getZoneSearchText(selectedZone);

      const sameState =
        Boolean(selectedZoneState) &&
        Boolean(teamState) &&
        selectedZoneState === teamState;

      const sameZoneText =
        !selectedZoneState &&
        Boolean(zoneText) &&
        Boolean(teamLocationText) &&
        (
          teamLocationText.includes(zoneText) ||
          zoneText.includes(teamLocationText)
        );

      const explicitlyAssignedToSelectedZone =
        zoneAssignedTeamIds.has(teamId);

      const assignedToAnotherMission =
        assignedTeamIds.has(teamId) &&
        teamId !== currentMissionTeamId;

      /*
       * A regular state/zone team still follows the normal active-mission
       * availability rule. The reusable National Team is handled separately
       * below and is intentionally exempt from this restriction.
       */
      if (assignedToAnotherMission) {
        return false;
      }

      return (
        sameState ||
        sameZoneText ||
        explicitlyAssignedToSelectedZone
      );
    })
    .sort((a, b) => {
      const aId = getTeamId(a);
      const bId = getTeamId(b);

      const aAssigned = zoneAssignedTeamIds.has(aId);
      const bAssigned = zoneAssignedTeamIds.has(bId);

      if (aAssigned !== bAssigned) {
        return aAssigned ? -1 : 1;
      }

      const aStateMatch =
        Boolean(selectedZoneState) &&
        resolveStateFromText(
          getTeamLocationText(a) || getTeamSearchText(a)
        ) === selectedZoneState;

      const bStateMatch =
        Boolean(selectedZoneState) &&
        resolveStateFromText(
          getTeamLocationText(b) || getTeamSearchText(b)
        ) === selectedZoneState;

      if (aStateMatch !== bStateMatch) {
        return aStateMatch ? -1 : 1;
      }

      return getTeamDisplayName(a).localeCompare(
        getTeamDisplayName(b)
      );
    });

  /*
   * Exactly ONE zone-specific team is exposed.
   *
   * If several teams belong to the same state, keep the strongest existing
   * match only. This prevents the dropdown from becoming a global team list.
   */
  const zoneSpecificTeam =
    zoneTeamCandidates.length > 0
      ? zoneTeamCandidates[0]
      : null;

  /*
   * Exactly ONE National Team is exposed.
   *
   * National Teams are common resources: they are NOT removed because they
   * are already assigned to another zone/mission. Only clearly unusable
   * states such as offline/inactive/unavailable are excluded.
   */
  const nationalTeamCandidates = teams
    .filter((team) => isNationalTeam(team))
    .filter((team) => isOperationallySelectable(team))
    .sort((a, b) =>
      getTeamDisplayName(a).localeCompare(getTeamDisplayName(b))
    );

  /*
   * The current backend seed data does not expose an explicit
   * is_national/team_type field. It does, however, contain the existing
   * zone-independent "NDRF Standby Reserve Team" with zone_id = null.
   * Treat that existing record as the common National Team when no explicit
   * National Team record is present. No new team record is created here.
   */
  const fallbackNationalTeamCandidates = teams
    .filter((team) => !isNationalTeam(team))
    .filter((team) => isOperationallySelectable(team))
    .filter((team) => team?.zone_id == null)
    .sort((a, b) => {
      const aIsReserve = /ndr[f]?[\s-]*standby|standby[\s-]*reserve/i.test(
        getTeamDisplayName(a)
      );
      const bIsReserve = /ndr[f]?[\s-]*standby|standby[\s-]*reserve/i.test(
        getTeamDisplayName(b)
      );

      if (aIsReserve !== bIsReserve) {
        return aIsReserve ? -1 : 1;
      }

      return getTeamDisplayName(a).localeCompare(
        getTeamDisplayName(b)
      );
    });

  const nationalTeam =
    nationalTeamCandidates[0] ||
    fallbackNationalTeamCandidates[0] ||
    null;

  /*
   * Final dropdown list: maximum two teams only.
   * Order is always:
   *   1. Selected zone/state team
   *   2. National Team
   */
  const availableMissionTeams = [
    zoneSpecificTeam,
    nationalTeam,
  ].filter(Boolean);

  /*
   * If the current mission already has a valid team, preserve it.
   * Otherwise, when only one option exists, preselect that option.
   *
   * This does NOT automatically assign anything to the backend.
   */
  useEffect(() => {
    if (!mission) {
      setMissionTeamId("");
      return;
    }

    const currentTeamStillAvailable = availableMissionTeams.some(
      (team) =>
        getTeamId(team) === String(missionTeamId)
    );

    if (currentTeamStillAvailable) {
      return;
    }

    if (mission?.team_id != null) {
      const assignedCurrentTeam = availableMissionTeams.find(
        (team) =>
          getTeamId(team) === String(mission.team_id)
      );

      if (assignedCurrentTeam) {
        setMissionTeamId(String(mission.team_id));
        return;
      }
    }

    if (availableMissionTeams.length === 1) {
      setMissionTeamId(
        getTeamId(availableMissionTeams[0])
      );
      return;
    }

    setMissionTeamId("");
  }, [mission, missionTeamId, availableMissionTeams]);

  const aiPriorityLevel =
    mission?.ai_priority_level ||
    mission?.priority_level ||
    selectedZone?.risk_level ||
    selectedZone?.risk ||
    selectedZone?.severity ||
    "medium";

  const aiPriorityScore =
    mission?.ai_priority_score ??
    null;

  const priorityOptions = [
    { value: "high", label: "HIGH", score: 80 },
    { value: "medium", label: "MEDIUM", score: 60 },
    { value: "low", label: "LOW", score: 30 },
  ];

  const getMissionResponse = async (url, options = {}) => {
    const response = await fetch(url, {
      ...options,
      headers: {
        Accept: "application/json",
        ...(options.body
          ? { "Content-Type": "application/json" }
          : {}),
        ...(options.headers || {}),
      },
    });

    const rawText = await response.text();
    let data = null;

    if (rawText.trim()) {
      try {
        data = JSON.parse(rawText);
      } catch {
        throw new Error(
          `Mission API returned invalid JSON (HTTP ${response.status}).`
        );
      }
    }

    if (!response.ok) {
      const detail =
        data?.detail ||
        data?.error ||
        `Mission API request failed (HTTP ${response.status}).`;
      throw new Error(
        Array.isArray(detail)
          ? detail.map((item) => item?.msg || String(item)).join(" • ")
          : String(detail)
      );
    }

    return data;
  };

  const refreshMission = async (missionId) => {
    const data = await getMissionResponse(
      `${API_BASE_URL}/api/missions/${missionId}`
    );
    setMission(data);
    return data;
  };

  const loadMissionAllocationLinks = async (missionList) => {
    const safeMissions = Array.isArray(missionList)
      ? missionList.filter((item) => item?.id != null)
      : [];

    if (safeMissions.length === 0) {
      return {};
    }

    const results = await Promise.allSettled(
      safeMissions.map(async (missionItem) => {
        const missionId = Number(missionItem.id);

        const detail = await getMissionResponse(
          `${API_BASE_URL}/api/missions/${missionId}`
        );

        const allocationIds = Array.isArray(detail?.allocations)
          ? detail.allocations
            .map(
              (allocation) =>
                allocation?.allocation_id ??
                allocation?.id ??
                null
            )
            .map(Number)
            .filter(
              (allocationId) =>
                Number.isInteger(allocationId) &&
                allocationId > 0
            )
          : [];

        return {
          missionId: String(missionId),
          allocationIds: Array.from(new Set(allocationIds)),
        };
      })
    );

    const nextLinks = {};

    results.forEach((result) => {
      if (result.status !== "fulfilled") {
        return;
      }

      nextLinks[result.value.missionId] =
        result.value.allocationIds;
    });

    return nextLinks;
  };


  const createMission = async () => {
    if (!selectedZoneId) {
      setMissionError("Select a disaster zone first.");
      return;
    }

    if (!confirmedAllocations.length) {
      setMissionError(
        "No confirmed allocation is available for this zone."
      );
      return;
    }

    if (!route) {
      setMissionError(
        "The existing Existing route is required before creating a mission."
      );
      return;
    }

    if (route.feasible === false) {
      setMissionError(
        "Mission creation is blocked because the existing route is not feasible."
      );
      return;
    }

    if (allocationDataModified) {
      setMissionError(
        "Mission creation is blocked because allocation integrity was reported as modified."
      );
      return;
    }

    setMissionLoading(true);
    setMissionError("");
    setMissionSuccess("");

    try {
      const payload = {
        zone_id: Number(selectedZoneId),
        priority_level: "medium",
        priority_score: 0,
        priority_override: false,
        selected_depot_id:
          route?.depot_id ??
          selectedDispatchDepot?.id ??
          selectedDispatchDepot?.depot_id ??
          null,
        status: "planned",
        allocation_ids: Array.from(
          new Set(
            confirmedAllocations
              .map(getAllocationId)
              .filter(
                (id) => id !== null
              )
          )
        ),
        vehicle_items: [],
      };

      if (!payload.allocation_ids.length) {
        throw new Error(
          "The confirmed allocation records do not contain valid allocation IDs. Expected the existing backend allocation_id."
        );
      }

      const data = await getMissionResponse(
        `${API_BASE_URL}/api/missions/`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );

      if (!data?.id) {
        throw new Error(
          "Mission was created but the backend did not return a mission ID."
        );
      }

      /*
       * Mission Control consumes the existing routing decision.
       * The mission route endpoint stores the selected depot, distance,
       * and duration on the mission so the dispatch validator can verify
       * the route without changing confirmed allocation quantities.
       */
      const routeResult = await getMissionResponse(
        `${API_BASE_URL}/api/missions/${data.id}/dispatch-route`,
        {
          method: "POST",
          body: JSON.stringify({ incidents: [] }),
        }
      );

      if (routeResult?.mission_updated === false || routeResult?.route_feasible === false) {
        throw new Error(
          routeResult?.selection_reason ||
          "Mission was created, but the existing route is not dispatch-feasible."
        );
      }

      const refreshed = await refreshMission(data.id);

      setOverrideLevel(
        String(refreshed?.ai_priority_level || refreshed?.priority_level || "medium").toLowerCase()
      );
      setOverrideScore(
        String(refreshed?.ai_priority_score ?? refreshed?.priority_score ?? "")
      );
      setDispatchValidation(null);
      setTrackingData(null);

      setMissionSuccess(
        `${refreshed?.mission_code || `Mission ${refreshed?.id || ""}`} created and linked to the existing route.`
      );
    } catch (err) {
      setMissionError(
        err?.message || "Unable to create mission."
      );
    } finally {
      setMissionLoading(false);
    }
  };

  const overrideMissionPriority = async () => {
    if (!mission?.id) {
      setMissionError("Create a mission before applying a priority override.");
      return;
    }

    if (!overrideLevel) {
      setMissionError("Select a commander priority.");
      return;
    }

    if (!commanderName.trim()) {
      setMissionError("Commander name is required.");
      return;
    }

    setMissionLoading(true);
    setMissionError("");
    setMissionSuccess("");

    try {
      const data = await getMissionResponse(
        `${API_BASE_URL}/api/missions/${mission.id}/priority-override`,
        {
          method: "PUT",
          body: JSON.stringify({
            priority_level: overrideLevel,
            priority_score: Number(overrideScore || 0),
            commander_name: commanderName.trim(),
            override_reason: overrideReason.trim() || null,
            commander_authorized: true,
          }),
        }
      );

      setMission(data);
      setMissionSuccess("Commander priority override recorded successfully.");
    } catch (err) {
      setMissionError(
        err?.message || "Unable to override mission priority."
      );
    } finally {
      setMissionLoading(false);
    }
  };

  const assignMissionTeam = async () => {
    if (!mission?.id) {
      setMissionError("Create a mission first.");
      return;
    }

    if (!missionTeamId) {
      setMissionError("Select an available field team.");
      return;
    }

    /*
     * Guard against stale UI data.
     *
     * Regular zone teams cannot be assigned to another active mission.
     * The reusable National Team is the one intentional exception: it can
     * remain assigned/usable across multiple zones.
     */
    const selectedMissionTeam = availableMissionTeams.find(
      (team) => getTeamId(team) === String(missionTeamId)
    );

    const selectedTeamIsNational =
      isNationalTeam(selectedMissionTeam);

    const selectedTeamIsAssignedElsewhere =
      !selectedTeamIsNational &&
      assignedTeamIds.has(String(missionTeamId)) &&
      String(missionTeamId) !== currentMissionTeamId;

    if (selectedTeamIsAssignedElsewhere) {
      setMissionError(
        "This field team is already assigned to another active mission."
      );
      return;
    }

    setMissionLoading(true);
    setMissionError("");
    setMissionSuccess("");

    try {
      const data = await getMissionResponse(
        `${API_BASE_URL}/api/missions/${mission.id}/team?team_id=${Number(missionTeamId)}`,
        { method: "PUT" }
      );

      setMission(data);

      /*
       * Keep the read-only operational mission list in sync with the
       * successful assignment so the same team immediately becomes
       * unavailable for another mission in this page session.
       */
      setOperationalMissions((current) =>
        Array.isArray(current)
          ? current.map((item) =>
            String(item?.id) === String(mission.id)
              ? { ...item, ...data }
              : item
          )
          : current
      );

      setMissionSuccess("Field team assigned to the mission.");
    } catch (err) {
      setMissionError(
        err?.message || "Unable to assign field team."
      );
    } finally {
      setMissionLoading(false);
    }
  };

  const assignMissionVehicle = async () => {
    if (!mission?.id) {
      setMissionError("Create a mission first.");
      return;
    }

    const vehicle = dispatchVehicles.find(
      (item) => String(item.vehicle_id) === String(missionVehicleId)
    );

    if (!vehicle) {
      setMissionError(
        "Select a vehicle from the existing vehicle selection."
      );
      return;
    }

    setMissionLoading(true);
    setMissionError("");
    setMissionSuccess("");

    try {
      await getMissionResponse(
        `${API_BASE_URL}/api/missions/${mission.id}/vehicles`,
        {
          method: "POST",
          body: JSON.stringify({
            vehicle_id: Number(vehicle.vehicle_id),
            quantity: Number(vehicle.quantity_used ?? 1),
          }),
        }
      );

      await refreshMission(mission.id);
      setMissionSuccess("Existing selected vehicle assigned to the mission.");
    } catch (err) {
      setMissionError(
        err?.message || "Unable to assign vehicle."
      );
    } finally {
      setMissionLoading(false);
    }
  };

  const validateMission = async () => {
    if (!mission?.id) {
      setMissionError("Create a mission first.");
      return;
    }

    setMissionLoading(true);
    setMissionError("");
    setMissionSuccess("");

    try {
      const data = await getMissionResponse(
        `${API_BASE_URL}/api/missions/${mission.id}/dispatch-validation`
      );

      setDispatchValidation(data);

      if (data?.ready_for_dispatch) {
        setMissionSuccess("Mission passed all dispatch validation checks.");
      } else {
        setMissionError(
          data?.errors?.join(" • ") ||
          "Mission is not ready for dispatch."
        );
      }
    } catch (err) {
      setMissionError(
        err?.message || "Unable to validate mission."
      );
    } finally {
      setMissionLoading(false);
    }
  };

  const dispatchMission = async () => {
    if (!mission?.id || !dispatchValidation?.ready_for_dispatch) {
      setMissionError("Mission must pass validation before dispatch.");
      return;
    }

    setMissionLoading(true);
    setMissionError("");
    setMissionSuccess("");

    try {
      const result = await getMissionResponse(
        `${API_BASE_URL}/api/missions/${mission.id}/status`,
        {
          method: "PUT",
          body: JSON.stringify({ status: "dispatched" }),
        }
      );

      await refreshMission(mission.id);
      setMissionSuccess(
        `${mission?.mission_code || `Mission ${mission.id}`} dispatched successfully.`
      );

      if (result?.status) {
        await loadMissionTracking(mission.id);
      }
    } catch (err) {
      setMissionError(
        err?.message || "Unable to dispatch mission."
      );
    } finally {
      setMissionLoading(false);
    }
  };

  const updateMissionStatus = async (status) => {
    if (!mission?.id) {
      return;
    }

    setMissionLoading(true);
    setMissionError("");
    setMissionSuccess("");

    try {
      await getMissionResponse(
        `${API_BASE_URL}/api/missions/${mission.id}/status`,
        {
          method: "PUT",
          body: JSON.stringify({ status }),
        }
      );

      await refreshMission(mission.id);
      await loadMissionTracking(mission.id);

      setMissionSuccess(
        `Mission status updated to ${String(status).replaceAll("_", " ")}.`
      );
    } catch (err) {
      setMissionError(
        err?.message || "Unable to update mission status."
      );
    } finally {
      setMissionLoading(false);
    }
  };

  const loadMissionTracking = async (missionId) => {
    try {
      const data = await getMissionResponse(
        `${API_BASE_URL}/api/missions/${missionId}/tracking`
      );
      setTrackingData(data);
    } catch {
      setTrackingData(null);
    }
  };

  /* ============================================================
     LIVE MISSION / TEAM TRACKING REFRESH
     Reuses the existing mission and tracking APIs.
     ============================================================ */

  const loadMissionTeamTrackingData = async () => {
    const missionList = await getMissionResponse(
      `${API_BASE_URL}/api/missions/`
    );

    const safeMissions = Array.isArray(missionList)
      ? missionList
      : [];

    const trackingResults = await Promise.all(
      safeMissions
        .filter((item) => item?.id != null && item?.team_id != null)
        .map(async (item) => {
          try {
            const tracking = await getMissionResponse(
              `${API_BASE_URL}/api/missions/${item.id}/tracking`
            );

            return {
              teamId: Number(item.team_id),
              mission: item,
              tracking,
            };
          } catch {
            return {
              teamId: Number(item.team_id),
              mission: item,
              tracking: null,
            };
          }
        })
    );

    const trackingByTeam = {};

    trackingResults.forEach((entry) => {
      if (!Number.isFinite(entry.teamId)) {
        return;
      }

      const previous = trackingByTeam[entry.teamId];

      const previousUpdated =
        previous?.mission?.updated_at ||
        previous?.tracking?.team?.updated_at ||
        previous?.tracking?.updated_at ||
        "";

      const currentUpdated =
        entry?.mission?.updated_at ||
        entry?.tracking?.team?.updated_at ||
        entry?.tracking?.updated_at ||
        "";

      if (!previous || String(currentUpdated) >= String(previousUpdated)) {
        trackingByTeam[entry.teamId] = entry;
      }
    });

    return trackingByTeam;
  };


  /* ============================================================
     REAL-TIME OPERATIONAL DATA REFRESH
     Refreshes existing operational sources only. The selected
     route is deliberately not recalculated here.
     ============================================================ */

  const refreshOperationalData = async ({ manual = false } = {}) => {
    if (refreshInFlightRef.current) {
      return;
    }

    refreshInFlightRef.current = true;

    if (manual) {
      setRefreshingOperationalData(true);
    }

    const errors = [];

    try {
      const [
        zoneResult,
        teamResult,
        trackingResult,
        allocationResult,
        depotResult,
        missionResult,
        utilizationResult,
      ] = await Promise.allSettled([
        getZones(),
        getTeams(),
        loadMissionTeamTrackingData(),
        getAllocations(),
        getDepots(),
        getMissionResponse(`${API_BASE_URL}/api/missions/`),
        fetchJson(`${API_BASE_URL}/api/analytics/resource-utilization`),
      ]);

      if (zoneResult.status === "fulfilled") {
        const safeZones = Array.isArray(zoneResult.value)
          ? zoneResult.value
          : [];

        setZones(safeZones);

        setSelectedZoneId((currentId) => {
          if (
            currentId &&
            safeZones.some(
              (zone) => String(zone.id) === String(currentId)
            )
          ) {
            return String(currentId);
          }

          // Never auto-select another zone during a refresh.
          return "";
        });
      } else {
        errors.push(
          zoneResult.reason?.message ||
          "Unable to refresh zones."
        );
      }

      if (teamResult.status === "fulfilled") {
        setTeams(
          Array.isArray(teamResult.value)
            ? teamResult.value
            : []
        );
      } else {
        errors.push(
          teamResult.reason?.message ||
          "Unable to refresh field teams."
        );
      }

      if (trackingResult.status === "fulfilled") {
        setTeamTrackingById(trackingResult.value || {});
      } else {
        errors.push(
          trackingResult.reason?.message ||
          "Unable to refresh mission/team tracking."
        );
      }

      if (allocationResult.status === "fulfilled") {
        setAllocationHistory(
          Array.isArray(allocationResult.value)
            ? allocationResult.value
            : []
        );
      } else {
        errors.push(
          allocationResult.reason?.message ||
          "Unable to refresh allocation data."
        );
      }

      if (depotResult.status === "fulfilled") {
        setDepots(
          Array.isArray(depotResult.value)
            ? depotResult.value
            : []
        );
      } else {
        errors.push(
          depotResult.reason?.message ||
          "Unable to refresh depots."
        );
      }

      if (missionResult.status === "fulfilled") {
        const missionList = Array.isArray(missionResult.value)
          ? missionResult.value
          : [];

        setOperationalMissions(missionList);

        try {
          const allocationLinks =
            await loadMissionAllocationLinks(missionList);

          setMissionAllocationLinksByMissionId(
            allocationLinks
          );
        } catch (err) {
          errors.push(
            err?.message ||
            "Unable to refresh mission allocation links."
          );
          setMissionAllocationLinksByMissionId({});
        }
      } else {
        errors.push(
          missionResult.reason?.message ||
          "Unable to refresh mission statistics."
        );
        setMissionAllocationLinksByMissionId({});
      }

      if (utilizationResult.status === "fulfilled") {
        setResourceUtilizationData(
          Array.isArray(utilizationResult.value?.categories)
            ? utilizationResult.value.categories
            : []
        );
      } else {
        errors.push(
          utilizationResult.reason?.message ||
          "Unable to refresh resource utilization."
        );
      }

      const resourceInventoryResult = await Promise.allSettled([
        fetchJson(`${API_BASE_URL}/api/resources`),
        fetchJson(`${API_BASE_URL}/api/resources/`),
      ]);

      const resourceInventoryResponse =
        resourceInventoryResult.find(
          (result) =>
            result.status === "fulfilled" &&
            Array.isArray(result.value)
        );

      if (resourceInventoryResponse) {
        setResourceInventoryData(
          Array.isArray(resourceInventoryResponse.value)
            ? resourceInventoryResponse.value
            : []
        );
      } else {
        errors.push("Unable to refresh resource inventory.");
        setResourceInventoryData([]);
      }

      setLastOperationalRefresh(new Date());

      if (errors.length > 0) {
        setError(errors.join(" "));
      } else if (manual) {
        setError("");
        setSuccess("Operational data refreshed.");
      }
    } finally {
      refreshInFlightRef.current = false;

      if (manual) {
        setRefreshingOperationalData(false);
      }
    }
  };


  /* ============================================================
     INITIAL DATA
     ============================================================ */

  const loadInitialData = async () => {
    setLoadingZones(true);
    setLoadingAllocations(true);
    setError("");

    const errors = [];

    try {
      const zoneData = await getZones();

      const safeZones = Array.isArray(zoneData)
        ? zoneData
        : [];

      setZones(safeZones);

      setSelectedZoneId((currentId) => {
        const currentIsValid =
          currentId &&
          safeZones.some(
            (zone) => String(zone.id) === String(currentId)
          );

        if (currentIsValid) {
          return String(currentId);
        }

        // Keep the page on the explicit "Select Disaster Zone"
        // placeholder until the user chooses a zone.
        return "";
      });
    } catch (err) {
      errors.push(
        err?.response?.data?.detail ||
        err?.message ||
        "Unable to load zones."
      );
      setZones([]);
    } finally {
      setLoadingZones(false);
    }

    try {
      const teamData = await getTeams();

      const safeTeams = Array.isArray(teamData)
        ? teamData
        : [];

      setTeams(safeTeams);
    } catch (err) {
      errors.push(
        err?.response?.data?.detail ||
        err?.message ||
        "Unable to load field teams."
      );

      setTeams([]);
    }

    try {
      const trackingByTeam =
        await loadMissionTeamTrackingData();

      setTeamTrackingById(trackingByTeam);
    } catch (err) {
      errors.push(
        err?.message ||
        "Unable to load mission/team tracking data."
      );
      setTeamTrackingById({});
    }

    try {
      const allocationData = await getAllocations();

      const safeAllocations =
        Array.isArray(allocationData)
          ? allocationData
          : [];

      setAllocationHistory(
        safeAllocations
      );
    } catch (err) {
      errors.push(
        err?.response?.data?.detail ||
        err?.message ||
        "Unable to load allocation history."
      );

      setAllocationHistory([]);
    } finally {
      setLoadingAllocations(false);
    }

    try {
      const depotData = await getDepots();

      const safeDepots = Array.isArray(depotData)
        ? depotData
        : [];

      setDepots(safeDepots);
    } catch (err) {
      errors.push(
        err?.response?.data?.detail ||
        err?.message ||
        "Unable to load depots."
      );

      setDepots([]);
    }

    try {
      const missionData = await getMissionResponse(
        `${API_BASE_URL}/api/missions/`
      );

      const missionList = Array.isArray(missionData)
        ? missionData
        : [];

      setOperationalMissions(missionList);

      try {
        const allocationLinks =
          await loadMissionAllocationLinks(missionList);

        setMissionAllocationLinksByMissionId(
          allocationLinks
        );
      } catch (err) {
        errors.push(
          err?.message ||
          "Unable to load mission allocation links."
        );
        setMissionAllocationLinksByMissionId({});
      }
    } catch (err) {
      errors.push(
        err?.message ||
        "Unable to load mission statistics."
      );

      setOperationalMissions([]);
      setMissionAllocationLinksByMissionId({});
    }

    try {
      const utilizationData = await fetchJson(
        `${API_BASE_URL}/api/analytics/resource-utilization`
      );

      setResourceUtilizationData(
        Array.isArray(utilizationData?.categories)
          ? utilizationData.categories
          : []
      );
    } catch (err) {
      errors.push(
        err?.message ||
        "Unable to load resource utilization."
      );

      setResourceUtilizationData([]);
    }

    try {
      const resourceResults = await Promise.allSettled([
        fetchJson(`${API_BASE_URL}/api/resources`),
        fetchJson(`${API_BASE_URL}/api/resources/`),
      ]);

      const resourceResult = resourceResults.find(
        (result) =>
          result.status === "fulfilled" &&
          Array.isArray(result.value)
      );

      setResourceInventoryData(
        resourceResult
          ? resourceResult.value
          : []
      );
    } catch (err) {
      errors.push(
        err?.message ||
        "Unable to load resource inventory."
      );
      setResourceInventoryData([]);
    }

    if (errors.length > 0) {
      setError(
        errors.join(" ")
      );
    }
  };
  useEffect(() => {
    let cancelled = false;

    const initialize = async () => {
      await loadInitialData();

      if (!cancelled) {
        setLastOperationalRefresh(new Date());
      }
    };

    initialize();

    return () => {
      cancelled = true;
    };
  }, []);


  // Intentionally do not persist/restore the selected zone.
  // Every fresh visit starts at "Select Disaster Zone".


  /* ============================================================
     AUTOMATIC OPERATIONAL REFRESH
     Poll every 30 seconds using the existing project APIs.
     This refresh never calls the route calculation endpoint.
     ============================================================ */

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      refreshOperationalData();
    }, 30000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, []);


  /* ============================================================
     CONFIRMED ALLOCATION
     ============================================================ */

  useEffect(() => {
    if (!selectedZoneId) {
      setConfirmedAllocations([]);
      return;
    }

    const numericZoneId = Number(selectedZoneId);

    const dispatchAllocations =
      Number(dispatchResult?.zone_id) === numericZoneId &&
        Array.isArray(dispatchResult?.confirmed_allocations)
        ? dispatchResult.confirmed_allocations
        : null;

    if (dispatchAllocations) {
      setConfirmedAllocations(dispatchAllocations);
      return;
    }

    const zoneAllocations = allocationHistory.filter(
      (item) => {
        const itemZoneId = Number(
          item?.zone_id ??
          item?.zoneId ??
          -1
        );

        const status = String(
          item?.status ||
          ""
        ).toLowerCase();

        return (
          itemZoneId === numericZoneId &&
          (status === "allocated" ||
            status === "confirmed")
        );
      }
    );

    setConfirmedAllocations(zoneAllocations);
  }, [
    selectedZoneId,
    allocationHistory,
    dispatchResult,
  ]);


  /* ============================================================
     ROAD ACCESSIBILITY
     ============================================================ */

  const checkRoadAccessibility = async (
    requestedStatus = "open"
  ) => {
    if (!route || !selectedZoneId) {
      return;
    }

    setRoadAccessibilityLoading(true);
    setError("");
    setSuccess("");

    try {
      // Every simulation must start from the immutable confirmed route.
      // Never use the previous simulation's alternative route as the next
      // simulation input.
      const simulationBaseRoute =
        baseRouteForAccessibility || route;

      if (!simulationBaseRoute) {
        throw new Error(
          "The confirmed route is not available for road simulation."
        );
      }

      if (!baseRouteForAccessibility) {
        setBaseRouteForAccessibility(simulationBaseRoute);
      }

      const coordinates = getRouteCoordinates(
        simulationBaseRoute
      );

      let latitude;
      let longitude;

      if (coordinates.length > 0) {
        const point =
          coordinates[
          Math.floor(coordinates.length / 2)
          ];

        longitude = Number(point?.[0]);
        latitude = Number(point?.[1]);
      } else {
        latitude =
          (
            Number(simulationBaseRoute.origin?.lat) +
            Number(simulationBaseRoute.destination?.lat)
          ) / 2;

        longitude =
          (
            Number(simulationBaseRoute.origin?.lon) +
            Number(simulationBaseRoute.destination?.lon)
          ) / 2;
      }

      if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude)
      ) {
        throw new Error(
          "Unable to determine a test road location from the current route."
        );
      }

      const incidents =
        requestedStatus === "open"
          ? []
          : [
            {
              id: "road-access-test-1",
              name:
                requestedStatus === "blocked"
                  ? "Simulated blocked road"
                  : "Simulated damaged road",
              latitude,
              longitude,
              status: requestedStatus,
              radius_m: 250,
            },
          ];

      const endpoint =
        requestedStatus === "blocked"
          ? `${API_BASE_URL}/api/road-accessibility/dispatch-route`
          : `${API_BASE_URL}/api/road-accessibility/check`;

      const requestBody =
        requestedStatus === "blocked"
          ? {
            zone_id: Number(selectedZoneId),
            incidents,
          }
          : {
            origin_latitude: Number(simulationBaseRoute.origin?.lat),
            origin_longitude: Number(simulationBaseRoute.origin?.lon),
            destination_latitude: Number(simulationBaseRoute.destination?.lat),
            destination_longitude: Number(simulationBaseRoute.destination?.lon),
            incidents,
          };

      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(requestBody),
      });

      const rawText = await response.text();
      let data = null;

      if (rawText.trim()) {
        try {
          data = JSON.parse(rawText);
        } catch {
          throw new Error(
            `Road accessibility returned invalid JSON (HTTP ${response.status}).`
          );
        }
      }

      if (!response.ok) {
        throw new Error(
          data?.detail ||
          data?.error ||
          `Road accessibility check failed (HTTP ${response.status}).`
        );
      }

      if (!data) {
        throw new Error(
          "Road accessibility returned an empty response."
        );
      }

      // The accessibility endpoint evaluates route/depot candidates, but it
      // does not always return the actual geometry for every OSRM alternative.
      // Ask OSRM directly for distinct route geometries so the map can show
      // the alternatives that were actually found.
      const osrmAlternatives =
        requestedStatus === "blocked" || requestedStatus === "damaged"
          ? await fetchOsrmAlternativeRoutes(simulationBaseRoute)
          : [];

      const backendAlternatives = Array.isArray(data?.alternative_routes)
        ? data.alternative_routes
        : [];

      const combinedAlternativeRoutes = [
        ...backendAlternatives,
        ...osrmAlternatives,
      ];

      setOsrmAlternativeRoutes(osrmAlternatives);

      if (requestedStatus === "blocked") {
        // Preserve the original route so the map can show the blocked segment
        // and the newly selected alternative route at the same time.
        setBaseRouteForAccessibility((previous) => previous || simulationBaseRoute);

        // Surface the simulated incident immediately. This also lets the map
        // switch to the blocked-road view even when the dispatch endpoint
        // cannot return an alternative depot.
        const blockedAccessibility = {
          ...data,
          status: "blocked",
          feasible: data?.feasible === true,
          alternatives_checked:
            data?.candidates_checked ??
            data?.alternatives_checked ??
            data?.candidates?.length ??
            combinedAlternativeRoutes.length ??
            0,
          alternative_routes: combinedAlternativeRoutes,
          blocked_roads: Array.isArray(data?.blocked_roads) &&
            data.blocked_roads.length
            ? data.blocked_roads
            : incidents,
        };

        setRoadAccessibility(blockedAccessibility);
        setDispatchResult(data);

        const selectedDepot = data?.selected_depot;

        const selectedRouteCoordinates =
          Array.isArray(selectedDepot?.route_coordinates)
            ? selectedDepot.route_coordinates
            : Array.isArray(selectedDepot?.coordinates)
              ? selectedDepot.coordinates
              : Array.isArray(data?.route_coordinates)
                ? data.route_coordinates
                : [];

        if (!selectedDepot) {
          setError(
            data?.selection_reason ||
            data?.optimization_note ||
            "Road blocked detected. No alternative depot was returned by the dispatch service."
          );
          return;
        }

        const normalizedDepot = {
          ...selectedDepot,
          id:
            selectedDepot?.id ??
            selectedDepot?.depot_id,
          name:
            selectedDepot?.name ||
            selectedDepot?.depot_name ||
            "Selected Depot",
        };

        setNearestDepot((previous) => ({
          ...(previous || {}),
          zone_id:
            data?.zone_id ??
            Number(selectedZoneId),
          zone_name:
            data?.zone_name ||
            selectedZone?.name ||
            selectedZone?.zone_name ||
            `Zone ${selectedZoneId}`,
          nearest: normalizedDepot,
          all_depots_sorted:
            data?.all_depots_sorted ||
            previous?.all_depots_sorted ||
            [],
        }));

        setRoute((previous) => ({
          ...(previous || {}),
          ...selectedDepot,
          zone_id:
            data?.zone_id ??
            Number(selectedZoneId),
          zone_name:
            data?.zone_name ||
            selectedZone?.name ||
            selectedZone?.zone_name ||
            `Zone ${selectedZoneId}`,
          depot_id:
            selectedDepot?.depot_id ??
            selectedDepot?.id,
          depot_name:
            selectedDepot?.depot_name ||
            selectedDepot?.name ||
            "Selected Depot",
          distance_km:
            Number(
              selectedDepot?.distance_km ??
              data?.distance_km ??
              previous?.distance_km ??
              0
            ),
          estimated_hours:
            Number(
              selectedDepot?.estimated_hours ??
              data?.estimated_hours ??
              previous?.estimated_hours ??
              0
            ),
          travel_time_minutes:
            Number(
              selectedDepot?.travel_time_minutes ??
              data?.travel_time_minutes ??
              previous?.travel_time_minutes ??
              0
            ),
          routing_method:
            selectedDepot?.routing_method ||
            data?.routing_method ||
            previous?.routing_method ||
            "OSRM_road_routing",
          feasible: data?.feasible === true,
          dispatch_status:
            data?.dispatch_status,
          transport_required_units:
            data?.transport_required_units,
          vehicles_required:
            data?.vehicles_required,
          transport_capacity_status:
            data?.transport_capacity_status,
          transport_dispatch_status:
            data?.transport_dispatch_status,
          transport_dispatch:
            data?.transport_dispatch,
          transport_feasible:
            data?.transport_feasible,
          vehicle_available:
            data?.vehicle_available,
          available_vehicle_count:
            data?.available_vehicle_count,
          available_vehicle_capacity_units:
            data?.available_vehicle_capacity_units,
          vehicle_fleet:
            data?.vehicle_fleet ??
            selectedDepot?.vehicle_fleet,
          selected_vehicles:
            data?.selected_vehicles ??
            selectedDepot?.selected_vehicles,
          vehicle_selection_feasible:
            data?.vehicle_selection_feasible ??
            selectedDepot?.vehicle_selection_feasible,
          depot_changed:
            data?.depot_changed,
          feasible_candidates:
            data?.feasible_candidates,
          selection_reason:
            data?.selection_reason,
          allocation_data_modified:
            data?.allocation_data_modified,
          route_coordinates:
            selectedRouteCoordinates,
        }));

        if (data?.transport_feasible === true) {
          const depotChanged = data?.depot_changed === true;

          setSuccess(
            depotChanged
              ? `Road blocked. An alternative feasible depot was selected and transport dispatch is ready.`
              : "Road blocked check completed. The selected route and transport capacity are feasible. Dispatch is ready."
          );
        } else {
          setError(
            data?.selection_reason ||
            data?.optimization_note ||
            "A road route was found, but the selected depot does not have enough transport capacity for the confirmed allocation. Dispatch is not ready."
          );
        }

        return;
      }

      if (requestedStatus === "open") {
        setRoadAccessibility(null);
        setOsrmAlternativeRoutes([]);
        setDispatchResult(null);
        if (baseRouteForAccessibility) {
          setRoute(baseRouteForAccessibility);
        }
      }

      const accessibilityResult = {
        ...data,
        alternative_routes:
          combinedAlternativeRoutes.length > 0
            ? combinedAlternativeRoutes
            : data?.alternative_routes || [],
        status:
          data?.status ||
          (requestedStatus === "open"
            ? "open"
            : requestedStatus),
        feasible:
          typeof data?.feasible === "boolean"
            ? data.feasible
            : requestedStatus !== "blocked",
        alternatives_checked:
          data?.alternatives_checked ??
          data?.alternative_routes?.length ??
          1,
        ...(requestedStatus === "damaged"
          ? {
            damaged_roads:
              data?.damaged_roads?.length
                ? data.damaged_roads
                : incidents,
          }
          : {}),
      };

      setRoadAccessibility(accessibilityResult);

      const selectedAlternative =
        requestedStatus === "damaged"
          ? pickDistinctFeasibleRoute(
            data,
            simulationBaseRoute
          )
          : data?.alternative_routes?.find(
            (item) => item?.feasible
          ) ||
          data?.selected_route ||
          data?.route ||
          null;

      const selectedRouteCoordinates =
        Array.isArray(selectedAlternative?.coordinates)
          ? selectedAlternative.coordinates
          : Array.isArray(
            selectedAlternative?.route_coordinates
          )
            ? selectedAlternative.route_coordinates
            : Array.isArray(data?.coordinates)
              ? data.coordinates
              : Array.isArray(data?.route_coordinates)
                ? data.route_coordinates
                : [];

      const selectedRouteIsDistinct =
        selectedAlternative &&
        !routesAreVisuallySame(
          selectedAlternative,
          simulationBaseRoute
        );

      if (
        selectedRouteCoordinates.length > 1 &&
        data?.feasible !== false &&
        (requestedStatus !== "damaged" || selectedRouteIsDistinct)
      ) {
        setRoute((previous) => ({
          ...(previous || {}),
          route_coordinates:
            selectedRouteCoordinates,
          distance_km:
            selectedAlternative?.distance_km ??
            data?.distance_km ??
            previous?.distance_km,
          estimated_hours:
            selectedAlternative?.estimated_hours ??
            data?.estimated_hours ??
            previous?.estimated_hours,
          travel_time_minutes:
            selectedAlternative?.travel_time_minutes ??
            data?.travel_time_minutes ??
            previous?.travel_time_minutes,
          routing_method:
            data?.routing_method ||
            selectedAlternative?.routing_method ||
            previous?.routing_method ||
            "OSRM_road_routing",
          feasible: data?.feasible !== false,
        }));
      } else if (requestedStatus === "damaged" && data?.feasible !== false) {
        // OSRM may return only the original path for a damaged-road check.
        // In that case keep the confirmed route as the selected route instead
        // of leaving a previous blocked/damaged alternative on the map.
        setRoute(simulationBaseRoute);
      } else if (data?.feasible === false) {
        setRoute((previous) => ({
          ...(previous || {}),
          feasible: false,
        }));
      }

      const status = String(
        accessibilityResult?.status || requestedStatus
      ).toLowerCase();

      if (status === "damaged") {
        setSuccess(
          selectedRouteIsDistinct
            ? "Damaged road detected. An alternative route is active on the map."
            : data?.optimization_note ||
            "Damaged road detected. The confirmed route remains feasible with a warning; no distinct OSRM alternative was returned."
        );
      } else {
        setSuccess(
          "Road accessibility check completed. Road is open and the route is feasible."
        );
      }
    } catch (err) {
      setError(
        err?.message ||
        "Unable to validate road accessibility."
      );
      setRoadAccessibility(null);
    } finally {
      setRoadAccessibilityLoading(false);
    }
  };

  /* ============================================================
     ZONE ROUTE DATA
     ============================================================ */

  useEffect(() => {
    const requestId = routeRequestIdRef.current + 1;
    routeRequestIdRef.current = requestId;

    if (!selectedZoneId) {
      setNearestDepot(null);
      setRoute(null);
      setRoadAccessibility(null);
      setDispatchResult(null);
      setBaseRouteForAccessibility(null);
      setZoneTeams([]);
      setMission(null);
      setMissionError("");
      setMissionSuccess("");
      setDispatchValidation(null);
      setTrackingData(null);
      setMissionTeamId("");
      setMissionVehicleId("");

      return () => {
        if (routeRequestIdRef.current === requestId) {
          routeRequestIdRef.current += 1;
        }
      };
    }

    const cachedState =
      readRouteDispatchCachedState(selectedZoneId);

    const hasCachedRoute =
      Boolean(cachedState?.route) ||
      Boolean(cachedState?.dispatchResult);

    // Restore the previous Route Patch immediately when returning to
    // this page. Do not blank the UI while the fresh backend request runs.
    if (hasCachedRoute) {
      setNearestDepot(cachedState?.nearestDepot || null);
      setRoute(cachedState?.route || null);
      setRoadAccessibility(
        cachedState?.roadAccessibility || null
      );
      setDispatchResult(
        cachedState?.dispatchResult || null
      );
      setBaseRouteForAccessibility(
        cachedState?.baseRouteForAccessibility || null
      );
      setZoneTeams(
        Array.isArray(cachedState?.zoneTeams)
          ? cachedState.zoneTeams
          : []
      );
      setMission(cachedState?.mission || null);
      setMissionError(cachedState?.missionError || "");
      setMissionSuccess(cachedState?.missionSuccess || "");
      setDispatchValidation(
        cachedState?.dispatchValidation || null
      );
      setTrackingData(cachedState?.trackingData || null);
      setMissionTeamId(cachedState?.missionTeamId || "");
      setMissionVehicleId(
        cachedState?.missionVehicleId || ""
      );
    } else {
      // New zone: clear only the old zone's route-specific state.
      setNearestDepot(null);
      setRoute(null);
      setRoadAccessibility(null);
      setDispatchResult(null);
      setBaseRouteForAccessibility(null);
      setZoneTeams([]);
      setMission(null);
      setMissionError("");
      setMissionSuccess("");
      setDispatchValidation(null);
      setTrackingData(null);
      setMissionTeamId("");
      setMissionVehicleId("");
    }

    const loadZoneRoute = async () => {
      setLoadingRoute(true);
      setError("");
      setSuccess("");

      try {
        const zoneId = Number(selectedZoneId);

        const dispatchResponse = await fetch(
          `${API_BASE_URL}/api/road-accessibility/dispatch-route`,
          {
            method: "POST",
            headers: {
              Accept: "application/json",
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              zone_id: zoneId,
              incidents: [],
            }),
          }
        );

        const rawText =
          await dispatchResponse.text();

        let dispatchData = null;

        if (rawText.trim()) {
          try {
            dispatchData = JSON.parse(rawText);
          } catch {
            throw new Error(
              `Dispatch routing returned invalid JSON (HTTP ${dispatchResponse.status}).`
            );
          }
        }

        if (!dispatchResponse.ok) {
          throw new Error(
            dispatchData?.detail ||
            dispatchData?.error ||
            `Dispatch routing failed (HTTP ${dispatchResponse.status}).`
          );
        }

        const selectedDepot =
          dispatchData?.selected_depot;

        if (!selectedDepot) {
          throw new Error(
            "Dispatch routing did not return a selected depot."
          );
        }

        if (routeRequestIdRef.current !== requestId) {
          return;
        }

        setDispatchResult(dispatchData);

        const selectedRouteCoordinates =
          Array.isArray(
            selectedDepot?.route_coordinates
          )
            ? selectedDepot.route_coordinates
            : Array.isArray(
              selectedDepot?.coordinates
            )
              ? selectedDepot.coordinates
              : Array.isArray(
                dispatchData?.route_coordinates
              )
                ? dispatchData.route_coordinates
                : [];

        const normalizedDepot = {
          ...selectedDepot,
          id:
            selectedDepot?.id ??
            selectedDepot?.depot_id,
          name:
            selectedDepot?.name ||
            selectedDepot?.depot_name ||
            "Selected Depot",
        };

        setNearestDepot({
          zone_id:
            dispatchData?.zone_id ??
            zoneId,
          zone_name:
            dispatchData?.zone_name ||
            selectedZone?.name ||
            selectedZone?.zone_name ||
            `Zone ${zoneId}`,
          nearest: normalizedDepot,
          all_depots_sorted:
            dispatchData?.all_depots_sorted || [],
        });

        const initialRoute = {
          ...selectedDepot,
          zone_id:
            dispatchData?.zone_id ??
            zoneId,
          zone_name:
            dispatchData?.zone_name ||
            selectedZone?.name ||
            selectedZone?.zone_name ||
            `Zone ${zoneId}`,
          depot_id:
            selectedDepot?.depot_id ??
            selectedDepot?.id,
          depot_name:
            selectedDepot?.depot_name ||
            selectedDepot?.name ||
            "Selected Depot",
          distance_km:
            Number(
              selectedDepot?.distance_km ??
              dispatchData?.distance_km ??
              0
            ),
          estimated_hours:
            Number(
              selectedDepot?.estimated_hours ??
              dispatchData?.estimated_hours ??
              0
            ),
          travel_time_minutes:
            Number(
              selectedDepot?.travel_time_minutes ??
              dispatchData?.travel_time_minutes ??
              0
            ),
          routing_method:
            selectedDepot?.routing_method ||
            dispatchData?.routing_method ||
            "OSRM_road_routing",
          feasible:
            dispatchData?.feasible !== false,
          dispatch_status:
            dispatchData?.dispatch_status,
          transport_required_units:
            dispatchData?.transport_required_units,
          vehicles_required:
            dispatchData?.vehicles_required,
          transport_capacity_status:
            dispatchData?.transport_capacity_status,
          transport_dispatch_status:
            dispatchData?.transport_dispatch_status,
          transport_dispatch:
            dispatchData?.transport_dispatch,
          transport_feasible:
            dispatchData?.transport_feasible,
          vehicle_available:
            dispatchData?.vehicle_available,
          available_vehicle_count:
            dispatchData?.available_vehicle_count,
          available_vehicle_capacity_units:
            dispatchData?.available_vehicle_capacity_units,
          vehicle_fleet:
            dispatchData?.vehicle_fleet ??
            selectedDepot?.vehicle_fleet,
          selected_vehicles:
            dispatchData?.selected_vehicles ??
            selectedDepot?.selected_vehicles,
          vehicle_selection_feasible:
            dispatchData?.vehicle_selection_feasible ??
            selectedDepot?.vehicle_selection_feasible,
          depot_changed:
            dispatchData?.depot_changed,
          feasible_candidates:
            dispatchData?.feasible_candidates,
          selection_reason:
            dispatchData?.selection_reason,
          allocation_data_modified:
            dispatchData?.allocation_data_modified,
          route_coordinates:
            selectedRouteCoordinates,
        };

        setRoute(initialRoute);
        setBaseRouteForAccessibility(initialRoute);

        const assignedTeams =
          await getZoneTeams(zoneId);

        if (routeRequestIdRef.current !== requestId) {
          return;
        }

        setZoneTeams(
          Array.isArray(assignedTeams)
            ? assignedTeams
            : []
        );

      } catch (err) {
        if (routeRequestIdRef.current !== requestId) {
          return;
        }

        setError(
          err?.response?.data?.detail ||
          err?.message ||
          "Unable to calculate the route."
        );
      } finally {
        if (routeRequestIdRef.current === requestId) {
          setLoadingRoute(false);
        }
      }
    };

    loadZoneRoute();

    return () => {
      if (routeRequestIdRef.current === requestId) {
        routeRequestIdRef.current += 1;
      }
    };
  }, [selectedZoneId]);


  /* ============================================================
     TEAM ASSIGNMENT
     ============================================================ */

  const handleAssignTeam = async () => {
    if (
      !selectedTeamId ||
      !selectedZoneId
    ) {
      return;
    }

    setAssigningTeam(true);
    setError("");
    setSuccess("");

    try {
      await assignTeamToZone(
        Number(selectedTeamId),
        Number(selectedZoneId)
      );

      const updatedTeams =
        await getZoneTeams(
          Number(selectedZoneId)
        );

      setZoneTeams(
        Array.isArray(updatedTeams)
          ? updatedTeams
          : []
      );

      setSuccess(
        "Field team assigned to the selected zone."
      );
    } catch (err) {
      setError(
        err?.response?.data?.detail ||
        err?.message ||
        "Unable to assign the field team."
      );
    } finally {
      setAssigningTeam(false);
    }
  };


  /* ============================================================
     SITUATION REPORT / EXPORT
     Read-only report generated from data already loaded by this page.
     No API write and no database mutation.
     ============================================================ */
  const exportSituationReport = () => {
    const escapeHtml = (value) =>
      String(value ?? "—")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");

    const missions = Array.isArray(operationalMissions) ? operationalMissions : [];
    const normalizeStatus = (value) => String(value ?? "unknown").trim().toLowerCase();

    const statusCounts = missions.reduce((counts, item) => {
      const status = normalizeStatus(item?.status);
      counts[status] = (counts[status] || 0) + 1;
      return counts;
    }, {});

    const activeMissions = missions.filter((item) =>
      ["planned", "dispatched", "in_transit"].includes(normalizeStatus(item?.status))
    ).length;

    const completedMissions = missions.filter((item) =>
      ["completed", "delivered"].includes(normalizeStatus(item?.status))
    ).length;

    const activeIncidents = zones.filter(
      (zone) => zone?.is_active === undefined || Number(zone?.is_active) !== 0
    );

    const disasterTypes = zones.reduce((counts, zone) => {
      const type = String(
        zone?.disaster_type || zone?.disasterType || zone?.type || "Unknown"
      ).trim();
      counts[type] = (counts[type] || 0) + 1;
      return counts;
    }, {});

    const priorityDistribution = zones.reduce((counts, zone) => {
      const priority = String(
        zone?.priority || zone?.risk_level || zone?.risk || zone?.severity || "Unknown"
      ).trim().toUpperCase();
      counts[priority] = (counts[priority] || 0) + 1;
      return counts;
    }, {});

    const assignedTeamIds = new Set();
    missions.forEach((item) => {
      const teamId = item?.team_id ?? item?.teamId;
      if (teamId != null) assignedTeamIds.add(String(teamId));
    });

    const activeTeams = teams.filter((team) => {
      const status = normalizeStatus(team?.status);
      return !["offline", "inactive", "unavailable"].includes(status);
    });

    const assignedTeams = teams.filter((team) =>
      assignedTeamIds.has(String(team?.id ?? team?.team_id))
    );

    const teamNameById = new Map(
      teams.map((team) => [
        String(team?.id ?? team?.team_id),
        team?.name || team?.team_name || `Team ${team?.id ?? team?.team_id ?? "—"}`,
      ])
    );

    const assignedVehicleIds = new Set();
    const addVehicleId = (value) => {
      if (value != null) assignedVehicleIds.add(String(value));
    };

    missions.forEach((item) => {
      addVehicleId(item?.vehicle_id ?? item?.vehicleId);
      [item?.vehicles, item?.mission_vehicles].forEach((list) => {
        if (!Array.isArray(list)) return;
        list.forEach((vehicle) => addVehicleId(vehicle?.vehicle_id ?? vehicle?.id));
      });
    });

    const vehicleRows = Array.isArray(selectedVehicles) ? selectedVehicles : [];
    const vehicleStatusCounts = vehicleRows.reduce((counts, vehicle) => {
      const status = String(vehicle?.status || "available").toUpperCase();
      counts[status] = (counts[status] || 0) + 1;
      return counts;
    }, {});

    const coverageValues = zoneWiseOperationalAnalytics
      .map((item) => Number(item?.coverageAchieved))
      .filter((value) => Number.isFinite(value));
    const averageCoverage = coverageValues.length
      ? coverageValues.reduce((sum, value) => sum + value, 0) / coverageValues.length
      : null;

    const generatedAt = new Date();
    const generatedLabel = generatedAt.toLocaleString("en-IN");

    const incidentRows = zones.map((zone) => `
      <tr><td>${escapeHtml(zone?.name || zone?.zone_name || `Zone ${zone?.id ?? "—"}`)}</td>
      <td>${escapeHtml(zone?.disaster_type || zone?.disasterType || zone?.type || "—")}</td>
      <td>${escapeHtml(zone?.priority || zone?.risk_level || zone?.risk || zone?.severity || "—")}</td>
      <td>${escapeHtml(zone?.city || zone?.location || zone?.state || "—")}</td>
      <td>${escapeHtml(zone?.is_active === undefined || Number(zone?.is_active) !== 0 ? "ACTIVE" : "INACTIVE")}</td></tr>`).join("");

    const resourceRows = resourceUtilizationAnalytics.map((item) => `
      <tr><td>${escapeHtml(String(item?.category || "").toUpperCase())}</td>
      <td>${escapeHtml(formatNumber(item?.available))}</td><td>${escapeHtml(formatNumber(item?.allocated))}</td>
      <td>${escapeHtml(formatNumber(item?.dispatched))}</td><td>${escapeHtml(formatNumber(item?.delivered))}</td>
      <td>${escapeHtml(formatNumber(item?.remaining))}</td><td>${escapeHtml(`${Number(item?.utilizationPct || 0).toFixed(2)}%`)}</td></tr>`).join("");

    const missionRows = missions
      .filter((item) => {
        const status = String(item?.status || "").trim().toLowerCase();
        const zone = zones.find((z) => String(z?.id) === String(item?.zone_id));
        const teamId = item?.team_id ?? item?.teamId;
        const missionCode = item?.mission_code || item?.id;
        const zoneName = zone?.name || item?.zone_name || item?.zone_id;
        const teamName = teamNameById.get(String(teamId)) || teamId;

        // Situation Report Mission Summary should contain only fully
        // completed/delivered records. Rows with missing values (—)
        // are intentionally excluded instead of displaying placeholders.
        return (
          (status === "completed" || status === "delivered") &&
          missionCode != null &&
          String(missionCode).trim() !== "" &&
          zoneName != null &&
          String(zoneName).trim() !== "" &&
          teamName != null &&
          String(teamName).trim() !== "" &&
          item?.started_at != null &&
          String(item.started_at).trim() !== "" &&
          item?.completed_at != null &&
          String(item.completed_at).trim() !== ""
        );
      })
      .map((item) => {
        const zone = zones.find((z) => String(z?.id) === String(item?.zone_id));
        const teamId = item?.team_id ?? item?.teamId;
        return `<tr><td>${escapeHtml(item?.mission_code || `Mission ${item?.id}`)}</td>
        <td>${escapeHtml(String(item?.status).replaceAll("_", " ").toUpperCase())}</td>
        <td>${escapeHtml(zone?.name || item?.zone_name || item?.zone_id)}</td>
        <td>${escapeHtml(teamNameById.get(String(teamId)) || teamId)}</td>
        <td>${escapeHtml(item.started_at)}</td><td>${escapeHtml(item.completed_at)}</td></tr>`;
      })
      .join("");

    const teamRows = teams.map((team) => {
      const id = String(team?.id ?? team?.team_id ?? "");
      return `<tr><td>${escapeHtml(team?.name || team?.team_name || `Team ${id || "—"}`)}</td>
      <td>${escapeHtml(team?.status || "—")}</td>
      <td>${escapeHtml(team?.members ?? team?.personnel_count ?? team?.personnel ?? "—")}</td>
      <td>${escapeHtml(assignedTeamIds.has(id) ? "ASSIGNED" : "AVAILABLE")}</td></tr>`;
    }).join("");

    const vehicleRowsHtml = vehicleRows.map((vehicle) => `<tr>
      <td>${escapeHtml(vehicle?.vehicle_id)}</td><td>${escapeHtml(vehicle?.vehicle_code || "—")}</td>
      <td>${escapeHtml(vehicle?.vehicle_type || "—")}</td><td>${escapeHtml(vehicle?.status || "available")}</td>
      <td>${escapeHtml(vehicle?.quantity_used ?? "—")}</td></tr>`).join("");

    const zoneRows = zoneWiseOperationalAnalytics
      .filter((item) => {
        // Show only zone analytics rows that contain real operational values.
        // Do not render 0 or em-dash placeholders in the exported report.
        const predictedDemand = Number(item?.predictedDemand);
        const allocatedResources = Number(item?.allocatedResources);
        const deliveredResources = Number(item?.deliveredResources);
        const coverageAchieved = Number(item?.coverageAchieved);
        const missionCount = Number(item?.missionCount);

        return (
          String(item?.zoneName || "").trim() &&
          String(item?.disasterType || "").trim() &&
          String(item?.priority || "").trim() &&
          Number.isFinite(predictedDemand) && predictedDemand > 0 &&
          Number.isFinite(allocatedResources) && allocatedResources > 0 &&
          Number.isFinite(deliveredResources) && deliveredResources > 0 &&
          Number.isFinite(coverageAchieved) && coverageAchieved > 0 &&
          Number.isFinite(missionCount) && missionCount > 0
        );
      })
      .map((item) => `<tr>
      <td>${escapeHtml(item.zoneName)}</td><td>${escapeHtml(item.disasterType)}</td>
      <td>${escapeHtml(item.priority)}</td><td>${escapeHtml(formatNumber(item.predictedDemand))}</td>
      <td>${escapeHtml(formatNumber(item.allocatedResources))}</td>
      <td>${escapeHtml(formatNumber(item.deliveredResources))}</td>
      <td>${escapeHtml(`${Number(item.coverageAchieved).toFixed(1)}%`)}</td>
      <td>${escapeHtml(formatNumber(item.missionCount))}</td></tr>`).join("");

    const reportHtml = `<!doctype html><html lang="en"><head><meta charset="utf-8" />
      <meta name="viewport" content="width=device-width,initial-scale=1" />
      <title>DisasterAI Situation Report</title>
      <style>
      body{font-family:Arial,Helvetica,sans-serif;margin:0;background:#f5f7fb;color:#172033;line-height:1.45}
      .page{max-width:1200px;margin:auto;background:#fff;padding:36px 42px}h1{margin:0 0 4px;font-size:28px}
      h2{margin:28px 0 10px;font-size:19px;border-bottom:2px solid #e5eaf1;padding-bottom:7px}.meta{color:#64748b;font-size:12px;margin-bottom:20px}
      .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}.card{border:1px solid #dfe5ee;border-radius:8px;padding:12px;background:#f8fafc}
      .label{font-size:10px;text-transform:uppercase;color:#64748b}.value{font-size:20px;font-weight:700;margin-top:3px}
      table{width:100%;border-collapse:collapse;margin-top:10px;font-size:12px}th,td{border:1px solid #dfe5ee;padding:7px;text-align:left}th{background:#f1f5f9;font-size:10px;text-transform:uppercase}
      .note{margin-top:14px;padding:10px;border:1px solid #dfe5ee;border-radius:7px;background:#f8fafc;font-size:11px;color:#475569}.two{display:grid;grid-template-columns:1fr 1fr;gap:18px}
      @media(max-width:800px){.grid{grid-template-columns:1fr 1fr}.two{grid-template-columns:1fr}.page{padding:22px}}
      </style></head><body><div class="page">
      <h1>DisasterAI — Situation Report</h1>
      <div class="meta">Generated from current project data • ${escapeHtml(generatedLabel)} • Read-only export</div>

      <h2>Executive Summary</h2><div class="grid">
      <div class="card"><div class="label">Active Incidents</div><div class="value">${escapeHtml(activeIncidents.length)}</div></div>
      <div class="card"><div class="label">Resources Available</div><div class="value">${escapeHtml(formatNumber(resourceUtilizationTotals.available))}</div></div>
      <div class="card"><div class="label">Total Missions</div><div class="value">${escapeHtml(missions.length)}</div></div>
      <div class="card"><div class="label">Delivered Missions</div><div class="value">${escapeHtml(completedMissions)}</div></div></div>

      <h2>Incident Summary</h2><div class="two"><table><tr><th>Metric</th><th>Value</th></tr>
      <tr><td>Active incidents</td><td>${escapeHtml(activeIncidents.length)}</td></tr>
      <tr><td>Disaster types</td><td>${escapeHtml(Object.entries(disasterTypes).map(([k, v]) => `${k}: ${v}`).join("; ") || "—")}</td></tr>
      <tr><td>Priority distribution</td><td>${escapeHtml(Object.entries(priorityDistribution).map(([k, v]) => `${k}: ${v}`).join("; ") || "—")}</td></tr></table>
      <table><tr><th>Disaster Type</th><th>Count</th></tr>${Object.entries(disasterTypes).map(([k, v]) => `<tr><td>${escapeHtml(k)}</td><td>${escapeHtml(v)}</td></tr>`).join("")}</table></div>
      <table><thead><tr><th>Zone</th><th>Disaster Type</th><th>Priority</th><th>Location</th><th>Status</th></tr></thead><tbody>${incidentRows || '<tr><td colspan="5">No zone records available.</td></tr>'}</tbody></table>

      <h2>Resource Summary</h2><table><thead><tr><th>Resource</th><th>Available</th><th>Allocated</th><th>Deployed</th><th>Delivered</th><th>Remaining</th><th>Utilization</th></tr></thead><tbody>${resourceRows || '<tr><td colspan="7">No resource records available.</td></tr>'}</tbody></table>
      <div class="note">Deployed/Dispatched uses the existing <b>quantity_deployed</b> field because the current data model does not expose a separate dispatched-quantity field.</div>

      <h2>Mission Summary</h2><div class="grid">
      <div class="card"><div class="label">Total Missions</div><div class="value">${escapeHtml(missions.length)}</div></div>
      <div class="card"><div class="label">Active Missions</div><div class="value">${escapeHtml(activeMissions)}</div></div>
      <div class="card"><div class="label">Completed / Delivered</div><div class="value">${escapeHtml(completedMissions)}</div></div>
      <div class="card"><div class="label">Failed / Cancelled</div><div class="value">${escapeHtml((statusCounts.failed || 0) + (statusCounts.cancelled || 0))}</div></div></div>
      <table><thead><tr><th>Mission</th><th>Status</th><th>Zone</th><th>Team</th><th>Started</th><th>Completed</th></tr></thead><tbody>${missionRows || '<tr><td colspan="6">No mission records available.</td></tr>'}</tbody></table>
      <div class="note">Mission status distribution: ${escapeHtml(Object.entries(statusCounts).map(([k, v]) => `${k.replaceAll("_", " ")}: ${v}`).join(" • ") || "—")}</div>

      <h2>Team Summary</h2><div class="grid">
      <div class="card"><div class="label">Total Teams</div><div class="value">${escapeHtml(teams.length)}</div></div>
      <div class="card"><div class="label">Active Teams</div><div class="value">${escapeHtml(activeTeams.length)}</div></div>
      <div class="card"><div class="label">Assigned Teams</div><div class="value">${escapeHtml(assignedTeams.length)}</div></div>
      <div class="card"><div class="label">Available Teams</div><div class="value">${escapeHtml(Math.max(activeTeams.length - assignedTeams.length, 0))}</div></div></div>
      <table><thead><tr><th>Team</th><th>Status</th><th>Personnel</th><th>Assignment</th></tr></thead><tbody>${teamRows || '<tr><td colspan="4">No team records available.</td></tr>'}</tbody></table>

      <h2>Vehicle Summary</h2><div class="grid">
      <div class="card"><div class="label">Vehicle Records Available</div><div class="value">${escapeHtml(vehicleRows.length)}</div></div>
      <div class="card"><div class="label">Assigned Vehicle IDs</div><div class="value">${escapeHtml(assignedVehicleIds.size)}</div></div>
      <div class="card"><div class="label">Vehicle Types</div><div class="value">${escapeHtml(new Set(vehicleRows.map(v => v?.vehicle_type || v?.vehicle_code).filter(Boolean)).size)}</div></div>
      <div class="card"><div class="label">Status Types</div><div class="value">${escapeHtml(Object.keys(vehicleStatusCounts).length)}</div></div></div>
      <table><thead><tr><th>Vehicle ID</th><th>Code</th><th>Type</th><th>Status</th><th>Quantity Used</th></tr></thead><tbody>${vehicleRowsHtml || '<tr><td colspan="5">Vehicle detail is only available from the existing vehicle selection.</td></tr>'}</tbody></table>

      <h2>Operational Analytics</h2><div class="grid">
      <div class="card"><div class="label">Delivered Missions</div><div class="value">${escapeHtml(deliveryPerformanceAnalytics.delivered)}</div></div>
      <div class="card"><div class="label">Average Delivery Time</div><div class="value">${escapeHtml(deliveryPerformanceAnalytics.averageDeliveryTime == null ? "—" : `${deliveryPerformanceAnalytics.averageDeliveryTime.toFixed(1)} min`)}</div></div>
      <div class="card"><div class="label">On-Time Rate</div><div class="value">${escapeHtml(deliveryPerformanceAnalytics.onTimeRate == null ? "N/A" : `${deliveryPerformanceAnalytics.onTimeRate.toFixed(1)}%`)}</div></div>
      <div class="card"><div class="label">Average Zone Coverage</div><div class="value">${escapeHtml(averageCoverage == null ? "—" : `${averageCoverage.toFixed(1)}%`)}</div></div></div>
      <table><thead><tr><th>Zone</th><th>Type</th><th>Priority</th><th>Predicted Demand</th><th>Allocated</th><th>Delivered</th><th>Coverage</th><th>Missions</th></tr></thead><tbody>${zoneRows || '<tr><td colspan="8">No zone analytics available.</td></tr>'}</tbody></table>
      <div class="note">Resource utilization totals — Available: ${escapeHtml(formatNumber(resourceUtilizationTotals.available))}; Allocated: ${escapeHtml(formatNumber(resourceUtilizationTotals.allocated))}; Dispatched: ${escapeHtml(formatNumber(resourceUtilizationTotals.dispatched))}; Delivered: ${escapeHtml(formatNumber(resourceUtilizationTotals.delivered))}; Remaining: ${escapeHtml(formatNumber(resourceUtilizationTotals.remaining))}.</div>

      <h2>Report Integrity &amp; Data Protection</h2><div class="note">This report is generated client-side from existing project data already loaded by Route &amp; Dispatch. It creates no database record and does not modify allocation, route, mission, team, vehicle, zone or inventory data.</div>
      </div></body></html>`;

    const blob = new Blob([reportHtml], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `DisasterAI_Situation_Report_${generatedAt.toISOString().replace(/[:.]/g, "-")}.html`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setSuccess("Situation report generated and downloaded successfully.");
  };

  return (
    <div className="route-dispatch-page route-dispatch-animated">

      {/* ======================================================
          HEADER
         ====================================================== */}

      <div className="route-dispatch-header">
        <div>
          <div className="route-dispatch-eyebrow">
            OPERATIONS
          </div>

          <h1>
            Route & Dispatch
          </h1>

          <p>
            Coordinate AI-based resource routing
            and field team deployment.
          </p>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            flexWrap: "wrap",
            justifyContent: "flex-end",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "7px",
              padding: "8px 12px",
              border: "1px solid var(--border-color, #dfe5ee)",
              borderRadius: "10px",
              background: "var(--surface-primary, #ffffff)",
              fontSize: "12px",
              fontWeight: 600,
              color: "var(--text-color, #334155)",
            }}
            title="Operational data refreshes automatically every 30 seconds."
          >
            <span
              style={{
                width: "7px",
                height: "7px",
                borderRadius: "50%",
                background: "#16a34a",
                boxShadow: "0 0 0 3px rgba(22, 163, 74, 0.10)",
              }}
            />
            <span>
              {refreshingOperationalData
                ? "Updating live data…"
                : "Live data"}
            </span>
            {lastOperationalRefresh && (
              <span
                style={{
                  fontWeight: 500,
                  color: "var(--muted-text, #64748b)",
                }}
              >
                {lastOperationalRefresh.toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                })}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => refreshOperationalData({ manual: true })}
            disabled={refreshingOperationalData}
            style={{
              border: "1px solid var(--border-color, #dfe5ee)",
              borderRadius: "10px",
              padding: "8px 12px",
              background: "var(--surface-primary, #ffffff)",
              color: "var(--text-color, #1f2937)",
              fontSize: "12px",
              fontWeight: 700,
              cursor: refreshingOperationalData
                ? "default"
                : "pointer",
              opacity: refreshingOperationalData ? 0.65 : 1,
            }}
          >
            {refreshingOperationalData
              ? "Refreshing…"
              : "Refresh Data"}
          </button>

          <div className="optimizer-status">
            <span className="optimizer-dot" />
            <span>Routing Ready</span>
          </div>
        </div>
      </div>


      {/* ======================================================
          ERROR
         ====================================================== */}

      {error && (
        <div className="route-alert route-alert-error">
          <AlertTriangle size={18} />
          <span>{error}</span>
        </div>
      )}


      {/* ======================================================
          SUCCESS
         ====================================================== */}

      {success && (
        <div className="route-alert route-alert-success">
          <CheckCircle2 size={18} />
          <span>{success}</span>
        </div>
      )}


      {/* ======================================================
          ZONE SELECTION
         ====================================================== */}

      {/* ======================================================
          OPERATIONAL KPI CARDS
         ====================================================== */}

      <section className="route-kpi-grid">



        <div className="route-kpi-card route-kpi-card-incidents">


          <div className="route-kpi-glow" aria-hidden="true" />


          <div className="route-kpi-top">


            <span className="route-kpi-label">ACTIVE INCIDENTS</span>


            <span className="route-kpi-icon" aria-hidden="true">


              <AlertTriangle size={18} strokeWidth={2.2} />


            </span>


          </div>


          <strong>{formatNumber(operationalKpis.activeIncidents)}</strong>


          <span className="route-kpi-meta">Active disaster zones</span>


          <span className="route-kpi-status" aria-hidden="true" />


        </div>



        <div className="route-kpi-card route-kpi-card-resources">


          <div className="route-kpi-glow" aria-hidden="true" />


          <div className="route-kpi-top">


            <span className="route-kpi-label">RESOURCES DEPLOYED</span>


            <span className="route-kpi-icon" aria-hidden="true">


              <Package size={18} strokeWidth={2.2} />


            </span>


          </div>


          <strong>{formatNumber(operationalKpis.resourcesDeployed)}</strong>


          <span className="route-kpi-meta">Allocated / confirmed quantities</span>


          <span className="route-kpi-status" aria-hidden="true" />


        </div>



        <div className="route-kpi-card route-kpi-card-personnel">


          <div className="route-kpi-glow" aria-hidden="true" />


          <div className="route-kpi-top">


            <span className="route-kpi-label">VOLUNTEERS / PERSONNEL</span>


            <span className="route-kpi-icon" aria-hidden="true">


              <Users size={18} strokeWidth={2.2} />


            </span>


          </div>


          <strong>{formatNumber(operationalKpis.personnel)}</strong>


          <span className="route-kpi-meta">Across all response teams</span>


          <span className="route-kpi-status" aria-hidden="true" />


        </div>



        <div className="route-kpi-card route-kpi-card-impact">


          <div className="route-kpi-glow" aria-hidden="true" />


          <div className="route-kpi-top">


            <span className="route-kpi-label">LIVES IMPACTED</span>


            <span className="route-kpi-icon" aria-hidden="true">


              <Users size={18} strokeWidth={2.2} />


            </span>


          </div>


          <strong>{formatNumber(operationalKpis.peopleAffected)}</strong>


          <span className="route-kpi-meta">Live disaster-zone population metric</span>


          <span className="route-kpi-status" aria-hidden="true" />


        </div>



      </section>

      <section className="route-control-card route-config-card">

        <div className="section-heading route-zone-heading">

          <div className="section-icon route-zone-heading-icon">
            <MapPin size={21} strokeWidth={2.2} />
          </div>

          <div className="route-zone-heading-content">
            <span className="route-zone-heading-eyebrow">
              ROUTE CONFIGURATION
            </span>
            <h2>
              Select Disaster Zone
            </h2>
            <p>
              Choose a zone to calculate routing and allocation.
            </p>
          </div>

        </div>


        <div className="zone-control-grid">

          <label className="field-group">

            <span>
              Disaster Zone
            </span>

            <select
              value={selectedZoneId}
              onChange={(event) => {
                const nextZoneId = event.target.value;

                setSelectedZoneId(nextZoneId);

                try {
                  if (nextZoneId) {
                    sessionStorage.setItem(
                      ROUTE_DISPATCH_SELECTED_ZONE_KEY,
                      String(nextZoneId)
                    );
                  } else {
                    sessionStorage.removeItem(
                      ROUTE_DISPATCH_SELECTED_ZONE_KEY
                    );
                  }
                } catch {
                  // Session storage can be unavailable in private/restricted browsers.
                }
              }}
              disabled={loadingZones}
            >

              {loadingZones && (
                <option value="" disabled hidden>
                  Loading zones...
                </option>
              )}

              {!loadingZones &&
                zones.length > 0 && (
                  <option value="" disabled>
                    Select Disaster Zone
                  </option>
                )}

              {!loadingZones &&
                zones.length === 0 && (
                  <option value="" disabled>
                    No zones available
                  </option>
                )}

              {zones.map((zone) => (
                <option
                  key={zone.id}
                  value={zone.id}
                >
                  {zone.name ||
                    zone.zone_name ||
                    `Zone ${zone.id}`}
                  {getZoneState(zone)
                    ? ` — ${getZoneState(
                      zone
                    )}`
                    : ""}
                </option>
              ))}

            </select>

          </label>


          {selectedZone && (
            <div className="selected-zone-summary">

              <div>

                <span>
                  Selected Zone
                </span>

                <strong>
                  {selectedZone.name ||
                    selectedZone.zone_name}
                </strong>

              </div>


              <span
                className={`risk-badge ${getRiskClass(
                  getZoneRisk(
                    selectedZone
                  )
                )}`}
              >
                {getZoneRisk(
                  selectedZone
                )}
              </span>

            </div>
          )}

        </div>

      </section>


      {/* ======================================================
          ROUTE SUMMARY
         ====================================================== */}

      <div className="route-summary-grid">

        {/* ====================================================
            NEAREST DEPOT
           ==================================================== */}

        <section className="route-info-card route-depot-card route-summary-card">

          <div className="card-title-row route-summary-title">

            <div className="section-icon route-summary-icon">
              <Navigation size={20} strokeWidth={2.2} />
            </div>

            <div>
              <h2>
                Nearest Depot
              </h2>

              <p>
                Best starting point for dispatch.
              </p>
            </div>

          </div>


          {loadingRoute ? (

            <div className="loading-state">
              Calculating route...
            </div>

          ) : nearestDepot?.nearest ? (

            <div className="depot-result">

              <div>

                <strong>
                  {nearestDepot.nearest.name}
                </strong>

                <span>
                  {nearestDepot.nearest.city ||
                    ""}
                  {nearestDepot.nearest.state
                    ? `, ${nearestDepot.nearest.state}`
                    : ""}
                </span>

              </div>


              <div className="route-metrics">

                <div>

                  <strong>
                    {
                      nearestDepot.nearest
                        .distance_km
                    }{" "}
                    km
                  </strong>

                  <span>
                    Distance
                  </span>

                </div>


                <div>

                  <strong>
                    {
                      nearestDepot.nearest
                        .estimated_hours
                    }{" "}
                    hrs
                  </strong>

                  <span>
                    ETA
                  </span>

                </div>

              </div>

            </div>

          ) : (

            <div className="empty-state">
              Select a zone to calculate the
              nearest depot.
            </div>

          )}

        </section>


        {/* ====================================================
            ROUTE INFORMATION
           ==================================================== */}

        <section className="route-info-card route-information-card route-summary-card">

          <div className="card-title-row route-summary-title">

            <div className="section-icon route-summary-icon">
              <RouteIcon size={20} strokeWidth={2.2} />
            </div>

            <div>
              <h2>
                Route Information
              </h2>

              <p>
                Depot to disaster zone routing.
              </p>
            </div>

          </div>


          {route ? (

            <div className="route-detail">

              <div>
                <span>
                  Source
                </span>

                <strong>
                  {route.depot_name ||
                    nearestDepot?.nearest?.name ||
                    "Selected Depot"}
                </strong>
              </div>


              <div>
                <span>
                  Destination
                </span>

                <strong>
                  {route.zone_name ||
                    selectedZone?.name ||
                    "Selected Zone"}
                </strong>
              </div>


              <div>
                <span>
                  Distance
                </span>

                <strong>
                  {Number(
                    route.distance_km ?? 0
                  ).toFixed(2)}{" "}
                  km
                </strong>
              </div>


              <div>
                <span>
                  Estimated Time
                </span>

                <strong>
                  {Number(
                    route.estimated_hours ?? 0
                  ).toFixed(2)}{" "}
                  hrs
                </strong>
              </div>


              <div className="route-method-detail">
                <span>
                  Routing Method
                </span>

                <strong>
                  {route.routing_method ||
                    "OSRM_road_routing"}
                </strong>
              </div>

            </div>

          ) : (

            <div className="empty-state">
              Route information will appear here.
            </div>

          )}

        </section>

      </div>


      {/* ======================================================
          UNIFIED OPERATIONS MAP
         ====================================================== */}
      <section
        className="allocation-card operations-map-card"
        style={{ marginTop: "18px" }}
      >
        <div className="allocation-header">
          <div className="card-title-row">
            <div className="section-icon">
              <MapPin size={18} />
            </div>
            <div>
              <h2>Operations Map</h2>
              <p>
                Switch between disaster zones, field teams, route and blocked-road views.
              </p>
            </div>
          </div>

          {route && (
            <div className="allocation-stat stat-success">
              <span>Route Status</span>
              <strong>
                {route.feasible === false ? "Not Feasible" : "Feasible"}
              </strong>
            </div>
          )}
        </div>

        {loadingRoute ? (
          <div
            className="allocation-empty"
            style={{ minHeight: "180px" }}
          >
            <Navigation size={28} />
            <strong>Loading operational map...</strong>
            <span>Fetching the verified route and live operational data.</span>
          </div>
        ) : (
          <RouteVisualization
            route={route}
            selectedZone={selectedZone}
            nearestDepot={nearestDepot}
            roadAccessibility={roadAccessibility}
            baseRouteForAccessibility={baseRouteForAccessibility}
            osrmAlternativeRoutes={osrmAlternativeRoutes}
            depots={depots}
            dispatchVehicles={dispatchVehicles}
            mapVehicles={mapVehicles}
            mapVehicleCount={mapVehicleCount}
            teams={teams}
            teamTrackingById={teamTrackingById}
            dispatchResult={dispatchResult}
            zones={zones}
            onCheckBlockedRoad={checkRoadAccessibility}
          />
        )}
      </section>

      {/* ======================================================
          ROAD ACCESSIBILITY
         ====================================================== */}

      <section
        className="allocation-card road-accessibility-card"
        style={{
          marginTop: "18px",
        }}
      >
        <div className="allocation-header">
          <div className="card-title-row">
            <div className="section-icon">
              <AlertTriangle size={18} />
            </div>

            <div>
              <h2>Road Accessibility</h2>

              <p>
                Validate open, damaged and blocked roads before dispatch.
              </p>
            </div>
          </div>

          <div
            className={`allocation-stat road-accessibility-status ${roadAccessibility?.status === "blocked"
              ? "stat-warning"
              : "stat-success"
              }`}
          >
            <span>Road Status</span>

            <strong>
              {roadAccessibility?.status
                ? String(
                  roadAccessibility.status
                ).toUpperCase()
                : "NOT CHECKED"}
            </strong>
          </div>
        </div>

        {!route ? (
          <div className="allocation-empty">
            <AlertTriangle size={28} />

            <strong>Route required</strong>

            <span>
              Select a disaster zone first so road accessibility can be checked.
            </span>
          </div>
        ) : (
          <>
            <div
              className="allocation-top-grid"
              style={{
                gridTemplateColumns:
                  "repeat(3, minmax(0, 1fr))",
              }}
            >
              <div className="allocation-stat road-accessibility-stat road-stat-accessibility">
                <span>Accessibility</span>
                <strong>
                  {roadAccessibility?.status
                    ? String(
                      roadAccessibility.status
                    ).toUpperCase()
                    : "Pending"}
                </strong>
              </div>

              <div className="allocation-stat road-accessibility-stat road-stat-alternatives">
                <span>Alternatives Checked</span>
                <strong>
                  {roadAccessibility
                    ?.alternatives_checked ?? "—"}
                </strong>
              </div>

              <div className="allocation-stat road-accessibility-stat road-stat-feasibility">
                <span>Route Feasibility</span>
                <strong>
                  {roadAccessibility
                    ? roadAccessibility.feasible
                      ? "Feasible"
                      : "Not Feasible"
                    : "Pending"}
                </strong>
              </div>
            </div>

            <div className="road-accessibility-actions">
              <button
                type="button"
                className="secondary-action road-accessibility-btn"
                onClick={() =>
                  checkRoadAccessibility("open")
                }
                disabled={
                  roadAccessibilityLoading
                }
                aria-busy={roadAccessibilityLoading}
              >
                {roadAccessibilityLoading ? (
                  <>
                    <span
                      className="road-accessibility-spinner"
                      aria-hidden="true"
                    />
                    Checking...
                  </>
                ) : (
                  "Check Open Road"
                )}
              </button>

              <button
                type="button"
                className="secondary-action road-accessibility-btn"
                onClick={() =>
                  checkRoadAccessibility("damaged")
                }
                disabled={
                  roadAccessibilityLoading
                }
              >
                Simulate Damaged Road
              </button>

              <button
                type="button"
                className="primary-action road-accessibility-btn road-blocked-btn"
                onClick={() =>
                  checkRoadAccessibility("blocked")
                }
                disabled={
                  roadAccessibilityLoading
                }
                aria-busy={roadAccessibilityLoading}
              >
                {roadAccessibilityLoading ? (
                  <>
                    <span
                      className="road-accessibility-spinner"
                      aria-hidden="true"
                    />
                    Checking Road...
                  </>
                ) : (
                  <>
                    <AlertTriangle size={14} />
                    Simulate Blocked Road
                  </>
                )}
              </button>
            </div>

            <div className="road-accessibility-note">
              Simulation buttons place a test incident on the current route.
              They are for road accessibility validation only and do not modify
              the confirmed allocation data.
            </div>

            {roadAccessibility && (
              <div
                className={`road-routing-decision road-routing-decision--${String(roadAccessibility.status || "pending").toLowerCase()
                  }`}
              >
                <strong>
                  {String(
                    roadAccessibility.status || "pending"
                  ).toUpperCase()}:
                </strong>{" "}
                {roadAccessibility.optimization_note ||
                  (roadAccessibility.status === "blocked"
                    ? roadAccessibility.feasible
                      ? "Blocked road detected. Alternative routing is active on the map."
                      : "Blocked road detected. No feasible alternative route is currently available."
                    : roadAccessibility.status === "damaged"
                      ? "Damaged road detected. Review the highlighted route before dispatch."
                      : "Road accessibility check completed.")}
              </div>
            )}
          </>
        )}
      </section>



      {/* ======================================================
          FIELD TEAM TRACKING
         ====================================================== */}
      <section
        className="allocation-card field-team-tracking-card"
        style={{ marginTop: "18px" }}
      >
        <div className="allocation-header">
          <div className="card-title-row">
            <div className="section-icon">
              <Users size={18} />
            </div>

            <div>
              <h2>Field Team Tracking</h2>
              <p>
                Read-only monitoring of existing field teams,
                missions, vehicles and operational positions.
              </p>
            </div>
          </div>

          <div className="allocation-stat stat-success">
            <span>Tracking Source</span>
            <strong></strong>
          </div>
        </div>

        {teams.length > 0 ? (
          <div className="selected-vehicles-table-wrapper">
            <table className="demand-table selected-vehicles-table">
              <thead>
                <tr>
                  <th>Team</th>
                  <th>Status</th>
                  <th>Personnel</th>
                  <th>Current / Last Known</th>
                  <th>Assigned Mission</th>
                  <th>Mission Status</th>
                  <th>Last Update</th>
                </tr>
              </thead>

              <tbody>
                {teams.map((team, index) => {
                  const teamId = Number(team?.id);

                  const trackingEntry =
                    teamTrackingById?.[teamId] ||
                    teamTrackingById?.[String(teamId)] ||
                    null;

                  const trackedMission =
                    trackingEntry?.mission || null;

                  const tracking =
                    trackingEntry?.tracking || null;

                  const trackedTeam =
                    tracking?.team || team;

                  const missionId =
                    trackedMission?.id ??
                    tracking?.mission_id ??
                    null;

                  const missionCode =
                    trackedMission?.mission_code ||
                    tracking?.mission_code ||
                    (missionId
                      ? `Mission ${missionId}`
                      : "Not assigned");

                  const latitude =
                    trackedTeam?.current_lat ??
                    tracking?.current_lat ??
                    tracking?.team?.current_lat ??
                    team?.current_lat;

                  const longitude =
                    trackedTeam?.current_lon ??
                    tracking?.current_lon ??
                    tracking?.team?.current_lon ??
                    team?.current_lon;

                  const hasLocation =
                    Number.isFinite(Number(latitude)) &&
                    Number.isFinite(Number(longitude));

                  const currentLocation = hasLocation
                    ? `${Number(latitude).toFixed(4)}, ${Number(longitude).toFixed(4)}`
                    : trackedTeam?.current_location ||
                    team?.current_location ||
                    "Location unavailable";

                  const teamStatus =
                    trackedTeam?.status ||
                    team?.status ||
                    "available";

                  const missionStatus =
                    trackedMission?.status ||
                    tracking?.status ||
                    team?.mission_status ||
                    "Not assigned";

                  const lastUpdated =
                    trackedMission?.updated_at ||
                    tracking?.team?.updated_at ||
                    tracking?.updated_at ||
                    team?.updated_at ||
                    null;

                  return (
                    <tr
                      key={
                        team?.id ??
                        team?.name ??
                        index
                      }
                    >
                      <td>
                        <strong>
                          {team?.name ||
                            team?.team_name ||
                            `Team ${team?.id ?? "—"}`}
                        </strong>
                      </td>

                      <td className="fulfilled-value">
                        {String(teamStatus)
                          .replaceAll("_", " ")
                          .toUpperCase()}
                      </td>

                      <td>
                        {formatNumber(
                          team?.members ??
                          team?.personnel_count ??
                          team?.personnel ??
                          0
                        )}
                      </td>

                      <td>
                        {currentLocation}
                      </td>

                      <td>
                        {missionCode}
                      </td>

                      <td className="fulfilled-value">
                        {String(missionStatus)
                          .replaceAll("_", " ")
                          .toUpperCase()}
                      </td>

                      <td>
                        {lastUpdated
                          ? new Date(
                            lastUpdated
                          ).toLocaleString("en-IN")
                          : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="allocation-empty">
            <Users size={28} />
            <strong>No field teams available</strong>
            <span>
              Existing field team data is currently unavailable.
            </span>
          </div>
        )}

      </section>

      {/* ======================================================
          VEHICLE & RESOURCE MOVEMENT TRACKING
         ====================================================== */}
      <section
        className="allocation-card vehicle-resource-movement-card"
        style={{ marginTop: "18px" }}
      >
        <div className="allocation-header">
          <div className="card-title-row">
            <div className="section-icon">
              <Truck size={18} />
            </div>
            <div>
              <h2>Vehicle &amp; Resource Movement</h2>
              <p>
                Read-only monitoring of the existing optimized route, selected vehicles and confirmed transport load.
              </p>
            </div>
          </div>

          <div className="allocation-stat stat-success">
            <span>Tracking Source</span>
            <strong>/ 3</strong>
          </div>
        </div>

        <div className="route-kpi-grid vehicle-kpi-grid">
          <div className="route-kpi-card vehicle-kpi-card-vehicles">
            <div className="route-kpi-glow" aria-hidden="true" />

            <div className="route-kpi-top">
              <span className="route-kpi-label">VEHICLES</span>

              <span className="route-kpi-icon" aria-hidden="true">
                <Truck size={18} strokeWidth={2.2} />
              </span>
            </div>

            <strong>{formatNumber(selectedVehicles.length)}</strong>

            <span className="route-kpi-meta">
              Vehicles on the selected route
            </span>

            <span className="route-kpi-status" aria-hidden="true" />
          </div>

          <div className="route-kpi-card vehicle-kpi-card-load">
            <div className="route-kpi-glow" aria-hidden="true" />

            <div className="route-kpi-top">
              <span className="route-kpi-label">TRANSPORT LOAD</span>

              <span className="route-kpi-icon" aria-hidden="true">
                <Package size={18} strokeWidth={2.2} />
              </span>
            </div>

            <strong>{formatNumber(transportRequiredUnits)}</strong>

            <span className="route-kpi-meta">
              Confirmed transport quantity
            </span>

            <span className="route-kpi-status" aria-hidden="true" />
          </div>

          <div className="route-kpi-card vehicle-kpi-card-destination">
            <div className="route-kpi-glow" aria-hidden="true" />

            <div className="route-kpi-top">
              <span className="route-kpi-label">DESTINATION</span>

              <span className="route-kpi-icon" aria-hidden="true">
                <MapPin size={18} strokeWidth={2.2} />
              </span>
            </div>

            <strong>{selectedZone?.name || route?.zone_name || "—"}</strong>

            <span className="route-kpi-meta">
              Selected disaster zone
            </span>

            <span className="route-kpi-status" aria-hidden="true" />
          </div>

          <div className="route-kpi-card vehicle-kpi-card-eta">
            <div className="route-kpi-glow" aria-hidden="true" />

            <div className="route-kpi-top">
              <span className="route-kpi-label">ETA</span>

              <span className="route-kpi-icon" aria-hidden="true">
                <Clock3 size={18} strokeWidth={2.2} />
              </span>
            </div>

            <strong>
              {route?.estimated_hours != null
                ? `${Number(route.estimated_hours).toFixed(2)} hrs`
                : "—"}
            </strong>

            <span className="route-kpi-meta">
              Estimated route travel time
            </span>

            <span className="route-kpi-status" aria-hidden="true" />
          </div>
        </div>

        {selectedVehicles.length > 0 ? (
          <div className="selected-vehicles-table-wrapper">
            <table className="demand-table selected-vehicles-table">
              <thead>
                <tr>
                  <th>Vehicle</th>
                  <th>Type</th>
                  <th>Current / Last Known</th>
                  <th>Source Depot</th>
                  <th>Destination</th>
                  <th>Route</th>
                  <th>Mission</th>
                  <th>Status</th>
                  <th>ETA</th>
                </tr>
              </thead>
              <tbody>
                {selectedVehicles.map((vehicle, index) => {
                  const vehicleDepot =
                    depots.find(
                      (depot) =>
                        Number(depot?.id) === Number(vehicle?.depot_id)
                    ) ||
                    selectedDispatchDepot ||
                    nearestDepot?.nearest ||
                    null;

                  const hasVehicleGps =
                    Number.isFinite(Number(vehicle?.current_lat)) &&
                    Number.isFinite(Number(vehicle?.current_lon));

                  const currentLocation = hasVehicleGps
                    ? `${Number(vehicle.current_lat).toFixed(4)}, ${Number(vehicle.current_lon).toFixed(4)}`
                    : vehicleDepot?.city ||
                    vehicleDepot?.name ||
                    vehicleDepot?.depot_name ||
                    "Source depot";

                  const movementStatus =
                    trackingData?.status ||
                    mission?.status ||
                    vehicle?.status ||
                    "available";

                  const missionLabel =
                    mission?.vehicle_id != null &&
                      Number(mission.vehicle_id) === Number(vehicle?.vehicle_id)
                      ? mission?.mission_code || `Mission ${mission?.id}`
                      : mission?.vehicle_id != null && selectedVehicles.length === 1
                        ? mission?.mission_code || `Mission ${mission?.id}`
                        : "Not assigned";

                  return (
                    <tr
                      key={
                        vehicle?.vehicle_id ??
                        vehicle?.vehicle_code ??
                        index
                      }
                    >
                      <td>{vehicle?.vehicle_code || `Vehicle ${vehicle?.vehicle_id ?? "—"}`}</td>
                      <td>{vehicle?.vehicle_type || "—"}</td>
                      <td>{currentLocation}</td>
                      <td>{vehicleDepot?.name || vehicleDepot?.depot_name || vehicleDepot?.city || "—"}</td>
                      <td>{selectedZone?.name || route?.zone_name || "—"}</td>
                      <td>
                        {route
                          ? `${Number(route.distance_km ?? 0).toFixed(2)} km optimized route`
                          : "—"}
                      </td>
                      <td>{missionLabel}</td>
                      <td className="fulfilled-value">{String(movementStatus).replaceAll("_", " ").toUpperCase()}</td>
                      <td>{route?.estimated_hours != null ? `${Number(route.estimated_hours).toFixed(2)} hrs` : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="selected-vehicles-empty">
            No selected vehicles are available from the existing dispatch result.
          </div>
        )}

      </section>

      {/* ======================================================
          TRANSPORT VALIDATION
         ====================================================== */}

      <section className="allocation-card transport-validation-card">
        <div className="transport-validation-header">
          <div className="transport-validation-title">
            <div className="transport-section-icon">
              <Truck size={20} strokeWidth={2.2} />
            </div>

            <div className="transport-title-copy">
              <span className="transport-eyebrow">
                TRANSPORT OPERATIONS
              </span>
              <h2>Transport Validation & Dispatch</h2>
              <p>
                Validate the confirmed allocation against the selected
                depot fleet before dispatch.
              </p>
            </div>
          </div>

          <div
            className={`transport-status-pill ${transportFeasible
              ? "transport-status-feasible"
              : dispatchResult
                ? "transport-status-warning"
                : "transport-status-neutral"
              }`}
          >
            {transportFeasible ? (
              <CheckCircle2 size={16} strokeWidth={2.3} />
            ) : dispatchResult ? (
              <AlertTriangle size={16} strokeWidth={2.3} />
            ) : (
              <Clock3 size={16} strokeWidth={2.3} />
            )}
            <div>
              <span>TRANSPORT DISPATCH</span>
              <strong>
                {transportDispatchStatus
                  ? String(transportDispatchStatus)
                    .replaceAll("_", " ")
                    .toUpperCase()
                  : "NOT CHECKED"}
              </strong>
            </div>
          </div>
        </div>

        {!dispatchResult ? (
          <div className="transport-empty-state">
            <div className="transport-empty-icon">
              <Truck size={28} strokeWidth={1.9} />
            </div>
            <strong>Transport validation pending</strong>
            <span>
              Select a disaster zone to validate the confirmed allocation
              against the selected depot fleet.
            </span>
          </div>
        ) : (
          <>
            <div className="transport-summary-grid">
              <div className="transport-metric-card transport-card-blue">
                <div className="transport-metric-icon">
                  <Package size={18} />
                </div>
                <div className="transport-metric-copy">
                  <span>Exact Allocation Required</span>
                  <strong>{formatNumber(transportRequiredUnits)}</strong>
                </div>
              </div>

              <div className="transport-metric-card transport-card-green">
                <div className="transport-metric-icon">
                  <Truck size={18} />
                </div>
                <div className="transport-metric-copy">
                  <span>Available Fleet Capacity</span>
                  <strong>{formatNumber(availableVehicleCapacity)}</strong>
                </div>
              </div>

              <div className="transport-metric-card transport-card-purple">
                <div className="transport-metric-icon">
                  <CheckCircle2 size={18} />
                </div>
                <div className="transport-metric-copy">
                  <span>Transport Feasibility</span>
                  <strong>
                    {transportFeasible ? "FEASIBLE" : "NOT FEASIBLE"}
                  </strong>
                </div>
              </div>

              <div
                className={`transport-metric-card ${route?.feasible === true
                  ? "transport-card-green"
                  : "transport-card-orange"
                  }`}
              >
                <div className="transport-metric-icon">
                  <RouteIcon size={18} />
                </div>
                <div className="transport-metric-copy">
                  <span>Route Feasibility</span>
                  <strong>
                    {route?.feasible === true
                      ? "FEASIBLE"
                      : "NOT FEASIBLE"}
                  </strong>
                </div>
              </div>
            </div>

            <div className="transport-dispatch-meta">
              <div className="transport-meta-card">
                <span>Selected Depot</span>
                <strong>
                  {selectedDispatchDepot?.depot_name ||
                    selectedDispatchDepot?.name ||
                    "—"}
                </strong>
              </div>

              <div className="transport-meta-card">
                <span>Depot Changed</span>
                <strong>{depotChanged ? "YES" : "NO"}</strong>
              </div>

              <div className="transport-meta-card">
                <span>Feasible Candidates</span>
                <strong>{feasibleCandidates ?? "—"}</strong>
              </div>

              <div className="transport-meta-card">
                <span>Vehicle Fleet</span>
                <strong>
                  {vehicleFleet?.available_vehicle_count ??
                    availableVehicleCount}
                </strong>
              </div>
            </div>

            <div className="selected-vehicles-panel transport-vehicles-panel">
              <div className="selected-vehicles-header transport-vehicles-header">
                <div className="selected-vehicles-heading transport-vehicles-heading">
                  <div className="transport-vehicles-icon">
                    <Truck size={17} />
                  </div>
                  <div>
                    <strong
                      className="selected-vehicles-title"
                      style={{ fontSize: "20px" }}
                    >
                      Selected Vehicles
                    </strong>
                    <span
                      className="selected-vehicles-subtitle"
                      style={{ fontSize: "15px" }}
                    >
                      Exact vehicle selection for the confirmed allocation.
                    </span>
                  </div>
                </div>

                <div
                  className={`transport-vehicle-status ${vehicleSelectionFeasible
                    ? "transport-status-feasible"
                    : "transport-status-warning"
                    }`}
                >
                  {vehicleSelectionFeasible ? (
                    <CheckCircle2 size={15} />
                  ) : (
                    <AlertTriangle size={15} />
                  )}
                  <div>
                    <span>VEHICLE SELECTION</span>
                    <strong>
                      {vehicleSelectionFeasible
                        ? "FEASIBLE"
                        : "NOT FEASIBLE"}
                    </strong>
                  </div>
                </div>
              </div>

              {selectedVehicles.length > 0 ? (
                <>
                  <div className="selected-vehicles-table-wrapper transport-vehicles-table-wrapper">
                    <table className="demand-table selected-vehicles-table">
                      <thead>
                        <tr>
                          <th>Vehicle ID</th>
                          <th>Vehicle Code</th>
                          <th>Vehicle Type</th>
                          <th>Capacity / Vehicle</th>
                          <th>Quantity Used</th>
                          <th>Status</th>
                        </tr>
                      </thead>

                      <tbody>
                        {selectedVehicles.map((vehicle, index) => (
                          <tr
                            key={
                              vehicle?.vehicle_id ??
                              vehicle?.vehicle_code ??
                              index
                            }
                          >
                            <td>{vehicle?.vehicle_id ?? "—"}</td>
                            <td>{vehicle?.vehicle_code || "—"}</td>
                            <td>{vehicle?.vehicle_type || "—"}</td>
                            <td>
                              {formatNumber(
                                vehicle?.capacity_units ?? 0
                              )}
                            </td>
                            <td>
                              {formatNumber(
                                vehicle?.quantity_used ?? 0
                              )}
                            </td>
                            <td className="fulfilled-value">
                              {vehicle?.status || "available"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <div className="selected-vehicles-empty">
                  <Truck size={20} />
                  <span>
                    No vehicle selection was returned by the dispatch
                    endpoint.
                  </span>
                </div>
              )}
            </div>

            {dispatchDecisionMessage && (
              <div
                className={`transport-validation-note ${transportFeasible
                  ? "dispatch-note-ready"
                  : "dispatch-note-warning"
                  }`}
              >
                {transportFeasible ? (
                  <CheckCircle2 size={17} />
                ) : (
                  <AlertTriangle size={17} />
                )}
                <div>
                  <strong style={{ fontSize: "18px" }}>Dispatch decision</strong>
                  <span style={{ fontSize: "16px" }}>{dispatchDecisionMessage}</span>
                </div>
              </div>
            )}
          </>
        )}
      </section>


      {/* ======================================================
          COMMANDER MISSION CONTROL
          UI POLISH — existing mission logic preserved
         ====================================================== */}

      <section className="allocation-card commander-mission-control">
        <div className="allocation-header commander-mission-header">
          <div className="card-title-row commander-mission-title-row">
            <div className="section-icon commander-mission-icon">
              <Users size={20} strokeWidth={2.2} />
            </div>

            <div className="commander-mission-title-copy">
              <div className="commander-section-eyebrow">MISSION OPERATIONS</div>
              <h2>Commander Mission Control</h2>
              <p>
                Review AI priority, create the mission, assign the existing
                field team and vehicle, validate, and dispatch.
              </p>
            </div>
          </div>

          <div
            className={`commander-mission-status ${mission ? "commander-mission-status-created" : "commander-mission-status-pending"
              }`}
          >
            <div className="commander-status-icon">
              {mission ? (
                <CheckCircle2 size={18} strokeWidth={2.3} />
              ) : (
                <Clock3 size={18} strokeWidth={2.2} />
              )}
            </div>
            <div>
              <span>MISSION</span>
              <strong>{mission?.mission_code || "NOT CREATED"}</strong>
            </div>
          </div>
        </div>

        {missionError && (
          <div className="route-alert route-alert-error commander-feedback commander-feedback-error">
            <AlertTriangle size={18} strokeWidth={2.2} />
            <span>{missionError}</span>
          </div>
        )}

        {missionSuccess && (
          <div className="route-alert route-alert-success commander-feedback commander-feedback-success">
            <CheckCircle2 size={18} strokeWidth={2.2} />
            <span>{missionSuccess}</span>
          </div>
        )}

        <div className="commander-kpi-grid">
          <div className="allocation-stat commander-kpi-card commander-kpi-priority">
            <div className="commander-kpi-icon">
              <AlertTriangle size={20} strokeWidth={2.2} />
            </div>
            <div className="commander-kpi-content">
              <span>AI Suggested Priority</span>
              <strong style={{ textTransform: "uppercase" }}>
                {String(aiPriorityLevel).toUpperCase()}
              </strong>
            </div>
          </div>

          <div className="allocation-stat commander-kpi-card commander-kpi-score">
            <div className="commander-kpi-icon">
              <ResourceUtilizationIcon size={20} strokeWidth={2.2} />
            </div>
            <div className="commander-kpi-content">
              <span>AI Priority Score</span>
              <strong>
                {aiPriorityScore == null
                  ? "Calculated on mission creation"
                  : Number(aiPriorityScore).toFixed(2)}
              </strong>
            </div>
          </div>

          <div className="allocation-stat commander-kpi-card commander-kpi-destination">
            <div className="commander-kpi-icon">
              <MapPin size={20} strokeWidth={2.2} />
            </div>
            <div className="commander-kpi-content">
              <span>Destination Zone</span>
              <strong>
                {selectedZone?.name || selectedZone?.zone_name || "—"}
              </strong>
            </div>
          </div>

          <div className="allocation-stat commander-kpi-card commander-kpi-status">
            <div className="commander-kpi-icon">
              <Radio size={20} strokeWidth={2.2} />
            </div>
            <div className="commander-kpi-content">
              <span>Mission Status</span>
              <strong style={{ textTransform: "uppercase" }}>
                {mission?.status
                  ? String(mission.status).replaceAll("_", " ")
                  : "PLANNED"}
              </strong>
            </div>
          </div>
        </div>

        <div className="commander-priority-panel">
          <div className="commander-panel-heading">
            <div className="commander-panel-icon">
              <ResourceUtilizationIcon size={18} strokeWidth={2.2} />
            </div>
            <div>
              <strong>Commander Priority Decision</strong>
              <span>
                Create the mission first, then override the AI priority when operational conditions require it.
              </span>
            </div>
          </div>

          <div className="commander-form-grid">
            <label className="field-group commander-field">
              <span>Commander</span>
              <input
                value={commanderName}
                onChange={(event) => setCommanderName(event.target.value)}
                placeholder="Commander name"
                aria-label="Commander name"
                disabled={!mission}
              />
            </label>

            <label className="field-group commander-field">
              <span>Override Priority</span>
              <select
                value={overrideLevel}
                onChange={(event) => {
                  const value = event.target.value;
                  setOverrideLevel(value);
                  const option = priorityOptions.find((item) => item.value === value);
                  if (option) setOverrideScore(String(option.score));
                }}
                disabled={!mission}
              >
                <option value="">Select priority</option>
                {priorityOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="field-group commander-field">
              <span>Priority Score</span>
              <input
                type="number"
                min="0"
                max="100"
                value={overrideScore}
                onChange={(event) => setOverrideScore(event.target.value)}
                disabled={!mission}
              />
            </label>
          </div>

          <label className="field-group commander-field commander-reason-field">
            <span>Override Reason</span>
            <textarea
              value={overrideReason}
              onChange={(event) => setOverrideReason(event.target.value)}
              rows={3}
              placeholder="Explain why the commander is changing the AI priority."
              aria-label="Override reason"
              disabled={!mission}
            />
          </label>

          <div className="commander-action-row">
            <button
              type="button"
              className="primary-action commander-create-button"
              onClick={createMission}
              disabled={missionLoading || !!mission}
            >
              <CheckCircle2 size={17} strokeWidth={2.2} />
              {missionLoading && !mission ? "Creating Mission..." : "Create Mission"}
            </button>

            <button
              type="button"
              className="secondary-action commander-override-button"
              onClick={overrideMissionPriority}
              disabled={missionLoading || !mission || !overrideLevel}
            >
              <ResourceUtilizationIcon size={17} strokeWidth={2.2} />
              Override Priority
            </button>
          </div>

          {!mission && (
            <div className="commander-helper">
              <Clock3 size={15} strokeWidth={2.1} />
              <span>
                The mission service calculates and stores the authoritative AI priority when the mission is created.
              </span>
            </div>
          )}
        </div>

        {mission && (
          <>
            <div className="commander-assignment-grid">
              <div className="dispatch-card commander-subcard">
                <div className="card-title-row commander-subcard-heading">
                  <div className="section-icon commander-subcard-icon commander-team-icon">
                    <Users size={18} strokeWidth={2.2} />
                  </div>
                  <div>
                    <h2>Field Team</h2>
                    <p>Assign an available operational team.</p>
                  </div>
                </div>

                <label className="field-group commander-field">
                  <span>Select Team</span>
                  <select
                    value={missionTeamId}
                    onChange={(event) => {
                      setMissionTeamId(event.target.value);
                      // Clear any stale assignment warning when the user
                      // switches to another team, including the common
                      // National Rapid Response Team.
                      setMissionError("");
                    }}
                  >
                    <option value="">Select an available team</option>
                    {availableMissionTeams.map((team) => (
                      <option key={getTeamId(team)} value={getTeamId(team)}>
                        {getMissionTeamDisplayName(team)}
                        {team.status ? ` — ${team.status}` : ""}
                      </option>
                    ))}
                  </select>
                </label>

                <button
                  type="button"
                  className="secondary-action commander-wide-action"
                  onClick={assignMissionTeam}
                  disabled={missionLoading || !missionTeamId}
                >
                  <Users size={16} strokeWidth={2.2} />
                  Assign Team
                </button>

                {mission.team_id && (
                  <div className="commander-assigned-note">
                    <CheckCircle2 size={15} strokeWidth={2.2} />
                    <span>
                      Assigned Team ID: <strong>{mission.team_id}</strong>
                    </span>
                  </div>
                )}
              </div>

              <div className="dispatch-card commander-subcard">
                <div className="card-title-row commander-subcard-heading">
                  <div className="section-icon commander-subcard-icon commander-vehicle-icon">
                    <Truck size={18} strokeWidth={2.2} />
                  </div>
                  <div>
                    <h2>Vehicle</h2>
                    <p>Use the selected vehicle.</p>
                  </div>
                </div>

                <label className="field-group commander-field">
                  <span>Selected Vehicle</span>
                  <select
                    value={missionVehicleId}
                    onChange={(event) => setMissionVehicleId(event.target.value)}
                  >
                    <option value="">Select existing vehicle</option>
                    {dispatchVehicles.map((vehicle) => (
                      <option key={vehicle.vehicle_id} value={vehicle.vehicle_id}>
                        {vehicle.vehicle_code || `Vehicle ${vehicle.vehicle_id}`}
                        {vehicle.vehicle_type ? ` — ${vehicle.vehicle_type}` : ""}
                        {(vehicle.quantity_used ??
                          vehicle.selected_quantity ??
                          vehicle.available_quantity ??
                          vehicle.quantity) != null
                          ? ` — Qty ${vehicle.quantity_used ??
                          vehicle.selected_quantity ??
                          vehicle.available_quantity ??
                          vehicle.quantity}`
                          : ""}
                      </option>
                    ))}
                  </select>
                </label>

                <button
                  type="button"
                  className="secondary-action commander-wide-action"
                  onClick={assignMissionVehicle}
                  disabled={missionLoading || !missionVehicleId || !dispatchVehicles.length}
                >
                  <Truck size={16} strokeWidth={2.2} />
                  Assign Vehicle
                </button>

                {!dispatchVehicles.length && (
                  <div className="commander-empty-note">
                    No existing vehicle is available for this mission.
                  </div>
                )}
              </div>
            </div>

            <div className="commander-validation-panel">
              <div className="commander-validation-heading">
                <div className="commander-validation-title">
                  <div className="commander-panel-icon commander-validation-icon">
                    <CheckCircle2 size={18} strokeWidth={2.2} />
                  </div>
                  <div>
                    <strong>Mission Validation</strong>
                    <span>
                      Validate allocation, route, depot, team, vehicle and priority before dispatch.
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  className="primary-action commander-validate-button"
                  onClick={validateMission}
                  disabled={missionLoading}
                >
                  <CheckCircle2 size={16} strokeWidth={2.2} />
                  Validate Mission
                </button>
              </div>

              {dispatchValidation && (
                <>
                  <div className="commander-validation-grid">
                    {[
                      ["Priority", "priority"],
                      ["Team", "team"],
                      ["Vehicle", "vehicle"],
                      ["Allocation", "allocation"],
                      ["Route", "route"],
                      ["Depot", "depot"],
                    ].map(([label, key]) => {
                      const passed = dispatchValidation?.checks?.[key];

                      return (
                        <div
                          key={key}
                          className={`allocation-stat commander-check-card ${passed ? "stat-success" : "stat-warning"
                            }`}
                        >
                          <div className="commander-check-icon">
                            {passed ? (
                              <CheckCircle2 size={16} strokeWidth={2.2} />
                            ) : (
                              <AlertTriangle size={16} strokeWidth={2.2} />
                            )}
                          </div>
                          <span>{label}</span>
                          <strong>{passed ? "PASS" : "FAIL"}</strong>
                        </div>
                      );
                    })}
                  </div>

                  <div
                    className={`commander-dispatch-readiness ${dispatchValidation.ready_for_dispatch
                      ? "commander-ready"
                      : "commander-not-ready"
                      }`}
                  >
                    <div className="commander-readiness-icon">
                      {dispatchValidation.ready_for_dispatch ? (
                        <CheckCircle2 size={18} strokeWidth={2.3} />
                      ) : (
                        <AlertTriangle size={18} strokeWidth={2.3} />
                      )}
                    </div>
                    <div>
                      <strong>
                        {dispatchValidation.ready_for_dispatch
                          ? "READY FOR DISPATCH"
                          : "NOT READY FOR DISPATCH"}
                      </strong>
                      {dispatchValidation.errors?.length > 0 && (
                        <span>{dispatchValidation.errors.join(" • ")}</span>
                      )}
                    </div>
                  </div>

                  {dispatchValidation.ready_for_dispatch && (
                    <button
                      type="button"
                      className="primary-action commander-dispatch-button"
                      onClick={dispatchMission}
                      disabled={missionLoading}
                    >
                      <Navigation size={16} strokeWidth={2.2} />
                      Dispatch Mission
                    </button>
                  )}
                </>
              )}
            </div>

            <div className="commander-data-protection">
              <div className="commander-data-protection-icon">
                <CheckCircle2 size={17} strokeWidth={2.2} />
              </div>
              <div>
                <strong>Data protection</strong>
                <span>
                  Mission Control consumes the confirmed allocation and existing routing/vehicle results. It does not modify allocation quantities, allocation history, or the optimized route.
                </span>
              </div>
            </div>

            {mission.status && (
              <div className="commander-status-actions">
                {mission.status === "dispatched" && (
                  <button
                    type="button"
                    className="secondary-action"
                    onClick={() => updateMissionStatus("in_transit")}
                    disabled={missionLoading}
                  >
                    <Navigation size={16} strokeWidth={2.2} />
                    Mark In Transit
                  </button>
                )}

                {mission.status === "in_transit" && (
                  <button
                    type="button"
                    className="secondary-action"
                    onClick={() => updateMissionStatus("delivered")}
                    disabled={missionLoading}
                  >
                    <CheckCircle2 size={16} strokeWidth={2.2} />
                    Mark Delivered
                  </button>
                )}

                {trackingData && (
                  <div className="allocation-stat commander-tracking-stat">
                    <Radio size={16} strokeWidth={2.2} />
                    <div>
                      <span>Tracking Status</span>
                      <strong>
                        {String(
                          trackingData.status || mission.status
                        ).replaceAll("_", " ").toUpperCase()}
                      </strong>
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </section>


      {/* ======================================================
          CONFIRMED ALLOCATION
         ====================================================== */}

      <section className="allocation-card">

        <div className="allocation-header">

          <div className="card-title-row">

            <div className="section-icon">
              <Package size={18} />
            </div>

            <div>
              <h2>
                Confirmed Allocation
              </h2>

              <p>
                Confirmed resources ready for dispatch.
                Routing only consumes these allocations.
              </p>
            </div>

          </div>

          <div className="allocation-stat stat-success">
            <span>Allocation Records</span>
            <strong>{allocationRecordCount}</strong>
          </div>

        </div>

        {loadingAllocations ? (

          <div className="allocation-empty">
            <Package size={28} />
            <strong>Loading confirmed allocations...</strong>
            <span>
              Reading existing confirmed allocation history.
            </span>
          </div>

        ) : confirmedAllocations.length === 0 ? (

          <div className="allocation-empty">
            <Package size={28} />
            <strong>No confirmed allocation for this zone</strong>
            <span>
              Complete and confirm the allocation before dispatch routing.
            </span>
          </div>

        ) : (

          <>
            <div className="allocation-top-grid">

              <div className="allocation-stat stat-success">
                <span>Status</span>
                <strong>Confirmed</strong>
              </div>

              <div className="allocation-stat">
                <span>Allocation Records</span>
                <strong>{allocationRecordCount}</strong>
              </div>

              <div className="allocation-stat">
                <span>Resource Types</span>
                <strong>
                  {new Set(
                    confirmedAllocations.map(
                      (item) =>
                        item?.resource_id ??
                        item?.resource_name ??
                        item?.category
                    )
                  ).size}
                </strong>
              </div>

              <div className="allocation-stat">
                <span>Total Quantity</span>
                <strong>{formatNumber(totalAllocatedQuantity)}</strong>
              </div>

            </div>

            {/* ======================================================
                RESOURCE ALLOCATION VISUALIZATION
                Read-only visualization of accepted results.
               ====================================================== */}
            <div
              style={{
                marginTop: "16px",
                padding: "16px",
                border: "1px solid var(--border-color, #dfe5ee)",
                borderRadius: "12px",
                background: "var(--surface-secondary, #f8fafc)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "12px",
                  marginBottom: "14px",
                  flexWrap: "wrap",
                }}
              >
                <div>
                  <strong style={{ fontSize: "15px" }}>
                    Resource Allocation
                  </strong>
                  <div
                    style={{
                      marginTop: "3px",
                      fontSize: "12px",
                      color: "var(--text-secondary, #64748b)",
                    }}
                  >
                    Accepted allocation results for the selected zone.
                  </div>
                </div>
              </div>

              {(() => {
                const categoryTotals = {
                  Food: 0,
                  Water: 0,
                  "Medical Kits": 0,
                  Shelter: 0,
                  "Other resources": 0,
                };

                confirmedAllocations.forEach((item) => {
                  const quantity = Number(
                    item?.allocated_quantity ??
                    item?.quantity ??
                    0
                  ) || 0;

                  const source = `${item?.category || ""} ${item?.resource_name || ""}`
                    .toLowerCase()
                    .trim();

                  if (source.includes("food") || source.includes("ration")) {
                    categoryTotals.Food += quantity;
                  } else if (source.includes("water")) {
                    categoryTotals.Water += quantity;
                  } else if (
                    source.includes("medical") ||
                    source.includes("medicine") ||
                    source.includes("health") ||
                    source.includes("kit")
                  ) {
                    categoryTotals["Medical Kits"] += quantity;
                  } else if (source.includes("shelter") || source.includes("tent")) {
                    categoryTotals.Shelter += quantity;
                  } else {
                    categoryTotals["Other resources"] += quantity;
                  }
                });

                const rows = Object.entries(categoryTotals);
                const maxValue = Math.max(
                  ...rows.map(([, value]) => value),
                  1
                );

                return (
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "minmax(0, 1fr) minmax(220px, 0.42fr)",
                      gap: "16px",
                    }}
                  >
                    <div>
                      {rows.map(([label, value]) => (
                        <div key={label} style={{ marginBottom: "12px" }}>
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              gap: "12px",
                              marginBottom: "6px",
                              fontSize: "12px",
                            }}
                          >
                            <span style={{ fontWeight: 600 }}>{label}</span>
                            <strong>{formatNumber(value)}</strong>
                          </div>
                          <div
                            style={{
                              height: "8px",
                              borderRadius: "999px",
                              background: "var(--border-color, #e2e8f0)",
                              overflow: "hidden",
                            }}
                          >
                            <div
                              style={{
                                width: `${Math.max((value / maxValue) * 100, value > 0 ? 3 : 0)}%`,
                                height: "100%",
                                borderRadius: "999px",
                                background: "#2563eb",
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>

                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1fr",
                        gap: "8px",
                      }}
                    >
                      <div className="allocation-stat stat-success">
                        <span>Confirmed Quantity</span>
                        <strong>{formatNumber(totalAllocatedQuantity)}</strong>
                      </div>
                      <div className="allocation-stat">
                        <span>Resource Categories</span>
                        <strong>
                          {rows.filter(([, value]) => value > 0).length}
                        </strong>
                      </div>
                      <div className="allocation-stat">
                        <span>Allocation Records</span>
                        <strong>{allocationRecordCount}</strong>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="demand-table-wrapper">
              <table className="demand-table">
                <thead>
                  <tr>
                    <th>Resource</th>
                    <th>Category</th>
                    <th>Quantity</th>
                    <th>Unit</th>
                    <th>Source Depot</th>
                    <th>Status</th>
                  </tr>
                </thead>

                <tbody>
                  {confirmedAllocations.map((item, index) => (
                    <tr
                      key={
                        item?.id ??
                        `${item?.resource_id}-${index}`
                      }
                    >
                      <td>
                        {item?.resource_name ||
                          `Resource ${item?.resource_id ?? ""}`}
                      </td>

                      <td>
                        {item?.category || "—"}
                      </td>

                      <td>
                        {formatNumber(
                          item?.allocated_quantity ??
                          item?.quantity ??
                          0
                        )}
                      </td>

                      <td>
                        {item?.unit || "units"}
                      </td>

                      <td>
                        {getSourceDepotName(item)}
                      </td>

                      <td className="fulfilled-value">
                        {item?.status || "Allocated"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

      </section>


      {/* ======================================================
          DISPATCH DETAILS
         ====================================================== */}

      {confirmedAllocations.length > 0 && (

        <section className="dispatch-grid">

          {/* ==================================================
              ALLOCATION SOURCES
              Full-width read-only source summary
             ================================================== */}

          <div className="dispatch-card allocation-sources-card">

            <div className="card-title-row allocation-sources-header">

              <div className="section-icon">
                <Truck size={18} />
              </div>

              <div>
                <h2>Allocation Sources</h2>
                <p>
                  Source depots and quantities from the confirmed allocation.
                </p>
              </div>

              <div className="allocation-source-status">
                <span>ALLOCATION STATUS</span>
                <strong>CONFIRMED</strong>
              </div>

            </div>

            {(() => {
              const groupedSources = Array.from(
                new Map(
                  confirmedAllocations.map((item) => {
                    const sourceId = getSourceDepotId(item);
                    const rawSourceName = getSourceDepotName(item);
                    const sourceName =
                      rawSourceName && rawSourceName !== "—"
                        ? rawSourceName
                        : null;

                    const key =
                      sourceId ??
                      (sourceName || "unavailable");

                    return [
                      key,
                      {
                        depot_id: sourceId,
                        depot_name: sourceName,
                        records: confirmedAllocations.filter((source) => {
                          const sourceIdValue = getSourceDepotId(source);
                          const sourceNameValue = getSourceDepotName(source);
                          const normalizedSourceName =
                            sourceNameValue && sourceNameValue !== "—"
                              ? sourceNameValue
                              : null;

                          const sourceKey =
                            sourceIdValue ??
                            (normalizedSourceName || "unavailable");

                          return String(sourceKey) === String(key);
                        }),
                      },
                    ];
                  })
                ).values()
              );

              const totalSourceQuantity = confirmedAllocations.reduce(
                (sum, item) =>
                  sum +
                  Number(
                    item?.allocated_quantity ??
                    item?.quantity ??
                    0
                  ),
                0
              );

              const totalSourceRecords =
                confirmedAllocations.length;

              const sourceResourceTypes = new Set(
                confirmedAllocations
                  .map(
                    (item) =>
                      item?.resource_id ??
                      item?.resource_name ??
                      item?.category
                  )
                  .filter((value) => value != null)
              ).size;

              return (
                <>
                  <div className="allocation-source-list">
                    {groupedSources.map((depot, index) => {
                      const depotQuantity =
                        depot.records.reduce(
                          (sum, item) =>
                            sum +
                            Number(
                              item?.allocated_quantity ??
                              item?.quantity ??
                              0
                            ),
                          0
                        );

                      const depotRecordCount =
                        depot.records.length;

                      const hasDepot =
                        Boolean(depot.depot_name) ||
                        Boolean(depot.depot_id);

                      return (
                        <div
                          className={`allocation-source-row ${hasDepot
                            ? "allocation-source-row-confirmed"
                            : "allocation-source-row-unresolved"
                            }`}
                          key={
                            depot.depot_id ??
                            depot.depot_name ??
                            `source-${index}`
                          }
                        >
                          <div className="allocation-source-main">
                            <div className="allocation-source-icon">
                              <MapPin size={18} />
                            </div>

                            <div className="allocation-source-info">
                              <span className="allocation-source-label">
                                SOURCE DEPOT
                              </span>

                              <strong>
                                {hasDepot
                                  ? depot.depot_name ||
                                  `Depot ${depot.depot_id}`
                                  : "Depot information unavailable"}
                              </strong>

                              <small>
                                {hasDepot
                                  ? depot.depot_id
                                    ? `Depot ID ${depot.depot_id}`
                                    : "Confirmed allocation source"
                                  : "No depot metadata is present in the confirmed allocation records"}
                              </small>
                            </div>
                          </div>

                          <div className="allocation-source-meta">
                            <div>
                              <span>RECORDS</span>
                              <strong>
                                {formatNumber(
                                  depotRecordCount
                                )}
                              </strong>
                            </div>

                            <div className="allocation-source-quantity">
                              <span>TOTAL QUANTITY</span>
                              <strong>
                                {formatNumber(
                                  depotQuantity
                                )}
                              </strong>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              );
            })()}

          </div>

        </section>

      )}


      {/* ======================================================
          OPERATIONAL STATISTICS & KPIs
         ====================================================== */}
      <section
        className="allocation-card operational-statistics-section"
        style={{ marginTop: "18px" }}
      >
        <div className="operational-statistics-header">
          <div className="operational-statistics-title">
            <div className="operational-statistics-icon">
              <Radio size={19} />
            </div>

            <div className="operational-statistics-heading-copy">
              <span className="operational-statistics-eyebrow">
                LIVE OPERATIONS
              </span>
              <h2>Operational Statistics</h2>
            </div>
          </div>

          <div className="operational-data-source">
            <div className="operational-data-source-icon">
              <Radio size={14} />
            </div>
            <div>
              <span>DATA SOURCE</span>
              <strong>LIVE PROJECT DATA</strong>
            </div>
          </div>
        </div>

        <div className="operational-kpi-grid">
          <div className="operational-kpi-card operational-kpi-blue">
            <div className="operational-kpi-icon">
              <Package size={19} />
            </div>
            <div className="operational-kpi-content">
              <span>Total Resources Deployed</span>
              <strong>
                {formatNumber(
                  operationalStatistics.totalResourcesDeployed
                )}
              </strong>
              <small>Confirmed allocation quantities</small>
            </div>
          </div>

          <div className="operational-kpi-card operational-kpi-green">
            <div className="operational-kpi-icon">
              <CheckCircle2 size={19} />
            </div>
            <div className="operational-kpi-content">
              <span>Delivery Performance</span>
              <strong>
                {operationalStatistics.totalMissionCount > 0
                  ? `${operationalStatistics.deliveryPerformance.toFixed(1)}%`
                  : "—"}
              </strong>
              <small>
                {formatNumber(operationalStatistics.completedMissionCount)} of{" "}
                {formatNumber(operationalStatistics.totalMissionCount)} missions
                delivered/completed
              </small>
            </div>
          </div>

          <div className="operational-kpi-card operational-kpi-amber">
            <div className="operational-kpi-icon">
              <MapPin size={19} />
            </div>
            <div className="operational-kpi-content">
              <span>Coverage Achieved</span>
              <strong>
                {zones.filter(
                  (zone) => Number(zone?.is_active ?? 1) === 1
                ).length > 0
                  ? `${operationalStatistics.coverageAchieved.toFixed(1)}%`
                  : "—"}
              </strong>
              <small>Active zones reached by delivered/completed missions</small>
            </div>
          </div>

          <div className="operational-kpi-card operational-kpi-violet">
            <div className="operational-kpi-icon">
              <Clock3 size={19} />
            </div>
            <div className="operational-kpi-content">
              <span>Average Delivery Time</span>
              <strong>
                {operationalStatistics.averageDeliveryTime > 0
                  ? `${operationalStatistics.averageDeliveryTime.toFixed(1)} min`
                  : "—"}
              </strong>
              <small>Started to completed mission duration</small>
            </div>
          </div>

          <div className="operational-kpi-card operational-kpi-cyan">
            <div className="operational-kpi-icon">
              <ResourceUtilizationIcon size={19} />
            </div>
            <div className="operational-kpi-content">
              <span>Resource Utilization</span>
              <strong>
                {operationalStatistics.resourceCategoryCount > 0
                  ? `${operationalStatistics.totalResourceUtilization.toFixed(1)}%`
                  : "—"}
              </strong>
              <small>Average utilization across resource categories</small>
            </div>
          </div>
        </div>
      </section>


      {/* ======================================================
          POST-EVENT ANALYTICS
          Read-only historical analytics — presentation only.
         ====================================================== */}
      <section className="allocation-card post-event-analytics-card">
        <div className="post-event-analytics-header">
          <div className="post-event-analytics-title-wrap">
            <div className="post-event-analytics-icon post-event-analytics-icon-primary">
              <History size={19} strokeWidth={2.2} />
            </div>
            <div>
              <div className="post-event-analytics-eyebrow">
                HISTORICAL PERFORMANCE
              </div>
              <h2>Post-Event Analytics</h2>
            </div>
          </div>

          <div className="post-event-source-badge">
            <div className="post-event-source-icon">
              <ShieldCheck size={16} />
            </div>
            <div>
              <span>ANALYTICS SOURCE</span>
              <strong>HISTORICAL PROJECT DATA</strong>
            </div>
          </div>
        </div>

        <div className="post-event-kpi-grid post-event-kpi-grid-primary">
          <div className="post-event-kpi-card post-event-kpi-blue">
            <div className="post-event-kpi-topline">
              <div className="post-event-kpi-icon">
                <Activity size={17} />
              </div>
              <span>MISSION VOLUME</span>
            </div>
            <strong>{formatNumber(postEventAnalytics.totalMissions)}</strong>
            <small>Existing mission records</small>
          </div>

          <div className="post-event-kpi-card post-event-kpi-green">
            <div className="post-event-kpi-topline">
              <div className="post-event-kpi-icon">
                <CheckCircle2 size={17} />
              </div>
              <span>DELIVERED</span>
            </div>
            <strong>{formatNumber(postEventAnalytics.deliveredMissions)}</strong>
            <small>Completed / delivered status</small>
          </div>

          <div className="post-event-kpi-card post-event-kpi-amber">
            <div className="post-event-kpi-topline">
              <div className="post-event-kpi-icon">
                <Timer size={17} />
              </div>
              <span>DELAYED</span>
            </div>
            <strong>{formatNumber(postEventAnalytics.delayedMissions)}</strong>
            <small>Existing delayed records</small>
          </div>

          <div className="post-event-kpi-card post-event-kpi-red">
            <div className="post-event-kpi-topline">
              <div className="post-event-kpi-icon">
                <AlertTriangle size={17} />
              </div>
              <span>FAILED</span>
            </div>
            <strong>{formatNumber(postEventAnalytics.failedMissions)}</strong>
            <small>Existing failed records</small>
          </div>

          <div className="post-event-kpi-card post-event-kpi-purple">
            <div className="post-event-kpi-topline">
              <div className="post-event-kpi-icon">
                <Clock3 size={17} />
              </div>
              <span>AVG. MISSION DURATION</span>
            </div>
            <strong>
              {postEventAnalytics.averageMissionDuration > 0
                ? `${postEventAnalytics.averageMissionDuration.toFixed(1)} min`
                : "—"}
            </strong>
            <small>Started → completed</small>
          </div>
        </div>

        {postEventAnalytics.zoneCoverage.length > 0 && (
          <div className="post-event-data-block">
            <div className="post-event-data-heading">
              <div className="post-event-data-title">
                <div className="post-event-data-icon post-event-data-icon-blue">
                  <MapPin size={16} />
                </div>
                <div>
                  <h3>Zone-wise Resource Coverage</h3>
                </div>
              </div>
              <span className="post-event-record-count">
                {postEventAnalytics.zoneCoverage.length} zones
              </span>
            </div>

            <div className="post-event-table-shell">
              <div className="post-event-table-scroll">
                <table className="demand-table selected-vehicles-table post-event-table">
                  <thead>
                    <tr>
                      <th>ZONE</th>
                      <th>ALLOCATED</th>
                      <th>SERVICE STATUS</th>
                      <th>COVERAGE</th>
                    </tr>
                  </thead>
                  <tbody>
                    {postEventAnalytics.zoneCoverage.map((item) => (
                      <tr key={String(item.zoneId)}>
                        <td>
                          <div className="post-event-zone-cell">
                            <span className="post-event-row-dot" />
                            <strong>{item.zoneName}</strong>
                          </div>
                        </td>
                        <td className="post-event-number-cell">
                          {formatNumber(item.allocated)}
                        </td>
                        <td>
                          <span
                            className={`post-event-status-badge ${item.serviceStatus === "SERVED"
                              ? "post-event-status-served"
                              : "post-event-status-pending"
                              }`}
                          >
                            {item.serviceStatus === "SERVED" ? (
                              <CheckCircle2 size={13} />
                            ) : (
                              <Clock3 size={13} />
                            )}
                            {item.serviceStatus}
                          </span>
                        </td>
                        <td>
                          <div className="post-event-progress-cell">
                            <div className="post-event-progress-track">
                              <span
                                className="post-event-progress-fill"
                                style={{
                                  width: `${Math.min(
                                    Math.max(Number(item.coverage) || 0,
                                      0),
                                    100
                                  )}%`,
                                  background: "#2563eb"
                                }}
                              />
                            </div>
                            <strong>{item.coverage.toFixed(1)}%</strong>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}




      </section>

      {/* ======================================================
          ZONE-WISE OPERATIONAL ANALYTICS
          Presentation-only UI layer.
          Existing zone analytics data/calculations remain unchanged.
         ====================================================== */}
      <section className="allocation-card zone-analytics-section">
        <div className="zone-analytics-header">
          <div className="zone-analytics-title-group">
            <div className="zone-analytics-title-icon">
              <MapPin size={19} />
            </div>

            <div className="zone-analytics-title-copy">
              <div className="zone-analytics-eyebrow">
                OPERATIONAL OVERVIEW
              </div>
              <h2>Zone-Wise Operational Analytics</h2>
            </div>
          </div>

          <div className="zone-analytics-source">
            <div className="zone-analytics-source-icon">
              <Radio size={15} />
            </div>
            <div>
              <span>ANALYTICS SOURCE</span>
              <strong>LIVE PROJECT DATA</strong>
            </div>
            <div className="zone-analytics-live-dot" />
          </div>
        </div>



        {zoneWiseOperationalAnalytics.length > 0 ? (
          <div className="zone-analytics-table-shell">
            <div className="zone-analytics-table-head">
              <div className="zone-analytics-table-title">
                <div className="zone-table-icon">
                  <Activity size={15} />
                </div>
                <div>
                  <strong>Zone Operational Status</strong>
                </div>
              </div>

              <div className="zone-analytics-record-pill">
                {formatNumber(zoneWiseOperationalAnalytics.length)} ZONES
              </div>
            </div>

            <div className="zone-analytics-table-scroll">
              <table className="zone-analytics-table">
                <thead>
                  <tr>
                    <th>ZONE</th>
                    <th>DISASTER TYPE</th>
                    <th>PRIORITY</th>
                    <th>AFFECTED</th>
                    <th>ALLOCATED</th>
                    <th>PREDICTED DEMAND</th>
                    <th>STATUS</th>
                  </tr>
                </thead>

                <tbody>
                  {zoneWiseOperationalAnalytics.map((item, index) => {
                    const normalizedStatus = String(
                      item.missionStatus || "NO MISSION"
                    )
                      .trim()
                      .toLowerCase()
                      .replaceAll(" ", "_");

                    const statusClass =
                      normalizedStatus === "delivered" ||
                        normalizedStatus === "completed"
                        ? "zone-status-success"
                        : normalizedStatus === "failed"
                          ? "zone-status-danger"
                          : normalizedStatus === "delayed"
                            ? "zone-status-warning"
                            : normalizedStatus === "no_mission"
                              ? "zone-status-neutral"
                              : "zone-status-planned";

                    return (
                      <tr
                        key={item.zoneId}
                        className="zone-analytics-row"
                        style={{
                          "--zone-row-delay": `${index * 28}ms`,
                        }}
                      >
                        <td className="zone-cell-primary">
                          <div className="zone-name-wrap">
                            <span className="zone-row-marker" />
                            <div>
                              <strong>{item.zoneName}</strong>
                              <small>Zone ID {item.zoneId}</small>
                            </div>
                          </div>
                        </td>

                        <td>
                          <span className="zone-disaster-chip">
                            {item.disasterType || "—"}
                          </span>
                        </td>

                        <td>
                          <span
                            className={`zone-priority-badge ${getRiskClass(
                              item.priority || "low"
                            )}`}
                          >
                            <span className="zone-priority-dot" />
                            {item.priority
                              ? String(item.priority).toUpperCase()
                              : "—"}
                          </span>
                        </td>

                        <td className="zone-number-cell">
                          {formatNumber(item.affectedPopulation)}
                        </td>

                        <td className="zone-number-cell zone-allocated-value">
                          {formatNumber(item.allocatedResources)}
                        </td>

                        <td className="zone-number-cell">
                          {zoneDemandLoading && item.predictedDemand === null
                            ? "Loading…"
                            : item.predictedDemand === null
                              ? "—"
                              : formatNumber(item.predictedDemand)}
                        </td>

                        <td>
                          <span
                            className={`zone-status-pill ${statusClass}`}
                          >
                            <span className="zone-status-dot" />
                            {item.missionStatus}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="zone-analytics-empty">
            <div className="zone-analytics-empty-icon">
              <MapPin size={20} />
            </div>
            <strong>No existing zone records</strong>
            <span>
              No existing zone records are available for operational analytics.
            </span>
          </div>
        )}

        {zoneDemandError && (
          <div className="zone-analytics-demand-note">
            <AlertTriangle size={15} />
            <div>
              <strong>Demand forecast</strong>
              <span>{zoneDemandError}</span>
            </div>
          </div>
        )}
      </section>

      {/* ============================================================
          DELIVERY PERFORMANCE ANALYTICS
         ============================================================ */}
      <section className="route-control-card analytics-section analytics-delivery-section">
        <div className="analytics-section-header">
          <div className="analytics-section-icon analytics-icon-blue">
            <Clock3 size={20} strokeWidth={2.2} />
          </div>
          <div className="analytics-section-copy">
            <span className="analytics-section-eyebrow">MISSION PERFORMANCE</span>
            <h2>Delivery Performance Analytics</h2>

          </div>
        </div>

        <div
          className="analytics-kpi-grid analytics-delivery-grid"
          style={{
            /* UI-only font sizing for the delivery KPI section. */
            "--delivery-kpi-label-size": "13px",
            "--delivery-kpi-value-size": "28px",
            "--delivery-kpi-description-size": "13px",
          }}
        >
          <div className="analytics-kpi-card">
            <div className="analytics-kpi-icon">
              <Target size={18} />
            </div>
            <div className="analytics-kpi-content">
              <span className="analytics-kpi-label" style={{ fontSize: "var(--delivery-kpi-label-size)" }}>TOTAL MISSIONS</span>
              <strong style={{ fontSize: "var(--delivery-kpi-value-size)" }}>{formatNumber(deliveryPerformanceAnalytics.total)}</strong>
              <small style={{ fontSize: "var(--delivery-kpi-description-size)" }}>Existing mission records</small>
            </div>
          </div>

          <div className="analytics-kpi-card">
            <div className="analytics-kpi-icon">
              <Navigation size={18} />
            </div>
            <div className="analytics-kpi-content">
              <span className="analytics-kpi-label" style={{ fontSize: "var(--delivery-kpi-label-size)" }}>DISPATCHED</span>
              <strong style={{ fontSize: "var(--delivery-kpi-value-size)" }}>{formatNumber(deliveryPerformanceAnalytics.dispatched)}</strong>
              <small style={{ fontSize: "var(--delivery-kpi-description-size)" }}>Current status: dispatched</small>
            </div>
          </div>

          <div className="analytics-kpi-card">
            <div className="analytics-kpi-icon">
              <Truck size={18} />
            </div>
            <div className="analytics-kpi-content">
              <span className="analytics-kpi-label" style={{ fontSize: "var(--delivery-kpi-label-size)" }}>IN TRANSIT</span>
              <strong style={{ fontSize: "var(--delivery-kpi-value-size)" }}>{formatNumber(deliveryPerformanceAnalytics.inTransit)}</strong>
              <small style={{ fontSize: "var(--delivery-kpi-description-size)" }}>Current status: in transit</small>
            </div>
          </div>

          <div className="analytics-kpi-card analytics-kpi-success">
            <div className="analytics-kpi-icon">
              <CheckCircle2 size={18} />
            </div>
            <div className="analytics-kpi-content">
              <span className="analytics-kpi-label" style={{ fontSize: "var(--delivery-kpi-label-size)" }}>DELIVERED</span>
              <strong style={{ fontSize: "var(--delivery-kpi-value-size)" }}>{formatNumber(deliveryPerformanceAnalytics.delivered)}</strong>
              <small style={{ fontSize: "var(--delivery-kpi-description-size)" }}>Delivered / completed missions</small>
            </div>
          </div>

          <div className="analytics-kpi-card analytics-kpi-warning">
            <div className="analytics-kpi-icon">
              <AlertTriangle size={18} />
            </div>
            <div className="analytics-kpi-content">
              <span className="analytics-kpi-label" style={{ fontSize: "var(--delivery-kpi-label-size)" }}>DELAYED</span>
              <strong style={{ fontSize: "var(--delivery-kpi-value-size)" }}>{formatNumber(deliveryPerformanceAnalytics.delayed)}</strong>
              <small style={{ fontSize: "var(--delivery-kpi-description-size)" }}>Only when delayed status exists</small>
            </div>
          </div>

          <div className="analytics-kpi-card analytics-kpi-danger">
            <div className="analytics-kpi-icon">
              <Activity size={18} />
            </div>
            <div className="analytics-kpi-content">
              <span className="analytics-kpi-label" style={{ fontSize: "var(--delivery-kpi-label-size)" }}>FAILED / CANCELLED</span>
              <strong style={{ fontSize: "var(--delivery-kpi-value-size)" }}>{formatNumber(deliveryPerformanceAnalytics.failed)}</strong>
              <small style={{ fontSize: "var(--delivery-kpi-description-size)" }}>Failed or cancelled missions</small>
            </div>
          </div>

          <div className="analytics-kpi-card">
            <div className="analytics-kpi-icon">
              <Timer size={18} />
            </div>
            <div className="analytics-kpi-content">
              <span className="analytics-kpi-label" style={{ fontSize: "var(--delivery-kpi-label-size)" }}>AVERAGE DELIVERY TIME</span>
              <strong style={{ fontSize: "var(--delivery-kpi-value-size)" }}>
                {deliveryPerformanceAnalytics.averageDeliveryTime !== null
                  ? `${deliveryPerformanceAnalytics.averageDeliveryTime.toFixed(1)} min`
                  : "—"}
              </strong>
              <small style={{ fontSize: "var(--delivery-kpi-description-size)" }}>
                {deliveryPerformanceAnalytics.timedMissionCount > 0
                  ? `${formatNumber(
                    deliveryPerformanceAnalytics.timedMissionCount
                  )} missions with valid timestamps`
                  : "Started → completed timestamp unavailable"}
              </small>
            </div>
          </div>

          <div className="analytics-kpi-card analytics-kpi-neutral">
            <div className="analytics-kpi-icon">
              <Clock3 size={18} />
            </div>
            <div className="analytics-kpi-content">
              <span className="analytics-kpi-label" style={{ fontSize: "var(--delivery-kpi-label-size)" }}>ON-TIME RATE</span>
              <strong style={{ fontSize: "var(--delivery-kpi-value-size)" }}>
                {deliveryPerformanceAnalytics.onTimeRate !== null
                  ? `${deliveryPerformanceAnalytics.onTimeRate.toFixed(1)}%`
                  : "N/A"}
              </strong>
              <small style={{ fontSize: "var(--delivery-kpi-description-size)" }}>No delivery SLA / deadline exists in current data</small>
            </div>
          </div>
        </div>
      </section>

      {/* ============================================================
          RESOURCE UTILIZATION ANALYTICS
         ============================================================ */}
      <section className="route-control-card analytics-section analytics-resource-section">
        <div className="analytics-section-header">
          <div className="analytics-section-icon analytics-icon-indigo">
            <ResourceUtilizationIcon size={20} strokeWidth={2.2} />
          </div>
          <div className="analytics-section-copy">
            <span className="analytics-section-eyebrow">RESOURCE OPERATIONS</span>
            <h2>Resource Utilization Analytics</h2>
            <p>
              Available, allocated, dispatched, delivered, remaining and
              utilization from existing operational records.
            </p>
          </div>
        </div>

        <div className="analytics-resource-summary">
          <div className="analytics-summary-card">
            <div className="analytics-summary-icon">
              <Package size={18} />
            </div>
            <div>
              <span>AVAILABLE</span>
              <strong>{formatNumber(resourceUtilizationTotals.available)}</strong>
              <small>Current resource inventory</small>
            </div>
          </div>

          <div className="analytics-summary-card">
            <div className="analytics-summary-icon">
              <Target size={18} />
            </div>
            <div>
              <span>ALLOCATED</span>
              <strong>{formatNumber(resourceUtilizationTotals.allocated)}</strong>
              <small>Confirmed allocation history</small>
            </div>
          </div>

          <div className="analytics-summary-card">
            <div className="analytics-summary-icon">
              <Truck size={18} />
            </div>
            <div>
              <span>DISPATCHED</span>
              <strong>{formatNumber(resourceUtilizationTotals.dispatched)}</strong>
              <small>Existing deployed quantity</small>
            </div>
          </div>

          <div className="analytics-summary-card analytics-summary-success">
            <div className="analytics-summary-icon">
              <CheckCircle2 size={18} />
            </div>
            <div>
              <span>DELIVERED</span>
              <strong>{formatNumber(resourceUtilizationTotals.delivered)}</strong>
              <small>Unique mission-linked allocations</small>
            </div>
          </div>

          <div className="analytics-summary-card">
            <div className="analytics-summary-icon">
              <History size={18} />
            </div>
            <div>
              <span>REMAINING</span>
              <strong>{formatNumber(resourceUtilizationTotals.remaining)}</strong>
              <small>Available inventory minus dispatched quantity</small>
            </div>
          </div>
        </div>

        {resourceUtilizationAnalytics.length > 0 ? (
          <div className="analytics-resource-table-wrap">
            <table className="analytics-resource-table">
              <thead>
                <tr>
                  <th>RESOURCE</th>
                  <th>AVAILABLE</th>
                  <th>ALLOCATED</th>
                  <th>DISPATCHED</th>
                  <th>DELIVERED</th>
                  <th>REMAINING</th>
                  <th>UTILIZATION</th>
                  <th>STATUS</th>
                </tr>
              </thead>
              <tbody>
                {resourceUtilizationAnalytics.map((item) => {
                  const utilization = Math.min(
                    Math.max(Number(item.utilizationPct || 0), 0),
                    100
                  );
                  const status = String(item.status || "healthy").toLowerCase();
                  const statusClass =
                    status === "critical"
                      ? "critical"
                      : status === "warning"
                        ? "warning"
                        : "healthy";

                  return (
                    <tr key={item.category}>
                      <td>
                        <div className="analytics-resource-name">
                          <span className="analytics-resource-row-icon">
                            <Package size={16} />
                          </span>
                          <strong>{String(item.category).toUpperCase()}</strong>
                        </div>
                      </td>
                      <td>{formatNumber(item.available)}</td>
                      <td>{formatNumber(item.allocated)}</td>
                      <td>{formatNumber(item.dispatched)}</td>
                      <td>{formatNumber(item.delivered)}</td>
                      <td>{formatNumber(item.remaining)}</td>
                      <td>
                        <div className="analytics-utilization-cell">
                          <div className="analytics-utilization-value">
                            <strong>{utilization.toFixed(2)}%</strong>
                          </div>
                          <div className="analytics-utilization-track">
                            <span
                              style={{
                                width: `${utilization}%`,
                              }}
                            />
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className={`analytics-status-pill ${statusClass}`}>
                          <span className="analytics-status-dot" />
                          {status.toUpperCase()}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="analytics-resource-empty">
            <Package size={20} />
            <strong>Resource utilization data is not available.</strong>
          </div>
        )}
      </section>

      {/* ============================================================
          SITUATION REPORT / EXPORT
         ============================================================ */}
      <section className="situation-report-card">
        <div className="situation-report-header">
          <div className="situation-report-heading">
            <div className="situation-report-icon">
              <Package size={19} />
            </div>
            <div>
              <div className="situation-report-eyebrow">OPERATIONAL REPORT</div>
              <h2>Situation Report / Export</h2>
            </div>
          </div>

          <button
            type="button"
            className="situation-report-export"
            onClick={exportSituationReport}
          >
            <Package size={16} />
            Export Situation Report
          </button>
        </div>

        <div className="situation-report-info">
          <div className="situation-report-info-icon">
            <ShieldCheck size={16} />
          </div>
          <div className="situation-report-info-content">
            <strong style={{ fontSize: "15px" }}>Report contents</strong>
            <span style={{ fontSize: "15px", lineHeight: "1.6" }}>
              Incident summary, resource summary, mission summary, team summary,
              vehicle summary and operational analytics. The export uses live
              project data and does not modify the database.
            </span>
          </div>
        </div>
      </section>

      {/* ======================================================
          STATUS
         ====================================================== */}
      <section className="dispatch-status-card operational-status-bar">
        <div className="dispatch-status-item operational-status-item">
          <div className="operational-status-icon">
            <Radio size={16} />
          </div>
          <div>
            <span>Allocation</span>
            <strong>Confirmed allocation</strong>
          </div>
          <span className="operational-status-state">CONFIRMED</span>
        </div>

        <div className="dispatch-status-item operational-status-item">
          <div className="operational-status-icon">
            <Clock3 size={16} />
          </div>
          <div>
            <span>Allocation Records</span>
            <strong>{allocationRecordCount} confirmed</strong>
          </div>
          <span className="operational-status-state">
            {allocationRecordCount > 0 ? "ACTIVE" : "NONE"}
          </span>
        </div>

        <div className="dispatch-status-item operational-status-item">
          <div className="operational-status-icon">
            <Navigation size={16} />
          </div>
          <div>
            <span>Routing</span>
            <strong>{route?.routing_method || "OSRM road routing"}</strong>
          </div>
          <span className="operational-status-state">READY</span>
        </div>
      </section>

    </div>
  );
}


function selectedDispatchDepotFallback(route) {
  if (!route) return null;

  const explicitLatitude = Number(route?.origin?.lat);
  const explicitLongitude = Number(route?.origin?.lon);

  if (Number.isFinite(explicitLatitude) && Number.isFinite(explicitLongitude)) {
    return {
      latitude: explicitLatitude,
      longitude: explicitLongitude,
      lat: explicitLatitude,
      lon: explicitLongitude,
      name: route?.depot_name,
    };
  }

  const routeLatLngs = getRouteLatLngs(route?.route_coordinates);
  const firstRoutePoint = routeLatLngs[0];

  if (Array.isArray(firstRoutePoint) && firstRoutePoint.length >= 2) {
    return {
      latitude: Number(firstRoutePoint[0]),
      longitude: Number(firstRoutePoint[1]),
      lat: Number(firstRoutePoint[0]),
      lon: Number(firstRoutePoint[1]),
      name: route?.depot_name,
    };
  }

  return null;
}


function RouteVisualization({
  route,
  selectedZone,
  nearestDepot,
  roadAccessibility,
  baseRouteForAccessibility,
  osrmAlternativeRoutes = [],
  depots = [],
  dispatchVehicles = [],
  mapVehicles = [],
  mapVehicleCount = 0,
  teams = [],
  teamTrackingById = {},
  dispatchResult = null,
  zones = [],
  onCheckBlockedRoad = null,
}) {
  const [activeLayer, setActiveLayer] = useState(route ? "route" : "zones");

  const routePoints = getRouteLatLngs(route?.route_coordinates);

  const accessibilityStatus = String(
    roadAccessibility?.status || ""
  ).toLowerCase();

  // Validation results should immediately drive the map to the useful layer.
  // This is visual state only; it does not change route/allocation records.
  useEffect(() => {
    if (!route) {
      return;
    }

    if (
      accessibilityStatus === "blocked" ||
      accessibilityStatus === "damaged"
    ) {
      setActiveLayer("blocked");
      return;
    }

    if (
      accessibilityStatus === "open" &&
      activeLayer === "blocked"
    ) {
      setActiveLayer("route");
    }
  }, [accessibilityStatus, route, activeLayer]);

  const baseRoutePoints = getRouteLatLngs(
    baseRouteForAccessibility?.route_coordinates
  );

  const hasIncidentRoute =
    (accessibilityStatus === "blocked" ||
      accessibilityStatus === "damaged") &&
    baseRoutePoints.length > 1;

  const selectedRouteIsDistinct =
    routePoints.length > 1 &&
    baseRoutePoints.length > 1 &&
    !routesAreVisuallySame(
      route,
      baseRouteForAccessibility
    );

  // Keep every distinct alternative returned by road-accessibility validation
  // visible on the map. The selected route is rendered separately, so it is
  // excluded here to avoid drawing the same line twice.
  const alternativeRouteColors = [
    "#7c3aed",
    "#f59e0b",
    "#0891b2",
    "#db2777",
  ];

  const alternativeRoutesForMap = [
    ...(Array.isArray(roadAccessibility?.alternative_routes)
      ? roadAccessibility.alternative_routes
      : []),
    ...(Array.isArray(osrmAlternativeRoutes)
      ? osrmAlternativeRoutes
      : []),
  ]
    .map((alternative, index) => ({
      alternative,
      index,
      points: getRouteLatLngs(getRouteCoordinates(alternative)),
    }))
    .filter(({ points, alternative }) =>
      points.length > 1 &&
      !routesAreVisuallySame(alternative, route) &&
      !routesAreVisuallySame(alternative, baseRouteForAccessibility)
    )
    .slice(0, 6);

  const origin = routePoints.length
    ? routePoints[0]
    : route?.origin?.lat != null &&
      route?.origin?.lon != null
      ? [Number(route.origin.lat), Number(route.origin.lon)]
      : null;

  const destination = routePoints.length
    ? routePoints[routePoints.length - 1]
    : route?.destination?.lat != null &&
      route?.destination?.lon != null
      ? [Number(route.destination.lat), Number(route.destination.lon)]
      : null;

  const validZones = zones.filter((zone) => {
    const latitude = Number(getZoneLatitude(zone));
    const longitude = Number(getZoneLongitude(zone));
    return Number.isFinite(latitude) && Number.isFinite(longitude);
  });

  const validTeams = teams.filter((team) => {
    const latitude = Number(team?.current_lat);
    const longitude = Number(team?.current_lon);
    return Number.isFinite(latitude) && Number.isFinite(longitude);
  });

  // Vehicle display is read-only. Prefer live vehicle coordinates;
  // fall back to the selected source depot when fleet inventory has no GPS.
  const validVehicles = mapVehicles
    .map((vehicle) => {
      const vehicleDepot = depots.find(
        (depot) =>
          Number(depot?.id) === Number(vehicle?.depot_id)
      ) || nearestDepot?.nearest || selectedDispatchDepotFallback(route);

      const routeSource = selectedDispatchDepotFallback(route);

      const latitude = Number(
        vehicle?.current_lat ??
        vehicle?.latitude ??
        vehicle?.lat ??
        vehicleDepot?.latitude ??
        vehicleDepot?.lat ??
        routeSource?.latitude ??
        routeSource?.lat
      );

      const longitude = Number(
        vehicle?.current_lon ??
        vehicle?.longitude ??
        vehicle?.lon ??
        vehicleDepot?.longitude ??
        vehicleDepot?.lon ??
        routeSource?.longitude ??
        routeSource?.lon
      );

      return {
        vehicle,
        vehicleDepot,
        latitude,
        longitude,
      };
    })
    .filter(
      ({ latitude, longitude }) =>
        Number.isFinite(latitude) && Number.isFinite(longitude)
    );

  const roadIncidents = [
    ...(roadAccessibility?.blocked_roads || []),
    ...(roadAccessibility?.damaged_roads || []),
  ].filter(
    (incident) =>
      Number.isFinite(Number(incident?.latitude)) &&
      Number.isFinite(Number(incident?.longitude))
  );

  const incidentPoints = roadIncidents.map((incident) => [
    Number(incident.latitude),
    Number(incident.longitude),
  ]);

  const zonePoints = validZones.map((zone) => [
    Number(getZoneLatitude(zone)),
    Number(getZoneLongitude(zone)),
  ]);

  const teamPoints = validTeams.map((team) => [
    Number(team.current_lat),
    Number(team.current_lon),
  ]);

  const vehiclePoints = validVehicles.map(({ latitude, longitude }) => [
    latitude,
    longitude,
  ]);

  const routeFitPoints = [
    ...routePoints,
    ...baseRoutePoints,
    ...incidentPoints,
  ];

  const fallbackCenter =
    origin ||
    destination ||
    (validZones.length
      ? zonePoints[0]
      : validTeams.length
        ? teamPoints[0]
        : [20, 78]);

  const mapCenter = [
    Number(fallbackCenter[0]),
    Number(fallbackCenter[1]),
  ];

  const activeFitPoints =
    activeLayer === "zones"
      ? zonePoints
      : activeLayer === "teams"
        ? teamPoints
        : activeLayer === "vehicles"
          ? vehiclePoints
          : routeFitPoints;

  const displayRisk = (zone) => {
    const risk = getZoneRisk(zone).toLowerCase();
    return risk === "critical" ? "HIGH" : risk.toUpperCase();
  };

  const impactColor = (zone) => {
    const risk = getZoneRisk(zone).toLowerCase();
    if (risk === "critical" || risk === "high") return "#dc2626";
    if (risk === "medium") return "#f59e0b";
    return "#16a34a";
  };

  const layerButtonStyle = (active, blocked = false) => ({
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "7px",
    minHeight: "38px",
    padding: "8px 14px",
    borderRadius: "9px",
    border: active
      ? `1px solid ${blocked ? "#dc2626" : "#2563eb"}`
      : "1px solid var(--border-color, #dfe5ee)",
    background: active
      ? blocked
        ? "#fef2f2"
        : "#eff6ff"
      : "var(--surface-primary, #ffffff)",
    color: active
      ? blocked
        ? "#b91c1c"
        : "#1d4ed8"
      : "var(--text-color, #1f2937)",
    fontWeight: active ? 700 : 600,
    fontSize: "13px",
    cursor: "pointer",
    boxShadow: active ? "0 2px 8px rgba(37, 99, 235, 0.10)" : "none",
  });

  const layerCountStyle = {
    fontSize: "11px",
    fontWeight: 700,
    padding: "2px 6px",
    borderRadius: "999px",
    background: "rgba(100, 116, 139, 0.10)",
  };

  const selectLayer = (layer) => {
    if (
      layer === "blocked" &&
      !roadIncidents.length &&
      typeof onCheckBlockedRoad === "function"
    ) {
      onCheckBlockedRoad("blocked");
    }
    setActiveLayer(layer);
  };

  useEffect(() => {
    if (route && activeLayer === "zones") {
      return;
    }

    if (!route && activeLayer === "route") {
      setActiveLayer("zones");
    }
  }, [route, activeLayer]);

  return (
    <div>
      <div
        className="operations-map-stat-grid"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
          gap: "12px",
          marginBottom: "14px",
        }}
      >
        <div className="allocation-stat operations-map-stat">
          <span>Distance</span>
          <strong>
            {route ? `${Number(route.distance_km ?? 0).toFixed(2)} km` : "—"}
          </strong>
        </div>

        <div className="allocation-stat operations-map-stat">
          <span>Estimated Time</span>
          <strong>
            {route ? `${Number(route.estimated_hours ?? 0).toFixed(2)} hrs` : "—"}
          </strong>
        </div>

        <div className="allocation-stat">
          <span>Routing Method</span>
          <strong
            style={{
              fontSize: "13px",
              wordBreak: "break-word",
            }}
          >
            {route?.routing_method || "OSRM_road_routing"}
          </strong>
        </div>
      </div>

      <div
        className="operations-map-tabs"
        role="tablist"
        aria-label="Map layers"
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "8px",
          padding: "4px 0 14px",
        }}
      >
        <button
          type="button"
          className="operations-map-tab"
          style={layerButtonStyle(activeLayer === "zones")}
          onClick={() => selectLayer("zones")}
          aria-pressed={activeLayer === "zones"}
        >
          <MapPin size={16} />
          Zones
          <span style={layerCountStyle}>{validZones.length}</span>
        </button>

        <button
          type="button"
          className="operations-map-tab"
          style={layerButtonStyle(activeLayer === "teams")}
          onClick={() => selectLayer("teams")}
          aria-pressed={activeLayer === "teams"}
        >
          <Users size={16} />
          Teams
          <span style={layerCountStyle}>{validTeams.length}</span>
        </button>

        <button
          type="button"
          className="operations-map-tab"
          style={layerButtonStyle(activeLayer === "vehicles")}
          onClick={() => selectLayer("vehicles")}
          aria-pressed={activeLayer === "vehicles"}
          title={
            mapVehicleCount > 0
              ? `Show ${mapVehicleCount} vehicle${mapVehicleCount === 1 ? "" : "s"} on the map`
              : "Show vehicle availability"
          }
        >
          <Truck size={16} />
          Vehicles
          <span style={layerCountStyle}>{mapVehicleCount || "0"}</span>
        </button>

        <button
          type="button"
          className="operations-map-tab"
          style={layerButtonStyle(activeLayer === "route")}
          onClick={() => selectLayer("route")}
          aria-pressed={activeLayer === "route"}
          disabled={!route}
        >
          <RouteIcon size={16} />
          Route
          <span style={layerCountStyle}>{route ? "ON" : "—"}</span>
        </button>

        <button
          type="button"
          className="operations-map-tab"
          style={layerButtonStyle(activeLayer === "blocked", true)}
          onClick={() => selectLayer("blocked")}
          aria-pressed={activeLayer === "blocked"}
          disabled={!route}
        >
          <AlertTriangle size={16} />
          Blocked Road
          <span style={layerCountStyle}>{roadIncidents.length || "—"}</span>
        </button>
      </div>

      <div
        className="operations-map-frame"
        style={{
          width: "100%",
          height: "460px",
          overflow: "hidden",
          borderRadius: "12px",
          border: "1px solid var(--border-color, #dfe5ee)",
          position: "relative",
        }}
      >
        <MapContainer
          center={mapCenter}
          zoom={activeLayer === "teams" ? 6 : 7}
          scrollWheelZoom
          style={{ width: "100%", height: "100%" }}
        >
          <TileLayer
            attribution='&copy; OpenStreetMap contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          {activeLayer === "zones" &&
            validZones.map((zone) => {
              const latitude = Number(getZoneLatitude(zone));
              const longitude = Number(getZoneLongitude(zone));
              const isSelected =
                String(zone?.id) === String(selectedZone?.id);
              const active = Number(zone?.is_active ?? 1) === 1;
              const color = impactColor(zone);
              const radius = getImpactRadiusMeters(zone);

              return (
                <React.Fragment key={`map-zone-${zone.id}`}>
                  <Circle
                    center={[latitude, longitude]}
                    radius={radius}
                    pathOptions={{
                      color: isSelected ? "#111827" : color,
                      weight: isSelected ? 3 : 2,
                      opacity: active ? 0.9 : 0.45,
                      fillColor: color,
                      fillOpacity: active
                        ? isSelected
                          ? 0.26
                          : 0.16
                        : 0.06,
                      dashArray: isSelected ? undefined : "6 5",
                    }}
                  >
                    <Popup>
                      <div style={{ minWidth: "190px" }}>
                        <strong>
                          {zone?.name ||
                            zone?.zone_name ||
                            `Zone ${zone?.id}`}
                        </strong>
                        <div>Risk: <strong>{displayRisk(zone)}</strong></div>
                        <div>
                          People affected:{" "}
                          <strong>
                            {formatNumber(zone?.population_affected ?? 0)}
                          </strong>
                        </div>
                        {getZoneState(zone) && (
                          <div>
                            Region: <strong>{getZoneState(zone)}</strong>
                          </div>
                        )}
                      </div>
                    </Popup>
                  </Circle>

                  <CircleMarker
                    center={[latitude, longitude]}
                    radius={isSelected ? 10 : 7}
                    pathOptions={{
                      color: "#ffffff",
                      weight: isSelected ? 3 : 2,
                      fillColor: color,
                      fillOpacity: active ? 1 : 0.55,
                    }}
                  >
                    <Popup>
                      <strong>
                        {zone?.name ||
                          zone?.zone_name ||
                          `Zone ${zone?.id}`}
                      </strong>
                      <br />
                      Risk: {displayRisk(zone)}
                      <br />
                      Affected:{" "}
                      {formatNumber(zone?.population_affected ?? 0)}
                    </Popup>
                  </CircleMarker>
                </React.Fragment>
              );
            })}

          {activeLayer === "teams" &&
            validTeams.map((team) => {
              const latitude = Number(team.current_lat);
              const longitude = Number(team.current_lon);
              const status = String(
                team?.status || "standby"
              ).toLowerCase();

              const teamColor =
                status === "deployed"
                  ? "#16a34a"
                  : status === "transit" ||
                    status === "in_transit"
                    ? "#2563eb"
                    : status === "offline"
                      ? "#64748b"
                      : "#f59e0b";

              return (
                <CircleMarker
                  key={`map-team-${team.id}`}
                  center={[latitude, longitude]}
                  radius={9}
                  pathOptions={{
                    color: "#ffffff",
                    weight: 2,
                    fillColor: teamColor,
                    fillOpacity: 0.95,
                  }}
                >
                  <Popup>
                    {(() => {
                      const teamTracking =
                        teamTrackingById?.[Number(team?.id)] || null;
                      const missionData =
                        teamTracking?.mission ||
                        teamTracking?.tracking?.mission ||
                        {};
                      const trackingTeam =
                        teamTracking?.tracking?.team ||
                        teamTracking?.tracking?.field_team ||
                        {};
                      const trackingVehicles =
                        Array.isArray(teamTracking?.tracking?.vehicles)
                          ? teamTracking.tracking.vehicles
                          : Array.isArray(teamTracking?.tracking?.vehicle_assignments)
                            ? teamTracking.tracking.vehicle_assignments
                            : [];
                      const firstVehicle = trackingVehicles[0] || null;
                      const vehicleId =
                        firstVehicle?.vehicle_id ??
                        firstVehicle?.id ??
                        teamTracking?.tracking?.vehicle_id ??
                        null;
                      const vehicleCode =
                        firstVehicle?.vehicle_code ||
                        firstVehicle?.code ||
                        null;
                      const lastUpdated =
                        trackingTeam?.updated_at ||
                        team?.updated_at ||
                        teamTracking?.tracking?.updated_at ||
                        missionData?.updated_at ||
                        null;

                      return (
                        <div style={{ minWidth: "220px", lineHeight: 1.55 }}>
                          <strong>
                            {team?.team_name ||
                              team?.team_code ||
                              `Team ${team?.id}`}
                          </strong>
                          <br />
                          Code: {team?.team_code || "—"}
                          <br />
                          Status: {status.toUpperCase()}
                          <br />
                          Personnel: {formatNumber(team?.members)}
                          {team?.location_txt && (
                            <>
                              <br />
                              Location: {team.location_txt}
                            </>
                          )}
                          <br />
                          Mission: {missionData?.mission_code ||
                            (missionData?.id ? `Mission ${missionData.id}` : "Not assigned")}
                          <br />
                          Vehicle: {vehicleCode ||
                            (vehicleId != null ? `Vehicle ${vehicleId}` : "Not assigned")}
                          <br />
                          Last Updated: {lastUpdated
                            ? new Date(lastUpdated).toLocaleString("en-IN")
                            : "Not available"}
                        </div>
                      );
                    })()}
                  </Popup>
                </CircleMarker>
              );
            })}

          {activeLayer === "vehicles" &&
            validVehicles.map(({ vehicle, vehicleDepot, latitude, longitude }, index) => {
              const status = String(
                vehicle?.status ||
                "available"
              ).toLowerCase();

              const vehicleColor =
                status === "in_transit" || status === "transit"
                  ? "#2563eb"
                  : status === "deployed"
                    ? "#16a34a"
                    : status === "offline"
                      ? "#64748b"
                      : "#f59e0b";

              // Multiple vehicles can legitimately share the same last-known
              // source-depot coordinates. Keep the stored coordinates unchanged,
              // but apply a tiny visual-only separation so every vehicle marker
              // remains individually visible on the map.
              const sameLocationVehicles = validVehicles.filter(
                (item) =>
                  Math.abs(item.latitude - latitude) < 0.000001 &&
                  Math.abs(item.longitude - longitude) < 0.000001
              );

              const sameLocationIndex = sameLocationVehicles.findIndex(
                (item) =>
                  item.vehicle === vehicle
              );

              const separationStep = 0.00012;
              const separationOffset =
                sameLocationVehicles.length > 1
                  ? (sameLocationIndex - (sameLocationVehicles.length - 1) / 2) *
                  separationStep
                  : 0;

              const displayLatitude = latitude + separationOffset;
              const displayLongitude =
                longitude +
                (sameLocationVehicles.length > 1
                  ? separationOffset * 0.65
                  : 0);

              return (
                <CircleMarker
                  key={`map-vehicle-${vehicle?.vehicle_id ?? index}`}
                  center={[displayLatitude, displayLongitude]}
                  radius={10}
                  pathOptions={{
                    color: "#ffffff",
                    weight: 3,
                    fillColor: vehicleColor,
                    fillOpacity: 0.98,
                  }}
                >
                  <Popup>
                    <div style={{ minWidth: "220px" }}>
                      <strong>
                        {vehicle?.vehicle_code ||
                          `Vehicle ${vehicle?.vehicle_id ?? "—"}`}
                      </strong>
                      <div>Type: {vehicle?.vehicle_type || "—"}</div>
                      <div>Status: {status.replaceAll("_", " ").toUpperCase()}</div>
                      <div>
                        Quantity: {formatNumber(
                          vehicle?.quantity_used ??
                          vehicle?.available_quantity ??
                          vehicle?.quantity ??
                          1
                        )}
                      </div>
                      <div>Source Depot: {vehicleDepot?.name || vehicleDepot?.depot_name || route?.depot_name || "—"}</div>
                      <div>Destination: {route?.zone_name || selectedZone?.name || "—"}</div>
                      <div>Route: {route ? `${Number(route.distance_km ?? 0).toFixed(2)} km` : "—"}</div>
                      <div>ETA: {route?.estimated_hours != null ? `${Number(route.estimated_hours).toFixed(2)} hrs` : "—"}</div>
                      <div>Last known: {vehicle?.current_lat != null && vehicle?.current_lon != null ? "Vehicle GPS" : "Source depot"}</div>
                    </div>
                  </Popup>
                </CircleMarker>
              );
            })}

          {activeLayer === "route" && routePoints.length > 1 && (
            <>
              <Polyline
                positions={routePoints}
                pathOptions={{
                  color:
                    accessibilityStatus === "blocked"
                      ? "#7c3aed"
                      : "#2563eb",
                  weight: 7,
                  opacity: 0.96,
                  lineCap: "round",
                  lineJoin: "round",
                }}
              />

              {origin && (
                <CircleMarker
                  center={origin}
                  radius={9}
                  pathOptions={{
                    color: "#ffffff",
                    weight: 3,
                    fillColor: "#2563eb",
                    fillOpacity: 1,
                  }}
                >
                  <Popup>
                    <strong>
                      {route?.depot_name ||
                        nearestDepot?.nearest?.name ||
                        "Source Depot"}
                    </strong>
                  </Popup>
                </CircleMarker>
              )}

              {destination && (
                <CircleMarker
                  center={destination}
                  radius={9}
                  pathOptions={{
                    color: "#ffffff",
                    weight: 3,
                    fillColor: "#16a34a",
                    fillOpacity: 1,
                  }}
                >
                  <Popup>
                    <strong>
                      {route?.zone_name ||
                        selectedZone?.name ||
                        "Disaster Zone"}
                    </strong>
                  </Popup>
                </CircleMarker>
              )}
            </>
          )}

          {activeLayer === "blocked" && (
            <>
              {hasIncidentRoute && (
                <Polyline
                  positions={baseRoutePoints}
                  pathOptions={{
                    color:
                      accessibilityStatus === "blocked"
                        ? "#dc2626"
                        : "#f59e0b",
                    weight: 8,
                    opacity: 0.86,
                    dashArray:
                      accessibilityStatus === "blocked"
                        ? "10 9"
                        : "6 8",
                    lineCap: "round",
                    lineJoin: "round",
                    className:
                      accessibilityStatus === "blocked"
                        ? "road-blocked-route-line"
                        : "road-damaged-route-line",
                  }}
                />
              )}

              {alternativeRoutesForMap.map(({ alternative, index, points }) => (
                <Polyline
                  key={`road-alternative-${index}`}
                  positions={points}
                  pathOptions={{
                    color: alternativeRouteColors[index % alternativeRouteColors.length],
                    weight: 5,
                    opacity: 0.78,
                    dashArray: "12 9",
                    lineCap: "round",
                    lineJoin: "round",
                    className: "road-alternative-route-line",
                  }}
                >
                  <Popup>
                    <strong>Alternative Route {index + 1}</strong>
                    <br />
                    {alternative?.distance_km != null
                      ? `Distance: ${Number(alternative.distance_km).toFixed(2)} km`
                      : "Route option evaluated"}
                    {alternative?.estimated_hours != null && (
                      <>
                        <br />
                        {`ETA: ${Number(alternative.estimated_hours).toFixed(2)} hrs`}
                      </>
                    )}
                    {alternative?.feasible != null && (
                      <>
                        <br />
                        {`Status: ${alternative.feasible ? "Feasible" : "Not feasible"}`}
                      </>
                    )}
                  </Popup>
                </Polyline>
              ))}

              {routePoints.length > 1 &&
                (accessibilityStatus === "blocked" ||
                  selectedRouteIsDistinct) && (
                  <Polyline
                    positions={routePoints}
                    pathOptions={{
                      color: "#7c3aed",
                      weight: 6,
                      opacity: 0.96,
                      lineCap: "round",
                      lineJoin: "round",
                      dashArray: "18 10",
                      className: "road-alternative-route-line",
                    }}
                  />
                )}

              {roadIncidents.map((incident) => {
                const status = String(
                  incident?.status || ""
                ).toLowerCase();

                const roadColor =
                  status === "blocked" ? "#dc2626" : "#f59e0b";

                return (
                  <React.Fragment
                    key={`blocked-${incident.id}-${incident.status}`}
                  >
                    <Circle
                      center={[
                        Number(incident.latitude),
                        Number(incident.longitude),
                      ]}
                      radius={Number(incident.radius_m || 250)}
                      pathOptions={{
                        color: roadColor,
                        weight: 3,
                        opacity: 0.9,
                        fillColor: roadColor,
                        fillOpacity: 0.18,
                        className: "road-incident-radius",
                      }}
                    />
                    <CircleMarker
                      center={[
                        Number(incident.latitude),
                        Number(incident.longitude),
                      ]}
                      radius={9}
                      pathOptions={{
                        color: "#ffffff",
                        weight: 3,
                        fillColor: roadColor,
                        fillOpacity: 1,
                        className: "road-incident-marker",
                      }}
                    >
                      <Popup>
                        <strong>
                          {status === "blocked"
                            ? "Blocked Road"
                            : "Damaged Road"}
                        </strong>
                      </Popup>
                    </CircleMarker>
                  </React.Fragment>
                );
              })}

              {!roadIncidents.length && (
                <div />
              )}
            </>
          )}

          {activeFitPoints.length > 0 && (
            <RouteMapViewport points={activeFitPoints} />
          )}
        </MapContainer>

        {activeLayer === "blocked" &&
          (accessibilityStatus === "blocked" ||
            accessibilityStatus === "damaged") && (
            <div
              className={`road-map-result-overlay ${accessibilityStatus === "blocked"
                ? "road-map-result-overlay--blocked"
                : selectedRouteIsDistinct
                  ? "road-map-result-overlay--damaged"
                  : "road-map-result-overlay--damaged road-map-result-overlay--stable"
                }`}
              role="status"
            >
              <div className="road-map-result-icon">
                <AlertTriangle size={17} />
              </div>

              <div className="road-map-result-content">
                <strong>
                  {accessibilityStatus === "blocked"
                    ? "ROAD BLOCK DETECTED"
                    : "ROAD DAMAGE DETECTED"}
                </strong>

                <span>
                  {accessibilityStatus === "blocked"
                    ? roadAccessibility?.feasible
                      ? "Alternative route selected"
                      : "Alternative route unavailable"
                    : selectedRouteIsDistinct
                      ? "Alternative route selected"
                      : "Damaged road highlighted; original route remains feasible"}
                </span>

                <div className="road-map-result-meta">
                  <span>
                    Alternatives{" "}
                    <b>
                      {roadAccessibility?.alternatives_checked ?? "—"}
                    </b>
                  </span>

                  <span>
                    Feasibility{" "}
                    <b>
                      {roadAccessibility?.feasible
                        ? "FEASIBLE"
                        : "NOT FEASIBLE"}
                    </b>
                  </span>

                  {route?.distance_km != null && (
                    <span>
                      Route{" "}
                      <b>
                        {Number(route.distance_km).toFixed(2)} km
                      </b>
                    </span>
                  )}
                </div>
              </div>

              <span className="road-map-live-indicator">
                LIVE
              </span>
            </div>
          )}

        <div className="map-layer-info">
          {activeLayer === "vehicles" && (
            <>
              <strong>VEHICLE MOVEMENT</strong>
              <span>{mapVehicleCount || 0} vehicles • current fleet view</span>
              <span>Source depot → selected destination</span>
            </>
          )}

          {activeLayer === "zones" && (
            <>
              <strong>DISASTER ZONES</strong>
              <span>
                {validZones.length} zones • live impact view
              </span>
            </>
          )}

          {activeLayer === "teams" && (
            <>
              <strong>FIELD TEAMS</strong>
              <span>
                {validTeams.length} teams • current positions
              </span>
            </>
          )}

          {activeLayer === "route" && (
            <>
              <strong>OPTIMIZED ROUTE</strong>
              <span>
                {route?.depot_name || "Source depot"} →{" "}
                {route?.zone_name || selectedZone?.name || "Disaster zone"}
              </span>
            </>
          )}

          {activeLayer === "blocked" && (
            <>
              <strong>BLOCKED ROAD VIEW</strong>
              <span>
                {roadIncidents.length
                  ? alternativeRoutesForMap.length
                    ? `${alternativeRoutesForMap.length} alternative routes evaluated`
                    : "Blocked/damaged road and selected alternative"
                  : "Run blocked-road validation below"}
              </span>
            </>
          )}
        </div>

        {activeLayer === "vehicles" && !validVehicles.length && (
          <div className="map-layer-empty-state">
            <div className="map-layer-empty-icon">
              <Truck size={22} />
            </div>
            <strong>Vehicle location data unavailable</strong>
            <span>
              Vehicle availability is present, but live coordinates are not
              currently returned for this view.
            </span>
          </div>
        )}

        {activeLayer === "zones" && (
          <div className="map-layer-legend map-layer-legend--zones">
            <strong className="map-layer-legend-title">Impact Level</strong>
            <span className="map-layer-legend-item">
              <span className="map-legend-dot map-legend-dot--high" />
              High
            </span>
            <span className="map-layer-legend-item">
              <span className="map-legend-dot map-legend-dot--medium" />
              Medium
            </span>
            <span className="map-layer-legend-item">
              <span className="map-legend-dot map-legend-dot--low" />
              Low
            </span>
          </div>
        )}

        {activeLayer === "teams" && (
          <div className="map-layer-legend map-layer-legend--teams">
            <strong className="map-layer-legend-title">Team Status</strong>
            <span className="map-layer-legend-item">
              <span className="map-legend-dot map-legend-dot--deployed" />
              Deployed
            </span>
            <span className="map-layer-legend-item">
              <span className="map-legend-dot map-legend-dot--transit" />
              In Transit
            </span>
            <span className="map-layer-legend-item">
              <span className="map-legend-dot map-legend-dot--standby" />
              Standby
            </span>
          </div>
        )}

        {activeLayer === "route" && (
          <div className="map-layer-legend map-layer-legend--route">
            <strong className="map-layer-legend-title">Route Status</strong>
            <span className="map-layer-legend-item">
              <span className="map-legend-line map-legend-line--route" />
              Selected Route
            </span>
          </div>
        )}

        {activeLayer === "blocked" && (
          <div className="map-layer-legend map-layer-legend--blocked">
            <strong className="map-layer-legend-title">Road Access</strong>
            {alternativeRoutesForMap.slice(0, 3).map(({ index }) => (
              <span className="map-layer-legend-item" key={`legend-alt-${index}`}>
                <span
                  className="map-legend-line map-legend-line--alternative"
                  style={{
                    background: alternativeRouteColors[index % alternativeRouteColors.length],
                  }}
                />
                Alternative {index + 1}
              </span>
            ))}
            {alternativeRoutesForMap.length === 0 && (
              <span className="map-layer-legend-item">
                <span className="map-legend-line map-legend-line--alternative" />
                Alternative Route
              </span>
            )}
            <span className="map-layer-legend-item">
              <span className="map-legend-line map-legend-line--blocked-route" />
              Blocked Route
            </span>
            <span className="map-layer-legend-item">
              <span className="map-legend-dot map-legend-dot--blocked" />
              Blocked Road
            </span>
          </div>
        )}
      </div>

      {!route && (
        <div
          className="allocation-empty"
          style={{ marginTop: "12px", minHeight: "100px" }}
        >
          <RouteIcon size={24} />
          <strong>Select a disaster zone to load route information.</strong>
        </div>
      )}
    </div>
  );
}


/* ============================================================
   ICON HELPERS
   ============================================================
*/

function BuildingIcon() {
  return <MapPin size={16} />;
}
