import { useEffect, useMemo, useState } from "react";

import {
  optimizeZoneAllocation,
  getAllocations,
  deleteAllocation,
} from "../../services/allocationService";

import "./Allocation.css";

const API_BASE =
  import.meta.env.VITE_API_URL?.replace(/\/$/, "") ||
  "http://127.0.0.1:8000";

const RESOURCE_ENDPOINTS = [
  "/api/resources/",
  "/api/resources",
  "/api/resource/",
  "/api/resource",
];

const ZONE_ENDPOINTS = [
  "/api/zones/",
  "/api/zones",
];

/*
 * ALLOCATION PAGE SESSION PERSISTENCE
 * Keeps the user's selected zone and its loaded UI state while navigating
 * between pages. sessionStorage is used intentionally: state survives
 * route/page navigation but is cleared when the browser tab/session closes.
 * No backend data is modified by this cache.
 */
const ALLOCATION_SELECTED_ZONE_KEY =
  "allocation_selected_zone_v1";

const ALLOCATION_ZONE_CACHE_KEY =
  "allocation_zone_cache_v1";

const readAllocationZoneCache = () => {
  try {
    const raw = sessionStorage.getItem(
      ALLOCATION_ZONE_CACHE_KEY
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

const readAllocationCachedState = (zoneId) => {
  if (!zoneId) {
    return null;
  }

  const cache = readAllocationZoneCache();

  return cache[String(zoneId)] || null;
};

const saveAllocationCachedState = (zoneId, state) => {
  if (!zoneId || !state) {
    return;
  }

  try {
    const cache = readAllocationZoneCache();

    cache[String(zoneId)] = {
      ...state,
      cached_at: new Date().toISOString(),
    };

    sessionStorage.setItem(
      ALLOCATION_ZONE_CACHE_KEY,
      JSON.stringify(cache)
    );
  } catch {
    // Continue normally if session storage is unavailable.
  }
};


const AllocationIcon = ({ name, size = 20 }) => {
  const paths = {
    zone: (
      <>
        <path d="M12 21s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12Z" />
        <circle cx="12" cy="9" r="2.5" />
      </>
    ),
    ai: (
      <>
        <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" />
        <circle cx="12" cy="12" r="4.5" />
      </>
    ),
    optimize: (
      <>
        <path d="M5 19c4.5 0 5.5-4 7-7s2.5-7 7-7" />
        <path d="m15 5 4-1v4" />
        <circle cx="5" cy="19" r="2" />
      </>
    ),
    resources: (
      <>
        <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" />
        <path d="m4.5 7.8 7.5 4 7.5-4M12 12v9" />
      </>
    ),
    history: (
      <>
        <path d="M3 12a9 9 0 1 0 3-6.7" />
        <path d="M3 5v5h5M12 7v5l3 2" />
      </>
    ),
    allocate: (
      <>
        <path d="M4 12h14" />
        <path d="m13 6 6 6-6 6" />
        <path d="M4 7v10" />
      </>
    ),
    trash: (
      <>
        <path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5" />
      </>
    ),
  };

  return (
    <svg
      className="allocation-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name] || paths.resources}
    </svg>
  );
};

function Allocation() {
  const [zones, setZones] = useState([]);
  const [resources, setResources] = useState([]);
  const [allocations, setAllocations] = useState([]);

  const [selectedZone, setSelectedZone] = useState(() => {
    try {
      const cachedZoneId = sessionStorage.getItem(
        ALLOCATION_SELECTED_ZONE_KEY
      );

      if (!cachedZoneId) {
        return null;
      }

      const parsedId = Number(cachedZoneId);

      return Number.isInteger(parsedId) && parsedId > 0
        ? { id: parsedId }
        : null;
    } catch {
      return null;
    }
  });

  const [demandData, setDemandData] = useState(null);
  const [zoneStatus, setZoneStatus] = useState(null);

  const [selectedResources, setSelectedResources] = useState({});

  const [loading, setLoading] = useState(true);
  const [demandLoading, setDemandLoading] = useState(false);
  const [allocating, setAllocating] = useState(false);

  const [resourceError, setResourceError] = useState("");
  const [zoneError, setZoneError] = useState("");
  const [allocationError, setAllocationError] = useState("");
  const [allocationMessage, setAllocationMessage] = useState("");
  const [optimizationResult, setOptimizationResult] = useState(null);
  const [allocationStateHydrated, setAllocationStateHydrated] =
    useState(false);

  const normalizeList = (payload) => {
    if (Array.isArray(payload)) {
      return payload;
    }

    if (Array.isArray(payload?.value)) {
      return payload.value;
    }

    if (Array.isArray(payload?.data)) {
      return payload.data;
    }

    if (Array.isArray(payload?.resources)) {
      return payload.resources;
    }

    if (Array.isArray(payload?.zones)) {
      return payload.zones;
    }

    if (Array.isArray(payload?.items)) {
      return payload.items;
    }

    return [];
  };

  const fetchFirstWorking = async (endpoints) => {
    let lastError = null;

    for (const endpoint of endpoints) {
      try {
        const response = await fetch(
          `${API_BASE}${endpoint}`
        );

        if (!response.ok) {
          lastError = new Error(
            `${endpoint} returned HTTP ${response.status}`
          );

          continue;
        }

        return await response.json();
      } catch (error) {
        lastError = error;
      }
    }

    throw (
      lastError ||
      new Error("API request failed")
    );
  };

  const loadZones = async () => {
    setZoneError("");

    try {
      const data =
        await fetchFirstWorking(
          ZONE_ENDPOINTS
        );

      const list =
        normalizeList(data);

      const activeZones =
        list.filter(
          (zone) =>
            Number(
              zone.is_active ?? 1
            ) === 1 ||
            zone.is_active === true ||
            zone.is_active === undefined
        );

      setZones(activeZones);

      /*
       * Preserve the explicitly selected zone when this component is
       * mounted again after navigation. Never auto-select the first zone.
       */
      setSelectedZone((currentZone) => {
        const cachedZoneId =
          currentZone?.id ??
          (() => {
            try {
              return sessionStorage.getItem(
                ALLOCATION_SELECTED_ZONE_KEY
              );
            } catch {
              return null;
            }
          })();

        const restoredZone = activeZones.find(
          (zone) =>
            String(zone.id) === String(cachedZoneId)
        );

        return restoredZone || null;
      });
    } catch (error) {
      console.error(
        "Zone loading error:",
        error
      );

      setZones([]);

      setZoneError(
        "Unable to load disaster zones."
      );
    }
  };

  const loadResources = async () => {
    setResourceError("");

    try {
      const data =
        await fetchFirstWorking(
          RESOURCE_ENDPOINTS
        );

      const list =
        normalizeList(data);

      setResources(list);
    } catch (error) {
      console.error(
        "Resource loading error:",
        error
      );

      setResources([]);

      setResourceError(
        "Unable to load resources. Check the backend resource API."
      );
    }
  };

  const loadAllocations = async () => {
    try {
      const data =
        await getAllocations();

      const list =
        Array.isArray(data)
          ? data
          : data?.value ||
          data?.data ||
          data?.items ||
          [];

      setAllocations(list);
    } catch (error) {
      console.error(
        "Allocation history error:",
        error
      );

      setAllocations([]);
    }
  };

  const loadData = async () => {
    try {
      setLoading(true);

      await Promise.all([
        loadResources(),
        loadZones(),
        loadAllocations(),
      ]);
    } catch (error) {
      console.error(
        "Allocation data error:",
        error
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  /*
   * Restore the complete UI state for the selected zone after the
   * zone list has loaded. This prevents navigation from resetting
   * the demand/recommendation/resource selection/optimization view.
   */
  useEffect(() => {
    if (!selectedZone?.id || zones.length === 0) {
      return;
    }

    const restoredZone =
      zones.find(
        (zone) =>
          Number(zone.id) === Number(selectedZone.id)
      ) || null;

    if (!restoredZone) {
      setAllocationStateHydrated(true);
      return;
    }

    if (selectedZone !== restoredZone) {
      setSelectedZone(restoredZone);
    }

    try {
      sessionStorage.setItem(
        ALLOCATION_SELECTED_ZONE_KEY,
        String(restoredZone.id)
      );
    } catch {
      // Continue normally if session storage is unavailable.
    }

    const cachedState =
      readAllocationCachedState(restoredZone.id);

    if (cachedState) {
      setDemandData(cachedState.demandData || null);
      setSelectedResources(
        cachedState.selectedResources || {}
      );
      setOptimizationResult(
        cachedState.optimizationResult || null
      );
    }

    setAllocationStateHydrated(true);

    loadZoneStatus(restoredZone.id);
  }, [zones, selectedZone?.id]);

  /*
   * Persist the currently visible state for this zone. This is
   * frontend-only session state and does not alter backend records.
   */
  useEffect(() => {
    if (
      !selectedZone?.id ||
      !allocationStateHydrated
    ) {
      return;
    }

    try {
      sessionStorage.setItem(
        ALLOCATION_SELECTED_ZONE_KEY,
        String(selectedZone.id)
      );
    } catch {
      // Continue normally if session storage is unavailable.
    }

    saveAllocationCachedState(
      selectedZone.id,
      {
        demandData,
        selectedResources,
        optimizationResult,
      }
    );
  }, [
    selectedZone?.id,
    demandData,
    selectedResources,
    optimizationResult,
  ]);

  const loadZoneDemand = async (zone) => {
    if (!zone?.id) {
      return;
    }

    try {
      setDemandLoading(true);
      setAllocationError("");
      setAllocationMessage("");

      const response =
        await fetch(
          `${API_BASE}/api/zones/${zone.id}/demand`
        );

      if (!response.ok) {
        throw new Error(
          `Demand API returned HTTP ${response.status}`
        );
      }

      const data =
        await response.json();

      setDemandData(data);
    } catch (error) {
      console.error(
        "Demand loading error:",
        error
      );

      setDemandData({
        zone_id: zone.id,
        zone_name: zone.name,
        severity: zone.severity,
        population_affected:
          zone.population_affected || 0,
        demand: {
          food_packets: 0,
          water_liters: 0,
          medical_kits: 0,
          shelter_capacity: 0,
          rescue_vehicles: 0,
          personnel_needed: 0,
        },
        stored_in_database: false,
        resource_demand_id: null,
        error:
          "Unable to load AI demand.",
      });
    } finally {
      setDemandLoading(false);
    }
  };

  const loadZoneStatus = async (zoneId) => {
    if (!zoneId) {
      setZoneStatus(null);
      return null;
    }

    try {
      const response = await fetch(
        `${API_BASE}/api/zones/${zoneId}`
      );

      if (!response.ok) {
        throw new Error(
          `Zone status API returned HTTP ${response.status}`
        );
      }

      const data = await response.json();

      setZoneStatus(data);

      setSelectedZone((currentZone) =>
        currentZone && Number(currentZone.id) === Number(zoneId)
          ? { ...currentZone, ...data }
          : currentZone
      );

      return data;
    } catch (error) {
      console.error("Zone status loading error:", error);
      return null;
    }
  };

  const handleZoneChange = async (
    event
  ) => {
    const zoneId =
      Number(
        event.target.value
      );

    const zone =
      zones.find(
        (item) =>
          Number(item.id) ===
          zoneId
      ) || null;

    setAllocationStateHydrated(false);
    setSelectedZone(zone);
    setAllocationError("");
    setAllocationMessage("");
    setZoneStatus(null);

    if (zone) {
      try {
        sessionStorage.setItem(
          ALLOCATION_SELECTED_ZONE_KEY,
          String(zone.id)
        );
      } catch {
        // Continue normally if session storage is unavailable.
      }

      const cachedState =
        readAllocationCachedState(zone.id);

      if (cachedState) {
        setDemandData(
          cachedState.demandData || null
        );
        setSelectedResources(
          cachedState.selectedResources || {}
        );
        setOptimizationResult(
          cachedState.optimizationResult || null
        );
      } else {
        setDemandData(null);
        setSelectedResources({});
        setOptimizationResult(null);

        await loadZoneDemand(zone);
      }

      await loadZoneStatus(zone.id);
    } else {
      try {
        sessionStorage.removeItem(
          ALLOCATION_SELECTED_ZONE_KEY
        );
      } catch {
        // Continue normally if session storage is unavailable.
      }

      setDemandData(null);
      setSelectedResources({});
      setOptimizationResult(null);
      setZoneStatus(null);
      setAllocationStateHydrated(true);
    }
  };

  const demand =
    demandData?.demand || {};

  const getDemandValue = (
    key
  ) => {
    const value =
      Number(
        demand[key] ?? 0
      );

    return Number.isFinite(value)
      ? value
      : 0;
  };

  const getAvailable = (
    resource
  ) =>
    Number(
      resource.quantity_available ??
      resource.available_quantity ??
      resource.available ??
      0
    );

  const getTotal = (
    resource
  ) =>
    Number(
      resource.quantity_total ??
      resource.total_quantity ??
      resource.total ??
      0
    );

  const getDeployed = (
    resource
  ) =>
    Number(
      resource.quantity_deployed ??
      resource.deployed_quantity ??
      resource.deployed ??
      0
    );

  /*
   * Group resources only for DISPLAY.
   *
   * Important:
   * Each group still keeps its individual
   * database resource records internally.
   */
  const uniqueResources =
    useMemo(() => {
      const groups = {};

      resources.forEach(
        (resource) => {
          const name =
            String(
              resource.name ||
              `Resource #${resource.id}`
            ).trim();

          const category =
            String(
              resource.category ||
              resource.resource_type ||
              ""
            ).trim();

          const unit =
            String(
              resource.unit ||
              ""
            ).trim();

          const key =
            `${name.toLowerCase()}|` +
            `${category.toLowerCase()}|` +
            `${unit.toLowerCase()}`;

          if (!groups[key]) {
            groups[key] = {
              key,
              name,
              category,
              unit,
              items: [],
            };
          }

          groups[key].items.push(
            resource
          );
        }
      );

      return Object.values(
        groups
      ).map(
        (group) => ({
          ...group,

          available:
            group.items.reduce(
              (
                sum,
                resource
              ) =>
                sum +
                getAvailable(
                  resource
                ),
              0
            ),

          total:
            group.items.reduce(
              (
                sum,
                resource
              ) =>
                sum +
                getTotal(
                  resource
                ),
              0
            ),

          deployed:
            group.items.reduce(
              (
                sum,
                resource
              ) =>
                sum +
                getDeployed(
                  resource
                ),
              0
            ),
        })
      );
    }, [resources]);

  const normalizeCategory = (value) =>
    String(value || "")
      .trim()
      .toLowerCase()
      .replace(/[_-]+/g, " ")
      .replace(/\s+/g, " ");

  const getCanonicalCategory = (resource) => {
    const name = normalizeCategory(resource?.name);
    const type = normalizeCategory(resource?.resource_type);
    const category = normalizeCategory(resource?.category);

    const transportValues = [
      name,
      type,
      category,
    ];

    if (
      transportValues.some((value) =>
        /ambulance|rescue vehicle|emergency vehicle|vehicle|transport/.test(
          value
        )
      )
    ) {
      return "transport";
    }

    if (
      transportValues.some((value) =>
        /response personnel|rescue personnel|personnel|response team|rescue team|staff|worker|volunteer/.test(
          value
        )
      )
    ) {
      return "personnel";
    }

    if (
      transportValues.some((value) =>
        /food/.test(value)
      )
    ) {
      return "food";
    }

    if (
      transportValues.some((value) =>
        /water/.test(value)
      )
    ) {
      return "water";
    }

    if (
      transportValues.some((value) =>
        /medical|medicine|health|ors/.test(value)
      )
    ) {
      return "medical";
    }

    if (
      transportValues.some((value) =>
        /shelter|blanket|tent/.test(value)
      )
    ) {
      return "shelter";
    }

    return "";
  };

  const getRecommendedQuantity = (
    resource
  ) => {
    const canonicalCategory =
      getCanonicalCategory(resource);

    const demandKeyByCategory = {
      food: "food_packets",
      water: "water_liters",
      medical: "medical_kits",
      shelter: "shelter_capacity",
      transport: "rescue_vehicles",
      personnel: "personnel_needed",
    };

    const demandKey =
      demandKeyByCategory[canonicalCategory];

    return demandKey
      ? getDemandValue(demandKey)
      : 0;
  };

  const formatNumber = (
    value
  ) =>
    Number(
      value || 0
    ).toLocaleString(
      "en-IN"
    );

  const toggleResource = (
    key
  ) => {
    setSelectedResources(
      (current) => ({
        ...current,
        [key]:
          !current[key],
      })
    );
  };

  const handleSelectAll = () => {
    const allSelected =
      uniqueResources.length > 0 &&
      uniqueResources.every(
        (resource) =>
          selectedResources[
          resource.key
          ]
      );

    if (allSelected) {
      setSelectedResources({});
      return;
    }

    const next = {};

    uniqueResources.forEach(
      (resource) => {
        next[resource.key] = true;
      }
    );

    setSelectedResources(
      next
    );
  };

  const selectedResourceCount =
    Object.values(
      selectedResources
    ).filter(Boolean).length;

  /*
   * IMPORTANT FIX
   *
   * One selected UI resource type
   * now maps to ONE actual database
   * resource ID.
   *
   * We do NOT send every duplicate
   * resource ID belonging to every depot.
   */
  const getSelectedResourceIds = () => {
    const ids = [];

    uniqueResources.forEach(
      (resource) => {
        if (
          !selectedResources[
          resource.key
          ]
        ) {
          return;
        }

        /*
         * Prefer a resource that currently
         * has available inventory.
         */
        const availableItem =
          resource.items.find(
            (item) =>
              Number(item.id) > 0 &&
              getAvailable(item) > 0
          );

        /*
         * If no inventory is available,
         * do not send an unusable resource ID.
         */
        if (!availableItem) {
          return;
        }

        const id =
          Number(
            availableItem.id
          );

        if (
          Number.isInteger(id) &&
          id > 0
        ) {
          ids.push(id);
        }
      }
    );

    return [
      ...new Set(ids),
    ];
  };

  const handleAllocate =
    async () => {
      if (!selectedZone) {
        setAllocationError(
          "Select a disaster zone before running AI allocation."
        );

        return;
      }

      if (
        !demandData ||
        demandData?.error
      ) {
        setAllocationError(
          "AI demand is not available for the selected zone."
        );

        return;
      }

      const selectedResourceIds =
        getSelectedResourceIds();

      if (
        selectedResourceIds.length === 0
      ) {
        setAllocationError(
          "Selected resources do not have valid available inventory."
        );

        return;
      }

      try {
        setAllocating(true);
        setAllocationError("");
        setAllocationMessage("");

        const result =
          await optimizeZoneAllocation(
            Number(selectedZone.id),
            selectedResourceIds
          );

        setOptimizationResult(result);

        const createdAllocations =
          Array.isArray(
            result?.database_allocations
          )
            ? result.database_allocations
            : [];

        await Promise.all([
          loadResources(),
          loadAllocations(),
          loadZoneStatus(selectedZone.id),
        ]);

        setSelectedResources({});

        if (createdAllocations.length > 0) {
          setAllocationMessage(
            `${createdAllocations.length} allocation record(s) created successfully.`
          );
        } else {
          setAllocationMessage(
            result?.message ||
            "No new allocation was created."
          );
        }
      } catch (error) {
        console.error(
          "AI allocation error:",
          error
        );

        const detail =
          error?.response?.data
            ?.detail ||
          error?.message ||
          "AI resource allocation failed.";

        setAllocationError(
          typeof detail ===
            "string"
            ? detail
            : JSON.stringify(
              detail
            )
        );
      } finally {
        setAllocating(false);
      }
    };

  const handleDeleteAllocation =
    async (id) => {
      const confirmed =
        window.confirm(
          "Delete this allocation?"
        );

      if (!confirmed) {
        return;
      }

      try {
        setAllocationError("");
        setAllocationMessage("");

        await deleteAllocation(
          id
        );

        await Promise.all([
          loadAllocations(),
          loadResources(),
          selectedZone?.id
            ? loadZoneStatus(selectedZone.id)
            : Promise.resolve(null),
        ]);

        setAllocationMessage(
          "Allocation deleted successfully."
        );
      } catch (error) {
        console.error(
          "Delete allocation error:",
          error
        );

        const detail =
          error?.response?.data
            ?.detail ||
          error?.message ||
          "Failed to delete allocation.";

        setAllocationError(
          typeof detail ===
            "string"
            ? detail
            : JSON.stringify(
              detail
            )
        );
      }
    };

  if (loading) {
    return (
      <div className="allocation-page allocation-page-enter">
        <div className="allocation-page-title">
          <div className="page-title-icon">
            <AllocationIcon name="allocate" size={26} />
          </div>
          <div>
            <h1>AI Resource Allocation</h1>
            <p>Preparing your allocation workspace</p>
          </div>
        </div>

        <div className="allocation-loading-state">
          <div className="allocation-loader-ring" />
          <div>
            <strong>Loading allocation data</strong>
            <span>Preparing zones, resources and allocation history...</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="allocation-page allocation-page-enter">
      <div className="allocation-page-title">
        <div className="page-title-icon">
          <AllocationIcon name="allocate" size={26} />
        </div>
        <div>
          <h1>AI Resource Allocation</h1>
          <p>Intelligent disaster resource planning and deployment</p>
        </div>
      </div>

      <div className="allocation-top">
        <div className="allocation-card allocation-card-animated allocation-zone-card">
          <div className="section-heading">
            <div className="section-icon">
              <AllocationIcon name="zone" />
            </div>
            <div>
              <h2>Disaster Zone Information</h2>
              <p>Select a zone to view its current response demand.</p>
            </div>
          </div>

          <select
            value={
              selectedZone?.id || ""
            }
            onChange={
              handleZoneChange
            }
          >
            <option value="">
              Select Disaster Zone
            </option>

            {zones.map(
              (zone) => (
                <option
                  key={zone.id}
                  value={zone.id}
                >
                  {zone.name}
                  {zone.state
                    ? ` — ${zone.state}`
                    : ""}
                </option>
              )
            )}
          </select>

          {zoneError && (
            <p className="allocation-error">
              {zoneError}
            </p>
          )}

          {zones.length === 0 &&
            !zoneError && (
              <p>
                No active disaster
                zones found.
              </p>
            )}

          {selectedZone && (
            <div className="zone-details">
              <p>
                <strong>Zone:</strong>{" "}
                {selectedZone.name}
              </p>

              <p>
                <strong>State:</strong>{" "}
                {selectedZone.state || "—"}
              </p>

              <p>
                <strong>District:</strong>{" "}
                {selectedZone.district || "—"}
              </p>

              <p>
                <strong>Risk:</strong>{" "}
                {String(
                  selectedZone.severity || "unknown"
                ).toUpperCase()}
              </p>

              <p>
                <strong>Affected Population:</strong>{" "}
                {formatNumber(
                  selectedZone.population_affected
                )}
              </p>

              {zoneStatus && (
                <div
                  className="zone-response-status"
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr",
                    gap: "0",
                    marginTop: "8px",
                    borderTop: "1px solid var(--border-color, #e5e7eb)",
                  }}
                >
                  <div
                    className="zone-response-status-row"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "16px",
                      padding: "8px 0",
                      borderBottom:
                        "1px solid var(--border-color, #e5e7eb)",
                    }}
                  >
                    <span
                      className="zone-response-status-label"
                      style={{
                        fontWeight: 500,
                        whiteSpace: "nowrap",
                      }}
                    >
                      Effective Severity
                    </span>
                    <strong
                      className="zone-response-status-value"
                      style={{
                        textAlign: "right",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {String(
                        zoneStatus.effective_severity ||
                        zoneStatus.severity ||
                        "—"
                      ).toUpperCase()}
                    </strong>
                  </div>

                  <div
                    className="zone-response-status-row"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "16px",
                      padding: "8px 0",
                      borderBottom:
                        "1px solid var(--border-color, #e5e7eb)",
                    }}
                  >
                    <span
                      className="zone-response-status-label"
                      style={{
                        fontWeight: 500,
                        whiteSpace: "nowrap",
                      }}
                    >
                      Risk Score
                    </span>
                    <strong
                      className="zone-response-status-value"
                      style={{
                        textAlign: "right",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {formatNumber(
                        zoneStatus.effective_risk_score ?? 0
                      )}
                    </strong>
                  </div>

                  <div
                    className="zone-response-status-row"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "16px",
                      padding: "8px 0",
                      borderBottom:
                        "1px solid var(--border-color, #e5e7eb)",
                    }}
                  >
                    <span
                      className="zone-response-status-label"
                      style={{
                        fontWeight: 500,
                        whiteSpace: "nowrap",
                      }}
                    >
                      Fulfillment
                    </span>
                    <strong
                      className="zone-response-status-value"
                      style={{
                        textAlign: "right",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {formatNumber(
                        zoneStatus.fulfillment_percent ?? 0
                      )}
                      %
                    </strong>
                  </div>

                  <div
                    className="zone-response-status-row"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "16px",
                      padding: "8px 0",
                    }}
                  >
                    <span
                      className="zone-response-status-label"
                      style={{
                        fontWeight: 500,
                        whiteSpace: "nowrap",
                      }}
                    >
                      Unmet Demand
                    </span>
                    <strong
                      className="zone-response-status-value"
                      style={{
                        textAlign: "right",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {formatNumber(
                        Object.values(
                          zoneStatus.unmet_demand || {}
                        ).reduce(
                          (sum, value) =>
                            sum + Number(value || 0),
                          0
                        )
                      )}
                    </strong>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="allocation-card allocation-card-animated allocation-ai-card">
          <div className="section-heading">
            <div className="section-icon ai-icon">
              <AllocationIcon name="ai" />
            </div>
            <div>
              <h2>AI Recommendation</h2>
              <p>AI-generated resource demand for the selected zone.</p>
            </div>
          </div>

          {!selectedZone ? (
            <p>
              Select a disaster zone
              to load AI-based
              resource demand.
            </p>
          ) : demandLoading ? (
            <p>
              Loading AI demand...
            </p>
          ) : demandData?.error ? (
            <p className="allocation-error">
              {demandData.error}
            </p>
          ) : (
            <div className="demand-grid">
              <div className="demand-item demand-food">
                <span className="demand-label">
                  <span className="demand-icon-badge demand-icon-food">
                    <AllocationIcon name="resources" size={18} />
                  </span>
                  <span className="demand-label-text">Food</span>
                </span>

                <strong>
                  {formatNumber(getDemandValue("food_packets"))}
                </strong>

                <span className="demand-unit">units</span>

                <p className="demand-description">
                  Meals and dry rations required for the population.
                </p>
              </div>

              <div className="demand-item demand-water">
                <span className="demand-label">
                  <span className="demand-icon-badge demand-icon-water">
                    <AllocationIcon name="resources" size={18} />
                  </span>
                  <span className="demand-label-text">Water</span>
                </span>

                <strong>
                  {formatNumber(getDemandValue("water_liters"))}
                </strong>

                <span className="demand-unit">liters</span>

                <p className="demand-description">
                  Safe drinking water needed for immediate relief.
                </p>
              </div>

              <div className="demand-item demand-medical">
                <span className="demand-label">
                  <span className="demand-icon-badge demand-icon-medical">
                    <AllocationIcon name="resources" size={18} />
                  </span>
                  <span className="demand-label-text">Medical</span>
                </span>

                <strong>
                  {formatNumber(getDemandValue("medical_kits"))}
                </strong>

                <span className="demand-unit">kits</span>

                <p className="demand-description">
                  Essential medicines and medical supplies required.
                </p>
              </div>

              <div className="demand-item demand-shelter">
                <span className="demand-label">
                  <span className="demand-icon-badge demand-icon-shelter">
                    <AllocationIcon name="resources" size={18} />
                  </span>
                  <span className="demand-label-text">Shelter</span>
                </span>

                <strong>
                  {formatNumber(getDemandValue("shelter_capacity"))}
                </strong>

                <span className="demand-unit">units</span>

                <p className="demand-description">
                  Tents, tarpaulins and shelter kits required.
                </p>
              </div>

              <div className="demand-item demand-vehicles">
                <span className="demand-label">
                  <span className="demand-icon-badge demand-icon-vehicles">
                    <AllocationIcon name="allocate" size={18} />
                  </span>
                  <span className="demand-label-text">Rescue Vehicles</span>
                </span>

                <strong>
                  {formatNumber(getDemandValue("rescue_vehicles"))}
                </strong>

                <span className="demand-unit">units</span>

                <p className="demand-description">
                  Vehicles required for search, rescue and transport.
                </p>
              </div>

              <div className="demand-item demand-personnel">
                <span className="demand-label">
                  <span className="demand-icon-badge demand-icon-personnel">
                    <AllocationIcon name="history" size={18} />
                  </span>
                  <span className="demand-label-text">Personnel</span>
                </span>

                <strong>
                  {formatNumber(getDemandValue("personnel_needed"))}
                </strong>

                <span className="demand-unit">personnel</span>

                <p className="demand-description">
                  Trained personnel needed for response operations.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {allocationError && (
        <div className="allocation-error">
          {allocationError}
        </div>
      )}

      <div className="allocation-card allocation-card-animated">
        <div className="section-heading section-heading-with-meta">
          <div className="section-heading-main">
            <div className="section-icon resources-icon">
              <AllocationIcon name="resources" />
            </div>
            <div>
              <h2>Available Resources</h2>
              <p>Review inventory and choose resources for AI allocation.</p>
            </div>
          </div>
          <span className="section-count">
            {selectedResourceCount} selected
          </span>
        </div>

        {resourceError && (
          <p className="allocation-error">
            {resourceError}
          </p>
        )}

        <div className="allocation-table-wrapper">
          <table className="allocation-table">
            <thead>
              <tr>
                <th></th>

                <th>
                  Name
                </th>

                <th>
                  Category
                </th>

                <th>
                  Unit
                </th>

                <th>
                  Available
                </th>

                <th>
                  Total
                </th>

                <th>
                  Deployed
                </th>

                <th>
                  AI Recommended
                </th>

                <th>
                  Will Allocate
                </th>
              </tr>
            </thead>

            <tbody>
              {uniqueResources.length ===
                0 ? (
                <tr>
                  <td colSpan="9">
                    No resources available.
                  </td>
                </tr>
              ) : (
                uniqueResources.map(
                  (resource) => {
                    const recommended =
                      selectedZone &&
                        demandData &&
                        !demandData?.error
                        ? getRecommendedQuantity(
                          resource
                        )
                        : 0;

                    const willAllocate =
                      Math.min(
                        recommended,
                        resource.available
                      );

                    return (
                      <tr
                        key={
                          resource.key
                        }
                      >
                        <td>
                          <input
                            type="checkbox"
                            checked={
                              !!selectedResources[
                              resource.key
                              ]
                            }
                            onChange={() =>
                              toggleResource(
                                resource.key
                              )
                            }
                          />
                        </td>

                        <td>
                          <strong>
                            {resource.name}
                          </strong>
                        </td>

                        <td>
                          {resource.category ||
                            "—"}
                        </td>

                        <td>
                          {resource.unit ||
                            "—"}
                        </td>

                        <td>
                          {formatNumber(
                            resource.available
                          )}
                        </td>

                        <td>
                          {formatNumber(
                            resource.total
                          )}
                        </td>

                        <td>
                          {formatNumber(
                            resource.deployed
                          )}
                        </td>

                        <td>
                          {selectedZone &&
                            demandData &&
                            !demandData?.error
                            ? formatNumber(
                              recommended
                            )
                            : "—"}
                        </td>

                        <td>
                          {selectedZone &&
                            demandData &&
                            !demandData?.error
                            ? formatNumber(
                              willAllocate
                            )
                            : "—"}
                        </td>
                      </tr>
                    );
                  }
                )
              )}
            </tbody>
          </table>
        </div>

        <button
          className="allocate-btn"
          onClick={
            handleAllocate
          }
          disabled={
            !selectedZone ||
            !demandData ||
            demandData?.error ||
            demandLoading ||
            allocating ||
            selectedResourceCount === 0
          }
        >
          <span className={allocating ? "allocate-btn-spinner" : "allocate-btn-icon"}>
            {allocating ? null : <AllocationIcon name="allocate" size={18} />}
          </span>
          <span>{allocating ? "Allocating..." : "Allocate Resources"}</span>
        </button>
      </div>

      {allocationMessage && (
        <div className="allocation-success">
          {allocationMessage}
        </div>
      )}

      {optimizationResult?.allocation_plan && (
        <div className="allocation-card optimization-result-card allocation-card-animated">
          <div className="optimization-result-header">
            <div className="section-heading">
              <div className="section-icon optimize-icon">
                <AllocationIcon name="optimize" />
              </div>
              <div>
                <h2>
                  Optimized Allocation Plan
                </h2>

                <p>
                  AI optimization result for{" "}
                  <strong>
                    {optimizationResult.zone_name ||
                      optimizationResult.allocation_plan?.zone_name ||
                      selectedZone?.name ||
                      "selected zone"}
                  </strong>
                </p>
              </div>
            </div>

            <div
              className={`optimization-feasibility ${optimizationResult.allocation_plan?.feasible
                ? "feasible"
                : "partial"
                }`}
            >
              {optimizationResult.allocation_plan?.feasible
                ? "Feasible"
                : "Partial Coverage"}
            </div>
          </div>

          <div className="optimization-summary-grid">
            <div className="optimization-summary-item">
              <span>Source Depot</span>
              <strong>
                {optimizationResult.allocation_plan?.depot_name ||
                  "—"}
              </strong>
            </div>

            <div className="optimization-summary-item">
              <span>Destination Zone</span>
              <strong>
                {optimizationResult.allocation_plan?.zone_name ||
                  optimizationResult.zone_name ||
                  selectedZone?.name ||
                  "—"}
              </strong>
            </div>

            <div className="optimization-summary-item">
              <span>Coverage</span>
              <strong>
                {formatNumber(
                  optimizationResult.allocation_plan
                    ?.fulfillment_percent ?? 0
                )}
                %
              </strong>
            </div>

            <div className="optimization-summary-item">
              <span>Remaining Demand</span>
              <strong>
                {formatNumber(
                  Object.values(
                    optimizationResult.allocation_plan
                      ?.unmet_demand || {}
                  ).reduce(
                    (sum, value) =>
                      sum + Number(value || 0),
                    0
                  )
                )}
              </strong>
            </div>
          </div>

          <div className="optimization-demand-grid">
            <div>
              <span>Required Demand</span>
              <strong>
                {formatNumber(
                  Object.values(
                    optimizationResult.allocation_plan
                      ?.required_demand || {}
                  ).reduce(
                    (sum, value) =>
                      sum + Number(value || 0),
                    0
                  )
                )}
              </strong>
            </div>

            <div>
              <span>Allocated Demand</span>
              <strong>
                {formatNumber(
                  Object.values(
                    optimizationResult.allocation_plan
                      ?.allocated_demand || {}
                  ).reduce(
                    (sum, value) =>
                      sum + Number(value || 0),
                    0
                  )
                )}
              </strong>
            </div>

            <div>
              <span>Distance</span>
              <strong>
                {formatNumber(
                  optimizationResult.allocation_plan
                    ?.distance_km ?? 0
                )}{" "}
                km
              </strong>
            </div>

            <div>
              <span>Estimated Travel</span>
              <strong>
                {formatNumber(
                  optimizationResult.allocation_plan
                    ?.estimated_hours ?? 0
                )}{" "}
                hrs
              </strong>
            </div>
          </div>

          <div className="allocation-table-wrapper optimization-table-wrapper">
            <table className="allocation-table optimization-table">
              <thead>
                <tr>
                  <th>Source / Depot</th>
                  <th>Destination</th>
                  <th>Resource</th>
                  <th>Type</th>
                  <th>Allocated</th>
                </tr>
              </thead>

              <tbody>
                {(
                  optimizationResult.allocation_plan?.resources ||
                  []
                ).length === 0 ? (
                  <tr>
                    <td colSpan="5">
                      No resources were allocated by the optimizer.
                    </td>
                  </tr>
                ) : (
                  optimizationResult.allocation_plan.resources.map(
                    (item, index) => (
                      <tr
                        key={`${item.resource_id}-${index}`}
                      >
                        <td>
                          {item.depot_name ||
                            optimizationResult.allocation_plan
                              ?.depot_name ||
                            "—"}
                        </td>

                        <td>
                          {optimizationResult.allocation_plan
                            ?.zone_name ||
                            optimizationResult.zone_name ||
                            selectedZone?.name ||
                            "—"}
                        </td>

                        <td>
                          <strong>
                            {item.resource_name || "—"}
                          </strong>
                        </td>

                        <td>
                          {item.category || "—"}
                        </td>

                        <td>
                          {formatNumber(
                            item.quantity_dispatched ?? 0
                          )}{" "}
                          {item.unit || ""}
                        </td>
                      </tr>
                    )
                  )
                )}
              </tbody>
            </table>
          </div>

          {optimizationResult.allocation_plan?.warnings?.length > 0 && (
            <div className="optimization-warnings">
              <strong>Optimization Notes</strong>

              {optimizationResult.allocation_plan.warnings.map(
                (warning, index) => (
                  <p key={`${index}-${warning}`}>
                    {warning}
                  </p>
                )
              )}
            </div>
          )}
        </div>
      )}

      <div className="allocation-card allocation-history allocation-card-animated">
        <div className="section-heading section-heading-with-meta">
          <div className="section-heading-main">
            <div className="section-icon history-icon">
              <AllocationIcon name="history" />
            </div>
            <div>
              <h2>Allocation History</h2>
              <p>Recent resource allocation records and status.</p>
            </div>
          </div>
          <span className="section-count">{allocations.length} records</span>
        </div>

        <div className="allocation-table-wrapper">
          <table className="allocation-table">
            <thead>
              <tr>
                <th>
                  ID
                </th>

                <th>
                  Disaster / Zone
                </th>

                <th>
                  Resource
                </th>

                <th>
                  Quantity
                </th>

                <th>
                  Status
                </th>

                <th>
                  Allocated At
                </th>

                <th>
                  Action
                </th>
              </tr>
            </thead>

            <tbody>
              {allocations.length ===
                0 ? (
                <tr>
                  <td colSpan="7">
                    No allocations found.
                  </td>
                </tr>
              ) : (
                allocations
                  .slice()
                  .sort(
                    (a, b) =>
                      new Date(
                        b.allocated_at ||
                        b.created_at ||
                        0
                      ) -
                      new Date(
                        a.allocated_at ||
                        a.created_at ||
                        0
                      )
                  )
                  .map(
                    (allocation) => {
                      const zone =
                        zones.find(
                          (item) =>
                            Number(
                              item.id
                            ) ===
                            Number(
                              allocation.zone_id
                            )
                        );

                      const resource =
                        resources.find(
                          (item) =>
                            Number(
                              item.id
                            ) ===
                            Number(
                              allocation.resource_id
                            )
                        );

                      return (
                        <tr
                          key={
                            allocation.id
                          }
                        >
                          <td>
                            {
                              allocation.id
                            }
                          </td>

                          <td>
                            <strong>
                              {
                                allocation.zone_name ||
                                zone?.name ||
                                (
                                  allocation.zone_id
                                    ? `Zone #${allocation.zone_id}`
                                    : allocation.disaster_id
                                      ? `Disaster #${allocation.disaster_id}`
                                      : "—"
                                )
                              }
                            </strong>
                          </td>

                          <td>
                            <strong>
                              {
                                allocation.resource_name ||
                                resource?.name ||
                                (
                                  allocation.resource_id
                                    ? `Resource #${allocation.resource_id}`
                                    : "—"
                                )
                              }
                            </strong>
                          </td>

                          <td>
                            {formatNumber(
                              allocation.allocated_quantity ??
                              allocation.quantity ??
                              allocation.quantity_dispatched ??
                              0
                            )}
                          </td>

                          <td>
                            <span
                              className={`allocation-status ${String(
                                allocation.status ||
                                ""
                              ).toLowerCase()}`}
                            >
                              {allocation.status ||
                                "—"}
                            </span>
                          </td>

                          <td>
                            {allocation.allocated_at ||
                              allocation.created_at
                              ? new Date(
                                allocation.allocated_at ||
                                allocation.created_at
                              ).toLocaleString()
                              : "—"}
                          </td>

                          <td>
                            <button
                              className="delete-allocation-btn"
                              onClick={() =>
                                handleDeleteAllocation(
                                  allocation.id
                                )
                              }
                            >
                              <AllocationIcon name="trash" size={16} />
                              <span>Delete</span>
                            </button>
                          </td>
                        </tr>
                      );
                    }
                  )
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default Allocation;