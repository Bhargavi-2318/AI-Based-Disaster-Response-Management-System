import { useEffect, useState } from "react";

import { Link, useLocation } from "react-router-dom";
import {
  RefreshCcwDot,
  Users,
  Package,
  Building2,
} from "lucide-react";
import { MapContainer, TileLayer, CircleMarker } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import DashboardCard from "../../components/Cards/DashboardCard";
import {
  getDashboardAnalytics,
  getResources,
  getTeamSummary,
  getLiveFeed,
} from "../../services/api";
import { getZones } from "../../services/zoneService";
import "./Dashboard.css";
const formatNumber = (value) => {
  const number = Number(String(value ?? 0).replace(/,/g, ""));

  if (!Number.isFinite(number)) {
    return "0";
  }

  return new Intl.NumberFormat("en-IN").format(number);
};



function Dashboard() {
  const location = useLocation();
  const isAnalyticsPage = location.pathname === "/ai-analytics";

  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [lastDashboardSync, setLastDashboardSync] = useState(null);

  const [resourcesData, setResourcesData] = useState([]);
  const [teamSummary, setTeamSummary] = useState(null);
  const [liveFeed, setLiveFeed] = useState(null);
  const [zonesData, setZonesData] = useState([]);
  const [isDarkTheme, setIsDarkTheme] = useState(false);
  const [selectedAiZoneKey, setSelectedAiZoneKey] = useState(null);
  const [disabledRecommendations, setDisabledRecommendations] = useState([]);
  const [demandPrediction, setDemandPrediction] = useState(null);
  const [demandPredictionLoading, setDemandPredictionLoading] = useState(false);
  const [demandRecalculatedAt, setDemandRecalculatedAt] = useState(null);

  // STEP 6 — Live Demand Recalibration
  const [previousDemand, setPreviousDemand] = useState(null);
  const [updatedDemand, setUpdatedDemand] = useState(null);
  const [recalculationStatus, setRecalculationStatus] = useState("WAITING");
  const [recalculationReason, setRecalculationReason] = useState(
    "Waiting for a new assessment or scenario change"
  );
  const [selectedRecalibrationScenario, setSelectedRecalibrationScenario] =
    useState(null);

  const [scenarioResults, setScenarioResults] = useState({});
  const [scenarioLoading, setScenarioLoading] = useState(false);
  const [scenarioError, setScenarioError] = useState("");
  // STEP 7 — Response Scenarios
  // Normal Response uses the latest backend demand prediction.
  // Limited Resources and Delayed Response use /scenario/simulate.
  const [scenarioInputs, setScenarioInputs] = useState({
    availablePercent: "60",
    delayDays: "3",
  });

  // STEP 8 — Zone-wise Resource Forecast
  const [zoneForecasts, setZoneForecasts] = useState({});
  const [zoneForecastLoading, setZoneForecastLoading] = useState(false);
  const [zoneForecastError, setZoneForecastError] = useState("");

  useEffect(() => {
    const detectTheme = () => {
      const nodes = [document.documentElement, document.body];
      const page = document.querySelector(".dashboard-page");
      let current = page;
      while (current) {
        nodes.push(current);
        current = current.parentElement;
      }
      const classNames = nodes
        .map((node) => (typeof node?.className === "string" ? node.className : ""))
        .join(" ")
        .toLowerCase();

      if (classNames.includes("dark-theme") || classNames.includes("dark-mode")) {
        setIsDarkTheme(true);
        return;
      }

      if (classNames.includes("light-theme") || classNames.includes("light-mode")) {
        setIsDarkTheme(false);
        return;
      }

      const background = page ? getComputedStyle(page).backgroundColor : "";
      const match = background.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);

      if (match) {
        const brightness =
          Number(match[1]) * 0.299 +
          Number(match[2]) * 0.587 +
          Number(match[3]) * 0.114;
        setIsDarkTheme(brightness < 140);
      }
    };

    detectTheme();

    const observer = new MutationObserver(detectTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style"] });
    observer.observe(document.body, { attributes: true, attributeFilter: ["class", "style"] });

    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    loadDashboard();
  }, []);

  const loadDashboard = async ({ refresh = false } = {}) => {
    try {
      setError("");
      if (refresh) {
        setRefreshing(true);
      }

      const cachedDashboard =
        sessionStorage.getItem("dashboardAnalytics");

      const cachedTeams =
        sessionStorage.getItem("dashboardTeams");

      const cachedResources =
        sessionStorage.getItem("dashboardResources");

      const cachedFeed =
        sessionStorage.getItem("dashboardFeed");

      const cachedZones =
        sessionStorage.getItem("dashboardZones");

      if (cachedDashboard) {
        setDashboard(JSON.parse(cachedDashboard));
      }

      if (cachedTeams) {
        setTeamSummary(JSON.parse(cachedTeams));
      }

      if (cachedResources) {
        setResourcesData(JSON.parse(cachedResources));
      }

      if (cachedFeed) {
        setLiveFeed(JSON.parse(cachedFeed));
      }

      if (cachedZones) {
        setZonesData(JSON.parse(cachedZones));
      }

      const results = await Promise.allSettled([
        getDashboardAnalytics(),
        getTeamSummary(),
        getResources(),
        getLiveFeed(),
        getZones(),
      ]);

      const dashboardResult = results[0];
      const teamResult = results[1];
      const resourceResult = results[2];
      const feedResult = results[3];
      const zonesResult = results[4];

      if (dashboardResult.status === "fulfilled") {
        const dashboardData = dashboardResult.value;

        setDashboard(dashboardData);

        sessionStorage.setItem(
          "dashboardAnalytics",
          JSON.stringify(dashboardData)
        );
      }

      if (teamResult.status === "fulfilled") {
        const teams = teamResult.value;

        setTeamSummary(teams);

        sessionStorage.setItem(
          "dashboardTeams",
          JSON.stringify(teams)
        );
      }

      if (resourceResult.status === "fulfilled") {
        const resourceResponse = resourceResult.value;

        const resourceList = Array.isArray(resourceResponse)
          ? resourceResponse
          : Array.isArray(resourceResponse?.value)
            ? resourceResponse.value
            : Array.isArray(resourceResponse?.data)
              ? resourceResponse.data
              : [];

        setResourcesData(resourceList);

        sessionStorage.setItem(
          "dashboardResources",
          JSON.stringify(resourceList)
        );
      }

      if (feedResult.status === "fulfilled") {
        const feed = feedResult.value;

        setLiveFeed(feed || null);

        sessionStorage.setItem(
          "dashboardFeed",
          JSON.stringify(feed || null)
        );
      }

      if (zonesResult.status === "fulfilled") {
        const zones = Array.isArray(zonesResult.value)
          ? zonesResult.value
          : [];

        setZonesData(zones);

        sessionStorage.setItem(
          "dashboardZones",
          JSON.stringify(zones)
        );
      }

      const failedRequests = results.filter(
        (result) => result.status === "rejected"
      );

      if (failedRequests.length === results.length) {
        setError("Unable to load dashboard data.");
      }
    } catch (error) {
      console.error("Dashboard API error:", error);
      setError("Unable to load dashboard data.");
    } finally {
      setLoading(false);
      setLastDashboardSync(new Date());
      if (refresh) {
        setRefreshing(false);
      }
    }
  };

  const zones = dashboard?.zones || {};
  const resources = dashboard?.resources || {};
  const teams = dashboard?.teams || {};
  const depots = dashboard?.depots || {};

  const activeZones = zones.active ?? 0;

  // Affected population is calculated from the currently loaded active zones
  // so newly added zones (including Nepal — Rasuwa) are reflected immediately.
  // Keep the dashboard analytics value as a fallback if zone data is unavailable.
  const affectedPopulation =
    zonesData.length > 0
      ? zonesData
        .filter((zone) => zone?.is_active !== 0)
        .reduce(
          (sum, zone) =>
            sum + Number(zone?.population_affected ?? 0),
          0
        )
      : Number(zones.total_affected ?? 0);

  const highRisk = zones.severity?.high ?? 0;
  const mediumRisk = zones.severity?.medium ?? 0;
  const lowRisk = zones.severity?.low ?? 0;

  const totalResources =
    resources.total ??
    resources.total_items ??
    0;

  const totalTeams = teams.total ?? 0;

  const totalDepots =
    depots.total ??
    depots.active ??
    0;


  const activeAiZones = [...zonesData]
    .filter((zone) => zone?.is_active !== 0)
    .sort(
      (a, b) =>
        Number(b?.severity_score ?? 0) -
        Number(a?.severity_score ?? 0)
    );

  const getAiZoneKey = (zone) =>
    String(
      zone?.id ??
      zone?.zone_id ??
      `${zone?.name ?? "zone"}-${zone?.state ?? ""}-${zone?.latitude ?? ""}-${zone?.longitude ?? ""}`
    );

  const defaultAiZone = activeAiZones[0] || null;

  const aiZone =
    activeAiZones.find(
      (zone) => getAiZoneKey(zone) === selectedAiZoneKey
    ) || defaultAiZone;

  useEffect(() => {
    if (!selectedAiZoneKey && defaultAiZone) {
      setSelectedAiZoneKey(getAiZoneKey(defaultAiZone));
      return;
    }

    if (
      selectedAiZoneKey &&
      !activeAiZones.some(
        (zone) => getAiZoneKey(zone) === selectedAiZoneKey
      )
    ) {
      setSelectedAiZoneKey(
        defaultAiZone ? getAiZoneKey(defaultAiZone) : null
      );
    }
  }, [zonesData, selectedAiZoneKey]);

  useEffect(() => {
    setDisabledRecommendations([]);
    setScenarioResults({});
    setScenarioError("");
    setPreviousDemand(null);
    setUpdatedDemand(null);
    setSelectedRecalibrationScenario(null);
    setRecalculationStatus("WAITING");
    setRecalculationReason("Waiting for the selected zone demand assessment");
  }, [selectedAiZoneKey]);

  useEffect(() => {
    const zoneId = aiZone?.id ?? aiZone?.zone_id;

    if (!zoneId) {
      setDemandPrediction(null);
      return;
    }

    let cancelled = false;

    const loadDemandPrediction = async () => {
      try {
        setDemandPredictionLoading(true);

        const response = await fetch(
          `http://127.0.0.1:8000/predict/demand/${zoneId}`,
          {
            method: "POST",
            headers: {
              Accept: "application/json",
            },
          }
        );

        if (!response.ok) {
          throw new Error(`Demand prediction request failed: ${response.status}`);
        }

        const data = await response.json();

        if (!cancelled) {
          const latestDemand = normalizeDemand(data);

          setDemandPrediction(data);

          // Initial load is the baseline assessment.
          // Show the same baseline in both columns until a new
          // recalculation/scenario produces a changed value.
          setPreviousDemand(latestDemand);
          setUpdatedDemand(latestDemand);

          setSelectedRecalibrationScenario(null);
          setRecalculationStatus("INITIALIZED");
          setRecalculationReason(
            "Latest AI demand assessment loaded for the selected zone"
          );
          setDemandRecalculatedAt(new Date());
        }
      } catch (error) {
        console.error("Demand prediction error:", error);
        if (!cancelled) {
          setDemandPrediction(null);
        }
      } finally {
        if (!cancelled) {
          setDemandPredictionLoading(false);
        }
      }
    };

    loadDemandPrediction();

    return () => {
      cancelled = true;
    };
  }, [aiZone?.id, aiZone?.zone_id]);

  const normalizeDemand = (data) => {
    const source =
      data?.demand ??
      data?.prediction ??
      data?.adjusted_demand ??
      data ??
      {};

    return {
      food_needed: Number(
        source?.food_needed ??
        source?.food_packets ??
        source?.food ??
        0
      ),
      water_needed: Number(
        source?.water_needed ??
        source?.water_liters ??
        source?.water ??
        0
      ),
      medical_needed: Number(
        source?.medical_needed ??
        source?.medical_kits ??
        source?.medical ??
        0
      ),
      shelter_needed: Number(
        source?.shelter_needed ??
        source?.shelter_capacity ??
        source?.shelter ??
        0
      ),
      rescue_vehicles: Number(
        source?.rescue_vehicles ??
        source?.rescue_vehicle ??
        0
      ),
      personnel_needed: Number(
        source?.personnel_needed ??
        source?.personnel ??
        0
      ),
    };
  };

  const normalizeConfidence = (data) => {
    const raw = Number(
      data?.confidence_level ??
      data?.confidence ??
      data?.prediction?.confidence ??
      data?.model_confidence ??
      data?.prediction_confidence
    );

    if (!Number.isFinite(raw)) {
      return null;
    }

    const percentage = raw <= 1 ? raw * 100 : raw;

    return Math.round(
      Math.min(100, Math.max(0, percentage))
    );
  };
  const normalizePredictionInterval = (data) => {
    const interval =
      data?.prediction_range_95 ??
      data?.prediction_interval_95 ??
      data?.confidence_interval_95 ??
      data?.confidence_interval ??
      {};

    const getRange = (...keys) => {
      const value =
        keys.reduce(
          (found, key) => found ?? interval?.[key],
          null
        ) ?? {};

      const lower = Number(value?.lower);
      const upper = Number(value?.upper);

      if (!Number.isFinite(lower) || !Number.isFinite(upper)) {
        return null;
      }

      return {
        lower: Math.max(0, lower),
        upper: Math.max(0, upper),
      };
    };

    return {
      food: getRange("food", "food_packets", "food_needed"),
      water: getRange("water", "water_liters", "water_needed"),
      medical: getRange("medical", "medical_kits", "medical_needed"),
      shelter: getRange(
        "shelter",
        "shelter_capacity",
        "shelter_needed"
      ),
    };
  };

  useEffect(() => {
    const zones = zonesData.filter(
      (zone) => zone?.is_active !== 0 && (zone?.id ?? zone?.zone_id)
    );

    if (zones.length === 0) {
      setZoneForecasts({});
      setZoneForecastError("");
      setZoneForecastLoading(false);
      return;
    }

    let cancelled = false;

    const loadZoneForecasts = async () => {
      try {
        setZoneForecastLoading(true);
        setZoneForecastError("");

        const results = await Promise.allSettled(
          zones.map(async (zone) => {
            const zoneId = zone?.id ?? zone?.zone_id;

            const response = await fetch(
              `http://127.0.0.1:8000/predict/demand/${zoneId}`,
              {
                method: "POST",
                headers: {
                  Accept: "application/json",
                },
              }
            );

            if (!response.ok) {
              throw new Error(
                `Demand prediction failed for zone ${zoneId}: ${response.status}`
              );
            }

            const data = await response.json();

            return {
              zoneId: String(zoneId),
              demand: normalizeDemand(data),
              confidence: normalizeConfidence(data),
              predictionInterval: normalizePredictionInterval(data),
              method: data?.method ?? "unknown",
              modelVersion: data?.model_version ?? "1.0",
            };
          })
        );

        if (cancelled) {
          return;
        }

        const nextForecasts = {};

        results.forEach((result) => {
          if (result.status === "fulfilled") {
            nextForecasts[result.value.zoneId] = result.value;
          }
        });

        const failedCount = results.filter(
          (result) => result.status === "rejected"
        ).length;

        setZoneForecasts(nextForecasts);

        if (failedCount > 0) {
          setZoneForecastError(
            `${failedCount} zone forecast${failedCount === 1 ? "" : "s"} could not be loaded.`
          );
        }
      } catch (error) {
        console.error("Zone-wise resource forecast error:", error);

        if (!cancelled) {
          setZoneForecasts({});
          setZoneForecastError(
            error?.message || "Zone-wise resource forecast could not be loaded."
          );
        }
      } finally {
        if (!cancelled) {
          setZoneForecastLoading(false);
        }
      }
    };

    loadZoneForecasts();

    return () => {
      cancelled = true;
    };
  }, [zonesData]);

  const runScenarioAnalysis = async () => {
    const zoneId = aiZone?.id ?? aiZone?.zone_id;

    if (!zoneId) {
      setScenarioError("Select a zone before running response scenarios.");
      return;
    }

    if (!demandPrediction) {
      setScenarioError(
        "Latest demand prediction is not available for the selected zone."
      );
      return;
    }

    const availablePercent = Number(
      scenarioInputs.availablePercent
    );

    const delayDays = Number(
      scenarioInputs.delayDays
    );

    if (
      !Number.isFinite(availablePercent) ||
      availablePercent < 0 ||
      availablePercent > 100
    ) {
      setScenarioError(
        "Limited Resources availability must be between 0 and 100%."
      );
      return;
    }

    if (!Number.isFinite(delayDays) || delayDays < 0) {
      setScenarioError(
        "Delayed Response must use a valid delay in days."
      );
      return;
    }

    const prediction = normalizeDemand(demandPrediction);

    try {
      setScenarioLoading(true);
      setScenarioError("");
      setScenarioResults({});

      // Normal Response: refresh the baseline from the real backend.
      const normalResponse = await fetch(
        `http://127.0.0.1:8000/predict/demand/${zoneId}`,
        {
          method: "POST",
          headers: {
            Accept: "application/json",
          },
        }
      );

      if (!normalResponse.ok) {
        const detail = await normalResponse.text();

        throw new Error(
          `Normal Response failed (${normalResponse.status}): ${detail}`
        );
      }

      const normalData = await normalResponse.json();

      // Limited Resources + Delayed Response: real scenario backend.
      const [limitedResponse, delayedResponse] = await Promise.all([
        fetch(
          "http://127.0.0.1:8000/scenario/simulate",
          {
            method: "POST",
            headers: {
              Accept: "application/json",
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              prediction,
              scenario: "resource_shortage",
              available_percent: availablePercent,
            }),
          }
        ),
        fetch(
          "http://127.0.0.1:8000/scenario/simulate",
          {
            method: "POST",
            headers: {
              Accept: "application/json",
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              prediction,
              scenario: "relief_delay",
              delay_days: delayDays,
            }),
          }
        ),
      ]);

      if (!limitedResponse.ok) {
        const detail = await limitedResponse.text();

        throw new Error(
          `Limited Resources failed (${limitedResponse.status}): ${detail}`
        );
      }

      if (!delayedResponse.ok) {
        const detail = await delayedResponse.text();

        throw new Error(
          `Delayed Response failed (${delayedResponse.status}): ${detail}`
        );
      }

      const limitedData = await limitedResponse.json();
      const delayedData = await delayedResponse.json();

      const normalDemand = normalizeDemand(
        normalData
      );

      const limitedDemand = normalizeDemand(
        limitedData
      );

      const delayedDemand = normalizeDemand(
        delayedData
      );

      const results = {
        normal_response: normalDemand,
        limited_resources: limitedDemand,
        delayed_response: delayedDemand,
      };

      setScenarioResults(results);

      setDemandPrediction(normalData);
      setUpdatedDemand(normalDemand);
      setPreviousDemand(normalDemand);

      setSelectedRecalibrationScenario(null);
      setRecalculationStatus("SCENARIOS_READY");
      setRecalculationReason(
        "Three response scenarios calculated from backend services"
      );
      setDemandRecalculatedAt(new Date());
    } catch (error) {
      console.error("Response scenario error:", error);

      setScenarioError(
        error?.message ||
        "Unable to calculate response scenarios."
      );
    } finally {
      setScenarioLoading(false);
    }
  };

  const applyScenarioToLiveDemand = (scenarioKey, scenarioLabel) => {
    const scenarioResult = scenarioResults?.[scenarioKey];
    if (!scenarioResult || !demandPrediction) return;
    setPreviousDemand(normalizeDemand(demandPrediction));
    setUpdatedDemand(normalizeDemand(scenarioResult));
    setSelectedRecalibrationScenario(scenarioKey);
    setRecalculationStatus("UPDATED");
    setRecalculationReason(`Demand updated after ${scenarioLabel} scenario`);
    setDemandRecalculatedAt(new Date());
  };

  const aiRiskScore = Math.min(
    100,
    Math.max(0, Math.round(Number(aiZone?.severity_score ?? 0) * 10))
  );

  const aiRiskLevel = String(
    aiZone?.severity || "high"
  ).toUpperCase();

  const aiPopulation = Number(
    aiZone?.population_affected ?? 0
  );

  const aiHistoricalRisk = String(
    aiZone?.historical_risk ||
    (Number(aiZone?.severity_score ?? 0) >= 7
      ? "high"
      : Number(aiZone?.severity_score ?? 0) >= 4
        ? "medium"
        : "low")
  ).toUpperCase();

  const aiResourceShortage =
    aiZone?.resource_shortage !== undefined
      ? (aiZone.resource_shortage ? "YES" : "NO")
      : aiRiskLevel === "HIGH"
        ? "YES"
        : "NO";

  const aiZoneName = aiZone?.name || "Wayanad";
  const aiZoneState = aiZone?.state || "Kerala";

  const vulnerabilityFactors =
    demandPrediction?.vulnerability_factors ?? {};

  const baseDemand =
    demandPrediction?.base_demand ?? {};

  const adjustedDemand =
    demandPrediction?.adjusted_demand ??
    demandPrediction?.prediction ??
    {};

  const vulnerabilityAdjustmentPercent =
    demandPrediction?.vulnerability_adjustment_percent;
  const aiDisasterType = String(
    aiZone?.disaster_type || "disaster"
  ).replace(/^./, (letter) => letter.toUpperCase());

  const aiRiskExplanation = aiZone
    ? `${aiZoneName}, ${aiZoneState} is currently classified as ${aiRiskLevel} risk due to ${aiDisasterType.toLowerCase()} conditions, a ${Number(aiZone?.vulnerability_index ?? 0).toFixed(2)} vulnerability index, and ${formatNumber(aiPopulation)} affected people.`
    : "AI risk analysis will appear when live zone data is available.";

  const totalAvailable = resourcesData.reduce(
    (sum, item) =>
      sum + Number(item.quantity_available || 0),
    0
  );

  const totalDeployed = resourcesData.reduce(
    (sum, item) =>
      sum + Number(item.quantity_deployed || 0),
    0
  );

  const totalResourceStock =
    totalAvailable + totalDeployed;

  const resourceUtilization =
    totalResourceStock > 0
      ? Math.round(
        (totalDeployed / totalResourceStock) * 100
      )
      : 0;

  const dashboardResourceGroups = resourcesData.reduce(
    (groups, resource) => {
      const name = String(
        resource?.name || `Resource #${resource?.id ?? "unknown"}`
      ).trim();

      const key = name.toLowerCase();

      if (!groups[key]) {
        groups[key] = {
          key,
          name,
          available: 0,
          deployed: 0,
        };
      }

      groups[key].available += Number(
        resource?.quantity_available ?? 0
      );

      groups[key].deployed += Number(
        resource?.quantity_deployed ?? 0
      );

      return groups;
    },
    {}
  );

  const uniqueDashboardResources =
    Object.values(dashboardResourceGroups);

  /*
   * RESOURCE ALLOCATION INTELLIGENCE
   * Uses backend resource fields when available.
   * Falls back to current stock so the dashboard never shows fake data.
   */
  const allocationRequired = resourcesData.reduce(
    (sum, item) => {
      const explicitRequired = Number(
        item.quantity_required ??
        item.required_quantity ??
        item.quantity_needed ??
        item.required ??
        0
      );

      const available = Number(item.quantity_available ?? 0);
      const allocated = Number(
        item.quantity_allocated ??
        item.quantity_deployed ??
        item.quantity_dispatched ??
        0
      );

      const required = explicitRequired > 0
        ? explicitRequired
        : available + allocated;

      return sum + required;
    },
    0
  );

  const allocationAvailable = resourcesData.reduce(
    (sum, item) =>
      sum + Number(item.quantity_available ?? 0),
    0
  );

  const allocationAllocated = resourcesData.reduce(
    (sum, item) =>
      sum + Number(
        item.quantity_allocated ??
        item.quantity_deployed ??
        item.quantity_dispatched ??
        0
      ),
    0
  );

  const allocationRemaining = Math.max(
    allocationRequired - allocationAllocated,
    0
  );

  const allocationProgress = allocationRequired > 0
    ? Math.min(
      100,
      Math.round((allocationAllocated / allocationRequired) * 100)
    )
    : 0;

  const teamDeployed =
    teamSummary?.deployed ??
    teams.deployed ??
    0;

  const teamTransit =
    teamSummary?.transit ??
    teams.transit ??
    0;

  const teamStandby =
    teamSummary?.standby ??
    teams.standby ??
    0;

  const teamOffline =
    teamSummary?.offline ??
    teams.offline ??
    0;

  const teamAssigned =
    teamSummary?.assigned ??
    0;

  const teamUnassigned =
    teamSummary?.unassigned ??
    0;

  const teamMembers =
    teamSummary?.members ??
    teams.total_members ??
    0;

  const teamStatusTotal =
    Number(teamDeployed || 0) +
    Number(teamTransit || 0) +
    Number(teamStandby || 0) +
    Number(teamOffline || 0);

  const teamTotalNumber = Math.max(
    Number(teamSummary?.total ?? teams.total ?? 0) || 0,
    teamStatusTotal
  );

  const deployedPct =
    teamTotalNumber > 0
      ? Math.round((Number(teamDeployed || 0) / teamTotalNumber) * 100)
      : 0;

  const transitPct =
    teamTotalNumber > 0
      ? Math.round((Number(teamTransit || 0) / teamTotalNumber) * 100)
      : 0;

  const standbyPct =
    teamTotalNumber > 0
      ? Math.round((Number(teamStandby || 0) / teamTotalNumber) * 100)
      : 0;

  const offlinePct =
    teamTotalNumber > 0
      ? Math.round((Number(teamOffline || 0) / teamTotalNumber) * 100)
      : 0;

  const assignmentPct =
    teamTotalNumber > 0
      ? Math.min(
        100,
        Math.round(
          (Number(teamAssigned || 0) / teamTotalNumber) * 100
        )
      )
      : 0;

  const operationalTeams =
    Number(teamDeployed || 0) + Number(teamTransit || 0);

  const readinessPct =
    teamTotalNumber > 0
      ? Math.min(
        100,
        Math.round(
          ((Number(teamDeployed || 0) +
            Number(teamStandby || 0)) /
            teamTotalNumber) *
          100
        )
      )
      : 0;

  const priorityZones = [
    {
      name: "Wayanad",
      state: "Kerala",
      disaster_type: "Landslide / Flood",
      severity: "high",
    },
    {
      name: "Brahmaputra",
      state: "Assam",
      disaster_type: "River Flood",
      severity: "high",
    },
    {
      name: "Puri",
      state: "Odisha",
      disaster_type: "Cyclone",
      severity: "high",
    },
  ];

  const mapZones = [
    { lat: 11.6854, lng: 76.1320, severity: "high" },
    { lat: 26.2000, lng: 92.9000, severity: "high" },
    { lat: 19.8135, lng: 85.8312, severity: "high" },
    { lat: 34.0837, lng: 74.7973, severity: "medium" },
    { lat: 23.2599, lng: 77.4126, severity: "medium" },
    { lat: 21.1702, lng: 72.8311, severity: "medium" },
    { lat: 15.3173, lng: 75.7139, severity: "low" },
    { lat: 17.3850, lng: 78.4867, severity: "low" },
    { lat: 13.0827, lng: 80.2707, severity: "low" },
    { lat: 28.2777749, lng: 85.3777789, severity: "high" },
  ];

  const mapRiskColors = {
    high: "#ef4444",
    medium: "#f97316",
    low: "#22c55e",
  };

  const mapActiveZones = mapZones.length;
  const mapHighRisk = mapZones.filter(
    (zone) => zone.severity === "high"
  ).length;
  const mapMediumRisk = mapZones.filter(
    (zone) => zone.severity === "medium"
  ).length;
  const mapLowRisk = mapZones.filter(
    (zone) => zone.severity === "low"
  ).length;

  const mapHighRiskPct = mapActiveZones
    ? Math.round((mapHighRisk / mapActiveZones) * 100)
    : 0;

  const mapMediumRiskPct = mapActiveZones
    ? Math.round((mapMediumRisk / mapActiveZones) * 100)
    : 0;

  const mapLowRiskPct = mapActiveZones
    ? Math.round((mapLowRisk / mapActiveZones) * 100)
    : 0;

  const mapLiveZoneSummary = [...activeAiZones].slice(0, 9);

  const getZoneDisplayName = (zone) =>
    zone?.name || zone?.zone_name || "Unnamed Zone";

  const getZoneDisplayState = (zone) =>
    zone?.state || zone?.region || "";

  const getZoneScore = (zone) =>
    Math.round(
      Number(
        zone?.risk_score ??
        zone?.ai_risk_score ??
        zone?.severity_score ??
        0
      )
    );

  const getZoneRiskLevel = (zone) =>
    String(
      zone?.risk_level ??
      zone?.risk ??
      zone?.severity ??
      "LOW"
    ).toUpperCase();

  const getRiskClassName = (level) => {
    const value = String(level || "LOW").toLowerCase();

    if (value === "high") return "high";
    if (value === "medium") return "medium";
    return "low";
  };

  const getRiskClass = (severity) => {
    const value = String(
      severity || ""
    ).toLowerCase();

    if (value === "critical") {
      return "critical-badge";
    }

    if (value === "high") {
      return "high-badge";
    }

    if (value === "medium") {
      return "medium-badge";
    }

    return "low-badge";
  };

  const getDisasterCategory = (value) => {
    const type = String(value || "").toLowerCase();

    if (type.includes("earthquake") || type === "eq") {
      return "Earthquake";
    }

    if (type.includes("flood") || type === "fl") {
      return "Flood";
    }

    if (
      type.includes("cyclone") ||
      type.includes("tropical") ||
      type === "tc" ||
      type === "cy"
    ) {
      return "Cyclone";
    }

    if (type.includes("landslide") || type === "ls") {
      return "Landslide";
    }

    return null;
  };

  const disasterTypes = [
    "Flood",
    "Cyclone",
    "Landslide",
  ];

  const disasterDistribution = disasterTypes.map((type) => {
    const count = zonesData.filter((zone) => {
      if (zone?.is_active === 0) {
        return false;
      }

      return getDisasterCategory(zone?.disaster_type) === type;
    }).length;

    return {
      type,
      count,
    };
  });

  const disasterDistributionMax = Math.max(
    ...disasterDistribution.map((item) => item.count),
    1
  );

  /* =========================================================
     STEP 10 — AI RECOMMENDATIONS
     Derived from current AI risk + live zone/resource data
     ========================================================= */

  const aiRecommendationZone = aiZone;

  const aiRecommendationDisaster = String(
    aiRecommendationZone?.disaster_type || ""
  ).toLowerCase();

  const aiRecommendations = [];

  if (
    aiRiskLevel === "HIGH" ||
    aiRiskLevel === "CRITICAL" ||
    aiResourceShortage === "YES"
  ) {
    aiRecommendations.push("Deploy medical teams");
  }

  if (
    aiRecommendationDisaster.includes("flood") ||
    aiRecommendationDisaster.includes("landslide")
  ) {
    aiRecommendations.push("Increase ORS packet supply");
  } else {
    aiRecommendations.push("Increase emergency medical supplies");
  }

  if (
    aiRiskLevel === "HIGH" ||
    aiRiskLevel === "CRITICAL"
  ) {
    aiRecommendations.push(`Move resources to ${aiZoneName}`);
  } else {
    aiRecommendations.push(`Review resources for ${aiZoneName}`);
  }

  const aiRecommendationStatus =
    aiRecommendationZone &&
      aiRecommendationZone?.is_active !== 0
      ? "Ready"
      : "Awaiting live zone data";

  const toggleRecommendation = (recommendation) => {
    setDisabledRecommendations((current) =>
      current.includes(recommendation)
        ? current.filter((item) => item !== recommendation)
        : [...current, recommendation]
    );
  };

  const enabledRecommendationCount = aiRecommendations.filter(
    (recommendation) => !disabledRecommendations.includes(recommendation)
  ).length;

  const getFeedEvents = () => {
    const gdacsEvents = Array.isArray(liveFeed?.gdacs?.events)
      ? liveFeed.gdacs.events
      : [];

    const usgsEvents = Array.isArray(liveFeed?.usgs?.events)
      ? liveFeed.usgs.events
      : [];

    return [
      ...gdacsEvents.map((event) => ({ ...event, source: "GDACS" })),
      ...usgsEvents.map((event) => ({ ...event, source: "USGS" })),
    ];
  };

  const getEventSeverity = (event) => {
    const alert = String(
      event?.alertlevel ||
      event?.alert_level ||
      event?.episodealertlevel ||
      ""
    ).toLowerCase();

    if (alert === "red") return "high";
    if (alert === "orange") return "medium";

    const magnitude = Number(
      event?.magnitude ?? event?.properties?.magnitude ?? event?.properties?.mag ?? 0
    );

    if (magnitude >= 6) return "high";
    if (magnitude >= 4.5) return "medium";
    return "low";
  };

  const getEventTitle = (event) => {
    const type = String(
      event?.eventtype ||
      event?.event_type ||
      event?.properties?.eventtype ||
      event?.properties?.event_type ||
      "disaster"
    ).toLowerCase();

    const name =
      event?.title ||
      event?.name ||
      event?.place ||
      event?.properties?.title ||
      event?.properties?.place ||
      "Disaster event";

    if (type.includes("earthquake") || type === "eq") {
      return "Earthquake detected";
    }

    if (type.includes("flood") || type === "fl") {
      return "Flood warning";
    }

    if (type.includes("cyclone") || type === "tc" || type === "cy") {
      return "Cyclone warning";
    }

    if (type.includes("landslide")) {
      return "Landslide alert";
    }

    return name;
  };

  const getEventTime = (event) => {
    const raw =
      event?.fromdate ||
      event?.date ||
      event?.time ||
      event?.properties?.fromdate ||
      event?.properties?.date ||
      event?.properties?.time;

    if (!raw) return "Live";

    const date = new Date(raw);
    if (Number.isNaN(date.getTime())) return "Live";

    const diffSeconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));

    if (diffSeconds < 60) return "Just now";
    if (diffSeconds < 3600) return `${Math.floor(diffSeconds / 60)} min ago`;
    if (diffSeconds < 86400) return `${Math.floor(diffSeconds / 3600)} hr ago`;
    if (diffSeconds < 604800) return `${Math.floor(diffSeconds / 86400)} days ago`;

    return date.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
    });
  };

  const recentFeedEvents = getFeedEvents()
    .map((event, index) => ({
      ...event,
      id: event?.id ?? event?.eventid ?? event?.event_id ?? `${event?.source || "feed"}-${index}`,
      severity: getEventSeverity(event),
      title: getEventTitle(event),
      location:
        event?.zone_name ||
        event?.zone ||
        event?.place ||
        event?.properties?.place ||
        event?.country ||
        "India",
      time: getEventTime(event),
    }))
    .sort((a, b) => {
      const aTime = new Date(a?.fromdate || a?.date || a?.time || 0).getTime();
      const bTime = new Date(b?.fromdate || b?.date || b?.time || 0).getTime();
      return (Number.isFinite(bTime) ? bTime : 0) - (Number.isFinite(aTime) ? aTime : 0);
    })
    .slice(0, 4);

  const recentAlerts = recentFeedEvents.length > 0
    ? recentFeedEvents
    : priorityZones.slice(0, 3).map((zone, index) => ({
      id: `zone-alert-${index}`,
      severity: zone.severity,
      title:
        zone.disaster_type.toLowerCase().includes("flood")
          ? "Flood warning"
          : zone.disaster_type.toLowerCase().includes("cyclone")
            ? "Cyclone warning"
            : "Landslide alert",
      location: `${zone.name} Zone`,
      time: "Active now",
      zoneName: zone.name,
    }));

  // Normalize the backend confidence field before rendering it.
  // Supports confidence, confidence_level, model_confidence, and prediction_confidence.
  const predictionConfidence = normalizeConfidence(demandPrediction);
  const selectedDemand = normalizeDemand(demandPrediction);
  const selectedPredictionInterval =
    normalizePredictionInterval(demandPrediction);
  const predictionMethod =
    demandPrediction?.method ?? "unknown";
  const predictionModelVersion =
    demandPrediction?.model_version ?? "1.0";

  /*
    IMPORTANT:
    Do not show KPI cards with temporary zero values.
    Show loading screen until first dashboard data is available.
  */
  if (loading && !dashboard) {
    return (
      <div className="dashboard-page">
        <div
          style={{
            minHeight: "70vh",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: "16px",
            color: "#60a5fa",
          }}
        >
          Loading command center...
        </div>
      </div>
    );
  }

  return (
    <>
      <style>{`
        /* =========================================================
           MILESTONE 2 — DEMAND INTELLIGENCE
           ========================================================= */

        .dashboard-page .demand-intelligence-panel {
          position: relative;
          overflow: hidden;
          margin-top: 12px;
          padding: 20px;
          border: 1px solid rgba(56, 189, 248, 0.18);
          border-radius: 14px;
          background: linear-gradient(145deg, rgba(10, 22, 39, 0.96), rgba(7, 16, 30, 0.98));
        }

        .dashboard-page .demand-intelligence-header {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 16px;
          margin-bottom: 16px;
        }

        .dashboard-page .demand-intelligence-header h2 {
          margin: 5px 0 0;
          color: #f8fafc;
          font-size: 18px;
          font-weight: 800;
        }

        .dashboard-page .demand-intelligence-header p {
          margin: 5px 0 0;
          color: #94a3b8;
          font-size: 14px;
        }

        .dashboard-page .demand-intelligence-live {
          padding: 6px 9px;
          border: 1px solid rgba(34, 197, 94, 0.22);
          border-radius: 999px;
          color: #4ade80;
          background: rgba(34, 197, 94, 0.07);
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 0.8px;
          white-space: nowrap;
        }

        .dashboard-page .demand-intelligence-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 10px;
        }

        .dashboard-page .demand-intelligence-metric {
          padding: 14px;
          border: 1px solid #1e293b;
          border-radius: 11px;
          background: rgba(15, 23, 42, 0.72);
        }

        .dashboard-page .demand-intelligence-metric span {
          display: block;
          color: #64748b;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 0.9px;
        }

        .dashboard-page .demand-intelligence-metric strong {
          display: block;
          margin-top: 6px;
          color: #f8fafc;
          font-size: 20px;
          line-height: 1.1;
        }

        .dashboard-page .demand-zone-summary-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 10px;
        }

        .dashboard-page .demand-zone-card {
          padding: 14px;
          border: 1px solid #1e293b;
          border-radius: 11px;
          background: rgba(15, 23, 42, 0.72);
          transition: border-color 0.2s ease, transform 0.2s ease;
        }

        .dashboard-page .demand-zone-card:hover,
        .dashboard-page .demand-zone-card.selected {
          border-color: rgba(56, 189, 248, 0.45);
          transform: translateY(-1px);
        }

        .dashboard-page .demand-zone-card-header {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 10px;
          margin-bottom: 12px;
        }

        .dashboard-page .demand-zone-card-header strong {
          display: block;
          color: #f8fafc;
          font-size: 15px;
          font-weight: 800;
        }

        .dashboard-page .demand-zone-card-header span {
          display: block;
          margin-top: 3px;
          color: #64748b;
          font-size: 12px;
        }

        .dashboard-page .demand-zone-card-header em {
          padding: 4px 7px;
          border-radius: 999px;
          font-size: 10px;
          font-style: normal;
          font-weight: 850;
          letter-spacing: 0.5px;
        }

        .dashboard-page .demand-zone-card-header em.high {
          color: #f87171;
          background: rgba(239, 68, 68, 0.09);
        }

        .dashboard-page .demand-zone-card-header em.medium {
          color: #fb923c;
          background: rgba(249, 115, 22, 0.09);
        }

        .dashboard-page .demand-zone-card-header em.low {
          color: #4ade80;
          background: rgba(34, 197, 94, 0.09);
        }

        .dashboard-page .demand-zone-metrics {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 7px;
        }

        .dashboard-page .demand-zone-metrics > div {
          min-width: 0;
          padding: 8px;
          border-radius: 8px;
          background: rgba(2, 6, 23, 0.42);
        }

        .dashboard-page .demand-zone-metrics span {
          display: block;
          color: #64748b;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 0.6px;
        }

        .dashboard-page .demand-zone-metrics strong {
          display: block;
          margin-top: 4px;
          overflow: hidden;
          color: #e2e8f0;
          font-size: 14px;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .dashboard-page .demand-zone-card-footer {
          display: flex;
          justify-content: space-between;
          gap: 8px;
          margin-top: 10px;
          color: #64748b;
          font-size: 11px;
        }

        .dashboard-page .demand-zone-empty {
          grid-column: 1 / -1;
          padding: 24px;
          border: 1px dashed #334155;
          border-radius: 11px;
          color: #64748b;
          text-align: center;
          font-size: 13px;
        }

        body.light-theme .dashboard-page .demand-zone-card {
          border-color: #e2e8f0;
          background: #f8fafc;
        }

        body.light-theme .dashboard-page .demand-zone-card:hover,
        body.light-theme .dashboard-page .demand-zone-card.selected {
          border-color: #93c5fd;
        }

        body.light-theme .dashboard-page .demand-zone-card-header strong {
          color: #0f172a;
        }

        body.light-theme .dashboard-page .demand-zone-metrics > div {
          background: #ffffff;
        }

        body.light-theme .dashboard-page .demand-zone-metrics strong {
          color: #1e293b;
        }

        body.light-theme .dashboard-page .demand-zone-empty {
          border-color: #cbd5e1;
        }

        .dashboard-page .demand-intelligence-footer {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          margin-top: 13px;
          padding-top: 12px;
          border-top: 1px solid #1e293b;
        }

        .dashboard-page .demand-intelligence-footer span {
          color: #64748b;
          font-size: 12px;
        }

        .dashboard-page .demand-intelligence-confidence {
          color: #60a5fa !important;
          font-weight: 800;
        }

        body.light-theme .dashboard-page .demand-intelligence-panel {
          border-color: #dbe3ec;
          background: #ffffff;
        }

        body.light-theme .dashboard-page .demand-intelligence-header h2 {
          color: #0f172a;
        }

        body.light-theme .dashboard-page .demand-intelligence-header p {
          color: #64748b;
        }

        body.light-theme .dashboard-page .demand-intelligence-metric {
          border-color: #e2e8f0;
          background: #f8fafc;
        }

        body.light-theme .dashboard-page .demand-intelligence-metric span {
          color: #64748b;
        }

        body.light-theme .dashboard-page .demand-intelligence-metric strong {
          color: #0f172a;
        }

        body.light-theme .dashboard-page .demand-intelligence-footer {
          border-color: #e2e8f0;
        }

        @media (max-width: 900px) {
          .dashboard-page .demand-selected-zone-range > div:last-child {
            grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
          }

          .dashboard-page .demand-intelligence-grid,
          .dashboard-page .demand-zone-summary-grid {
            grid-template-columns: 1fr;
          }

          .dashboard-page .demand-zone-metrics {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }

        @media (max-width: 560px) {
          .dashboard-page .demand-intelligence-header,
          .dashboard-page .demand-intelligence-footer {
            flex-direction: column;
            align-items: flex-start;
          }

          .dashboard-page .demand-intelligence-grid {
            grid-template-columns: 1fr;
          }
        }


        .dashboard-page .dashboard-resource-progress-area {
          width: 100%;
          display: flex;
          align-items: center;
          gap: 10px;
          margin-top: 8px;
        }

        .dashboard-page .dashboard-resource-progress {
          flex: 1;
          width: 100%;
          height: 8px;
          min-height: 8px;
          border-radius: 999px;
          overflow: hidden;
          background: linear-gradient(
            90deg,
            #2563eb 0%,
            #2563eb var(--resource-percent),
            #e2e8f0 var(--resource-percent),
            #e2e8f0 100%
          ) !important;
        }

        .dashboard-page .dashboard-resource-percentage {
          flex: 0 0 30px;
          width: 30px;
          text-align: right;
          color: #334155 !important;
          font-size: 14px;
          font-weight: 700;
          line-height: 1;
        }

        .dashboard-page .team-deployment-modern {
          min-width: 0;
          overflow: hidden;
        }

        .dashboard-page .team-deployment-header {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 18px;
          margin-bottom: 18px;
        }

        .dashboard-page .team-deployment-header h2 {
          margin: 5px 0 0;
          color: var(--text-primary, #f8fafc);
        }

        .dashboard-page .team-deployment-header p {
          margin: 5px 0 0;
          color: var(--text-secondary, #64748b);
          font-size: 14px;
        }

        .dashboard-page .team-deployment-action {
          flex: 0 0 auto;
          padding: 8px 12px;
          border: 1px solid rgba(96, 165, 250, 0.35);
          border-radius: 8px;
          color: #60a5fa;
          font-size: 14px;
          font-weight: 700;
          text-decoration: none;
          white-space: nowrap;
        }

        .dashboard-page .team-deployment-overview {
          display: grid;
          grid-template-columns: minmax(300px, 1.05fr) minmax(0, 1.45fr);
          gap: 12px;
        }

        .dashboard-page .team-readiness-card {
          position: relative;
          overflow: hidden;
          padding: 18px;
          border: 1px solid rgba(129, 140, 248, 0.28);
          border-radius: 14px;
          background:
            radial-gradient(circle at 100% 0%, rgba(129, 140, 248, 0.2), transparent 42%),
            linear-gradient(135deg, #080f1d 0%, #111827 100%);
          color: #f8fafc;
        }

        .dashboard-page .team-readiness-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }

        .dashboard-page .team-card-label,
        .dashboard-page .team-status-heading span,
        .dashboard-page .team-summary-card span {
          display: block;
          color: #94a3b8;
          font-size: 12px;
          font-weight: 800;
          letter-spacing: 1.1px;
        }

        .dashboard-page .team-force-number {
          display: flex;
          align-items: baseline;
          gap: 7px;
          margin-top: 6px;
        }

        .dashboard-page .team-force-number strong {
          font-size: 38px;
          line-height: 1;
          color: #ffffff;
        }

        .dashboard-page .team-force-number span,
        .dashboard-page .team-readiness-top p {
          color: #cbd5e1;
          font-size: 14px;
        }

        .dashboard-page .team-readiness-top p {
          margin: 7px 0 0;
        }

        .dashboard-page .team-readiness-ring {
          --team-readiness: 0%;
          width: 108px;
          height: 108px;
          flex: 0 0 108px;
          display: grid;
          place-items: center;
          border-radius: 50%;
          background:
            conic-gradient(
              #818cf8 var(--team-readiness),
              rgba(255, 255, 255, 0.1) 0
            );
        }

        .dashboard-page .team-readiness-ring > div {
          width: 82px;
          height: 82px;
          display: grid;
          place-items: center;
          align-content: center;
          border-radius: 50%;
          background: #080f1d;
        }

        .dashboard-page .team-readiness-ring strong {
          color: #ffffff;
          font-size: 24px;
          line-height: 1;
        }

        .dashboard-page .team-readiness-ring span {
          margin-top: 3px;
          color: #94a3b8;
          font-size: 12px;
          font-weight: 800;
          letter-spacing: 0.8px;
        }

        .dashboard-page .team-readiness-status {
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          gap: 10px;
          margin-top: 18px;
        }

        .dashboard-page .team-readiness-status span:first-child {
          display: block;
          color: #64748b;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 0.9px;
        }

        .dashboard-page .team-readiness-status strong {
          display: block;
          margin-top: 4px;
          color: #f8fafc;
          font-size: 15px;
        }

        .dashboard-page .team-operational-count {
          color: #94a3b8;
          font-size: 13px;
          white-space: nowrap;
        }

        .dashboard-page .team-readiness-track {
          width: 100%;
          height: 7px;
          margin-top: 11px;
          overflow: hidden;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.1);
        }

        .dashboard-page .team-readiness-track span {
          display: block;
          height: 100%;
          border-radius: inherit;
          background: linear-gradient(90deg, #22c55e, #38bdf8, #818cf8);
          transition: width 0.45s ease;
        }

        /* Readability: keep the readiness score clearly visible on the command dashboard. */
        .dashboard-page .team-readiness-ring > div strong {
          font-size: 24px;
          font-weight: 900;
        }

        .dashboard-page .team-readiness-ring > div span {
          font-size: 10px;
          font-weight: 900;
        }

        .dashboard-page .team-status-panel {
          padding: 16px;
          border: 1px solid #1e293b;
          border-radius: 14px;
          background: #0b1220;
        }

        .dashboard-page .team-status-heading {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          margin-bottom: 13px;
        }

        .dashboard-page .team-status-heading strong {
          color: #64748b;
          font-size: 13px;
          font-weight: 700;
        }

        .dashboard-page .team-status-stack {
          display: grid;
          gap: 12px;
        }

        .dashboard-page .team-status-row {
          display: grid;
          grid-template-columns: 92px minmax(90px, 1fr) 40px 44px;
          align-items: center;
          gap: 9px;
        }

        .dashboard-page .team-status-name {
          display: flex;
          align-items: center;
          gap: 7px;
          min-width: 0;
        }

        .dashboard-page .team-status-name strong {
          color: #cbd5e1;
          font-size: 13px;
        }

        .dashboard-page .team-status-dot {
          width: 7px;
          height: 7px;
          flex: 0 0 7px;
          border-radius: 50%;
        }

        .dashboard-page .team-status-bar {
          height: 7px;
          overflow: hidden;
          border-radius: 999px;
          background: #172236;
        }

        .dashboard-page .team-status-bar span {
          display: block;
          height: 100%;
          border-radius: inherit;
          transition: width 0.45s ease;
        }

        .dashboard-page .team-status-value {
          color: #f8fafc;
          font-size: 15px;
          text-align: right;
        }

        .dashboard-page .team-status-percent {
          color: #64748b;
          font-size: 12px;
          text-align: right;
        }

        .dashboard-page .team-deployment-summary {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 10px;
          margin-top: 12px;
        }

        .dashboard-page .team-summary-card {
          min-width: 0;
          padding: 12px 14px;
          border: 1px solid #1e293b;
          border-radius: 11px;
          background: #0b1220;
        }

        .dashboard-page .team-summary-card strong {
          display: block;
          margin-top: 5px;
          color: #f8fafc;
          font-size: 20px;
          line-height: 1.1;
        }

        .dashboard-page .team-summary-card small {
          display: block;
          margin-top: 4px;
          color: #64748b;
          font-size: 12px;
          line-height: 1.3;
        }

        .dashboard-page .team-summary-card.attention {
          border-color: rgba(249, 115, 22, 0.45);
          background: rgba(249, 115, 22, 0.07);
        }

        .dashboard-page .team-summary-card.attention span {
          color: #fb923c;
        }

        .dashboard-page .team-summary-card.ready {
          border-color: rgba(34, 197, 94, 0.35);
          background: rgba(34, 197, 94, 0.06);
        }

        .dashboard-page .team-summary-card.ready span {
          color: #4ade80;
        }

        @media (max-width: 900px) {
          .dashboard-page .map-coverage-detail-header strong {
            font-size: 15px;
          }

          .dashboard-page .map-live-zone-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }

          .dashboard-page .map-coverage-body {
            grid-template-columns: 1fr;
          }

          .dashboard-page .team-deployment-overview {
            grid-template-columns: 1fr;
          }

          .dashboard-page .team-deployment-summary {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }

        @media (max-width: 560px) {
          .dashboard-page .team-deployment-header {
            flex-direction: column;
          }

          .dashboard-page .team-status-row {
            grid-template-columns: 75px minmax(60px, 1fr) 30px 34px;
            gap: 6px;
          }

          .dashboard-page .team-deployment-summary {
            grid-template-columns: 1fr;
          }
        }


        /* =========================================================
           STEP 9 — PREMIUM DISASTER DISTRIBUTION
           ========================================================= */

        .dashboard-page .disaster-distribution-panel {
          position: relative;
          overflow: hidden;
          min-width: 0;
          padding: 22px !important;
        }

        .dashboard-page .disaster-distribution-panel::before {
          content: "";
          position: absolute;
          top: -90px;
          right: -70px;
          width: 240px;
          height: 240px;
          border-radius: 50%;
          background: rgba(59, 130, 246, 0.08);
          filter: blur(8px);
          pointer-events: none;
        }

        .dashboard-page .disaster-distribution-panel::after {
          content: "";
          position: absolute;
          left: 0;
          top: 0;
          width: 3px;
          height: 100%;
          background: linear-gradient(
            180deg,
            #38bdf8,
            #6366f1,
            #8b5cf6
          );
        }

        .dashboard-page .disaster-distribution-header {
          position: relative;
          z-index: 1;
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 20px;
          margin-bottom: 22px;
        }

        .dashboard-page .disaster-distribution-header h2 {
          margin: 5px 0 0;
          color: #f8fafc;
          font-size: 19px;
          font-weight: 750;
          letter-spacing: -0.2px;
        }

        .dashboard-page .disaster-distribution-subtitle {
          margin: 5px 0 0;
          color: #64748b;
          font-size: 14px;
        }

        .dashboard-page .disaster-total {
          min-width: 105px;
          padding: 9px 13px;
          border: 1px solid rgba(96, 165, 250, 0.2);
          border-radius: 10px;
          background: rgba(30, 64, 175, 0.08);
          text-align: right;
        }

        .dashboard-page .disaster-total span {
          display: block;
          color: #64748b;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 1px;
        }

        .dashboard-page .disaster-total strong {
          display: block;
          margin-top: 4px;
          color: #60a5fa;
          font-size: 21px;
          line-height: 1;
          font-weight: 800;
          animation: disasterTotalPulse 2.5s ease-in-out infinite;
        }

        @keyframes disasterTotalPulse {
          0%, 100% {
            text-shadow: 0 0 0 rgba(96, 165, 250, 0);
          }
          50% {
            text-shadow: 0 0 14px rgba(96, 165, 250, 0.45);
          }
        }

        .dashboard-page .disaster-distribution-list {
          position: relative;
          z-index: 1;
          display: grid;
          gap: 10px;
        }

        .dashboard-page .disaster-distribution-row {
          position: relative;
          padding: 10px 11px 12px;
          border: 1px solid transparent;
          border-radius: 10px;
          transition:
            background 0.25s ease,
            border-color 0.25s ease,
            transform 0.25s ease;
        }

        .dashboard-page .disaster-distribution-row:hover {
          background: rgba(30, 41, 59, 0.38);
          border-color: rgba(96, 165, 250, 0.14);
          transform: translateX(3px);
        }

        .dashboard-page .disaster-distribution-row.highest {
          background: rgba(99, 102, 241, 0.045);
          border-color: rgba(99, 102, 241, 0.13);
        }

        .dashboard-page .disaster-distribution-label {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          margin-bottom: 8px;
        }

        .dashboard-page .disaster-type-info {
          display: flex;
          align-items: center;
          min-width: 0;
          gap: 8px;
        }

        .dashboard-page .disaster-type-info strong {
          color: #e2e8f0;
          font-size: 14px;
          font-weight: 750;
        }

        .dashboard-page .disaster-type-dot {
          width: 7px;
          height: 7px;
          flex: 0 0 7px;
          border-radius: 50%;
          background: #38bdf8;
          box-shadow:
            0 0 0 3px rgba(56, 189, 248, 0.10),
            0 0 10px rgba(56, 189, 248, 0.45);
          animation: disasterDotPulse 2s ease-in-out infinite;
        }

        @keyframes disasterDotPulse {
          0%, 100% {
            transform: scale(1);
            opacity: 0.8;
          }
          50% {
            transform: scale(1.25);
            opacity: 1;
          }
        }

        .dashboard-page .disaster-highest-badge {
          padding: 3px 6px;
          border: 1px solid rgba(139, 92, 246, 0.28);
          border-radius: 5px;
          color: #a78bfa;
          background: rgba(139, 92, 246, 0.08);
          font-size: 10px !important;
          font-weight: 800 !important;
          letter-spacing: 0.7px;
        }

        .dashboard-page .disaster-count {
          min-width: 25px;
          color: #cbd5e1;
          font-size: 14px;
          font-weight: 800;
          text-align: right;
          animation: disasterCountAppear 0.5s ease both;
          animation-delay: var(--animation-delay);
        }

        @keyframes disasterCountAppear {
          from {
            opacity: 0;
            transform: translateY(5px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        .dashboard-page .disaster-distribution-track {
          position: relative;
          width: 100%;
          height: 9px;
          overflow: hidden;
          border-radius: 999px;
          background: #172236;
          box-shadow:
            inset 0 1px 2px rgba(0, 0, 0, 0.35);
        }

        .dashboard-page .disaster-distribution-fill {
          position: relative;
          display: block;
          width: var(--bar-width);
          height: 100%;
          border-radius: inherit;
          background: linear-gradient(
            90deg,
            #38bdf8 0%,
            #6366f1 55%,
            #8b5cf6 100%
          );
          box-shadow:
            0 0 12px rgba(99, 102, 241, 0.35);
          transform-origin: left center;
          animation:
            disasterBarGrow
            0.9s cubic-bezier(0.22, 1, 0.36, 1)
            both;
          animation-delay: var(--animation-delay);
        }

        .dashboard-page .disaster-distribution-fill::after {
          content: "";
          position: absolute;
          top: 0;
          left: -40%;
          width: 40%;
          height: 100%;
          background: linear-gradient(
            90deg,
            transparent,
            rgba(255, 255, 255, 0.25),
            transparent
          );
          animation: disasterBarShine 2.8s ease-in-out infinite;
        }

        @keyframes disasterBarGrow {
          from {
            width: 0;
            opacity: 0;
            transform: scaleX(0.8);
          }
          to {
            width: var(--bar-width);
            opacity: 1;
            transform: scaleX(1);
          }
        }

        @keyframes disasterBarShine {
          0% {
            left: -40%;
          }
          55%, 100% {
            left: 110%;
          }
        }

        .dashboard-page .disaster-distribution-footer {
          position: relative;
          z-index: 1;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          margin-top: 18px;
          padding-top: 13px;
          border-top: 1px solid #1e293b;
          color: #475569;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 0.9px;
        }

        .dashboard-page .disaster-live-indicator {
          display: flex;
          align-items: center;
          gap: 6px;
          color: #64748b;
          font-size: 11px;
          font-weight: 600;
          letter-spacing: 0;
        }

        .dashboard-page .disaster-live-indicator i {
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: #22c55e;
          box-shadow:
            0 0 0 3px rgba(34, 197, 94, 0.1),
            0 0 9px rgba(34, 197, 94, 0.55);
          animation: disasterLivePulse 1.8s ease-in-out infinite;
        }

        @keyframes disasterLivePulse {
          0%, 100% {
            opacity: 0.65;
            transform: scale(1);
          }
          50% {
            opacity: 1;
            transform: scale(1.2);
          }
        }

        body.light-theme .dashboard-page .disaster-distribution-panel {
          background: #ffffff !important;
          border-color: #dbe3ec !important;
        }

        body.light-theme .dashboard-page .disaster-distribution-panel::before {
          background: rgba(59, 130, 246, 0.045);
        }

        body.light-theme .dashboard-page .disaster-distribution-header h2 {
          color: #0f172a !important;
        }

        body.light-theme .dashboard-page .disaster-distribution-subtitle {
          color: #64748b !important;
        }

        body.light-theme .dashboard-page .disaster-total {
          border-color: rgba(37, 99, 235, 0.16);
          background: rgba(37, 99, 235, 0.05);
        }

        body.light-theme .dashboard-page .disaster-total strong {
          color: #2563eb !important;
        }

        body.light-theme .dashboard-page .disaster-distribution-row:hover {
          background: rgba(241, 245, 249, 0.8);
          border-color: #dbe5f2;
        }

        body.light-theme .dashboard-page .disaster-distribution-row.highest {
          background: rgba(99, 102, 241, 0.035);
        }

        body.light-theme .dashboard-page .disaster-type-info strong {
          color: #1e293b !important;
        }

        body.light-theme .dashboard-page .disaster-count {
          color: #334155 !important;
        }

        body.light-theme .dashboard-page .disaster-distribution-track {
          background: #e2e8f0;
        }

        body.light-theme .dashboard-page .disaster-distribution-fill {
          background: linear-gradient(
            90deg,
            #2563eb,
            #4f46e5,
            #7c3aed
          );
        }

        body.light-theme .dashboard-page .disaster-distribution-footer {
          border-color: #e2e8f0;
          color: #64748b;
        }

        @media (max-width: 900px) {
          .dashboard-page .zone-resource-forecast-panel {
            padding: 18px;
          }

          .dashboard-page .zone-resource-forecast-header {
            align-items: flex-start;
            gap: 12px;
          }

          .dashboard-page .zone-resource-forecast-table-wrap {
            overflow-x: auto;
            -webkit-overflow-scrolling: touch;
          }

          .dashboard-page .zone-resource-forecast-table {
            min-width: 980px;
          }
        }

        @media (max-width: 560px) {
          .dashboard-page .zone-resource-forecast-panel {
            padding: 14px;
          }

          .dashboard-page .zone-resource-forecast-header {
            flex-direction: column;
          }

          .dashboard-page .zone-resource-forecast-status {
            align-self: flex-start;
          }

          .dashboard-page .zone-resource-forecast-table th,
          .dashboard-page .zone-resource-forecast-table td {
            padding: 11px 12px;
          }
        }

          .dashboard-page .disaster-total {
            width: fit-content;
            min-width: 90px;
            text-align: left;
          }

          .dashboard-page .disaster-distribution-footer {
            align-items: flex-start;
            flex-direction: column;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .dashboard-page .disaster-total strong,
          .dashboard-page .disaster-type-dot,
          .dashboard-page .disaster-count,
          .dashboard-page .disaster-distribution-fill,
          .dashboard-page .disaster-distribution-fill::after,
          .dashboard-page .disaster-live-indicator i {
            animation: none !important;
          }

          .dashboard-page .disaster-distribution-fill {
            transition: none !important;
          }
        }

        /* =========================================================
           MAP OPERATIONS INTELLIGENCE
           Keeps the map panel compact and uses the space below
           the satellite map for operationally relevant information.
           ========================================================= */

        .dashboard-page .dashboard-map-grid {
          align-items: start;
        }

        .dashboard-page .map-preview {
          align-self: start;
        }

        .dashboard-page .map-operations-strip {
          position: relative;
          margin-top: 12px;
          padding: 14px 15px 12px;
          overflow: hidden;
          border: 1px solid rgba(56, 189, 248, 0.18);
          border-radius: 12px;
          background:
            linear-gradient(
              145deg,
              rgba(13, 30, 50, 0.84),
              rgba(8, 18, 32, 0.92)
            );
          box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.025),
            0 8px 22px rgba(0, 0, 0, 0.12);
        }

        /* =====================================================
           MAP COVERAGE DETAIL
           Fills the left-column space beside AI intelligence.
           ===================================================== */

        .dashboard-page .map-coverage-detail {
          position: relative;
          margin-top: 12px;
          padding: 13px 15px 12px;
          border: 1px solid rgba(71, 105, 155, 0.20);
          border-radius: 12px;
          background:
            linear-gradient(
              145deg,
              rgba(10, 22, 39, 0.78),
              rgba(7, 16, 30, 0.88)
            );
          overflow: hidden;
        }

        .dashboard-page .map-coverage-detail::after {
          content: "";
          position: absolute;
          left: 0;
          bottom: 0;
          width: 38%;
          height: 1px;
          background: linear-gradient(90deg, #38bdf8, transparent);
          opacity: 0.65;
        }

        .dashboard-page .map-coverage-detail-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }

        .dashboard-page .map-coverage-detail-header span:first-child {
          display: block;
          color: #38bdf8;
          font-size: 15px;
          font-weight: 850;
          letter-spacing: 1px;
        }

        .dashboard-page .map-coverage-detail-header strong {
          display: block;
          margin-top: 4px;
          color: #e2e8f0;
          font-size: 14px;
          font-weight: 750;
        }

        .dashboard-page .map-coverage-count {
          padding: 6px 9px;
          border: 1px solid rgba(56, 189, 248, 0.16);
          border-radius: 999px;
          color: #64748b;
          background: rgba(56, 189, 248, 0.04);
          font-size: 12px;
          font-weight: 750;
        }

        .dashboard-page .map-coverage-body {
          display: grid;
          grid-template-columns: minmax(0, 1.55fr) minmax(180px, 0.85fr);
          gap: 12px;
          margin-top: 12px;
        }

        .dashboard-page .map-coverage-bars {
          display: grid;
          gap: 9px;
          min-width: 0;
        }

        .dashboard-page .map-coverage-bar-row > div:first-child {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          margin-bottom: 5px;
        }

        .dashboard-page .map-coverage-bar-row > div:first-child span {
          display: flex;
          align-items: center;
          gap: 6px;
          color: #94a3b8;
          font-size: 12px;
          font-weight: 800;
        }

        .dashboard-page .map-coverage-bar-row > div:first-child strong {
          color: #cbd5e1;
          font-size: 13px;
        }

        .dashboard-page .map-coverage-dot {
          width: 6px;
          height: 6px;
          flex: 0 0 6px;
          border-radius: 50%;
        }

        .dashboard-page .map-coverage-dot.high {
          background: #ef4444;
          box-shadow: 0 0 7px rgba(239, 68, 68, 0.48);
        }

        .dashboard-page .map-coverage-dot.medium {
          background: #f97316;
          box-shadow: 0 0 7px rgba(249, 115, 22, 0.48);
        }

        .dashboard-page .map-coverage-dot.low {
          background: #22c55e;
          box-shadow: 0 0 7px rgba(34, 197, 94, 0.48);
        }

        .dashboard-page .map-coverage-track {
          height: 5px;
          overflow: hidden;
          border-radius: 999px;
          background: #162338;
        }

        .dashboard-page .map-coverage-track span {
          display: block;
          height: 100%;
          min-width: 2px;
          border-radius: inherit;
          animation: mapCoverageGrow 0.9s ease-out both;
        }

        .dashboard-page .map-coverage-track span.high {
          background: linear-gradient(90deg, #ef4444, #f87171);
        }

        .dashboard-page .map-coverage-track span.medium {
          background: linear-gradient(90deg, #f97316, #fb923c);
        }

        .dashboard-page .map-coverage-track span.low {
          background: linear-gradient(90deg, #22c55e, #4ade80);
        }

        @keyframes mapCoverageGrow {
          from {
            opacity: 0;
            transform: scaleX(0);
            transform-origin: left;
          }
          to {
            opacity: 1;
            transform: scaleX(1);
            transform-origin: left;
          }
        }

        .dashboard-page .map-selected-zone-card {
          padding: 11px;
          border: 1px solid rgba(168, 85, 247, 0.18);
          border-radius: 10px;
          background:
            linear-gradient(
              135deg,
              rgba(91, 33, 182, 0.10),
              rgba(8, 18, 32, 0.72)
            );
        }

        .dashboard-page .map-selected-zone-card > span {
          display: block;
          color: #a78bfa;
          font-size: 15px;
          font-weight: 850;
          letter-spacing: 0.9px;
        }

        .dashboard-page .map-selected-zone-card > strong {
          display: block;
          margin-top: 6px;
          color: #e2e8f0;
          font-size: 15px;
          font-weight: 800;
        }

        .dashboard-page .map-selected-zone-meta {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          margin-top: 9px;
        }

        .dashboard-page .map-selected-zone-meta em {
          padding: 4px 6px;
          border-radius: 5px;
          font-size: 12px;
          font-style: normal;
          font-weight: 850;
        }

        .dashboard-page .map-selected-zone-meta em.high {
          color: #fca5a5;
          border: 1px solid rgba(239, 68, 68, 0.25);
          background: rgba(239, 68, 68, 0.08);
        }

        .dashboard-page .map-selected-zone-meta em.medium {
          color: #fdba74;
          border: 1px solid rgba(249, 115, 22, 0.25);
          background: rgba(249, 115, 22, 0.08);
        }

        .dashboard-page .map-selected-zone-meta em.low {
          color: #86efac;
          border: 1px solid rgba(34, 197, 94, 0.25);
          background: rgba(34, 197, 94, 0.08);
        }

        .dashboard-page .map-selected-zone-meta b {
          color: #c4b5fd;
          font-size: 13px;
          font-weight: 850;
        }

        .dashboard-page .map-coverage-footer {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          margin-top: 11px;
          padding-top: 9px;
          border-top: 1px solid rgba(71, 105, 155, 0.14);
          color: #475569;
          font-size: 12px;
        }

        .dashboard-page .map-coverage-live {
          display: flex;
          align-items: center;
          gap: 5px;
          color: #64748b;
          font-weight: 800;
          white-space: nowrap;
        }

        .dashboard-page .map-coverage-live i {
          width: 5px;
          height: 5px;
          border-radius: 50%;
          background: #22c55e;
          box-shadow: 0 0 7px rgba(34, 197, 94, 0.55);
          animation: mapLivePulse 1.8s ease-in-out infinite;
        }

        .dashboard-page .map-live-zone-status {
          margin-top: 11px;
          padding-top: 10px;
          border-top: 1px solid rgba(71, 105, 155, 0.14);
        }

        .dashboard-page .map-live-zone-status-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          margin-bottom: 8px;
        }

        .dashboard-page .map-live-zone-status-header span:first-child {
          display: block;
          color: #38bdf8;
          font-size: 15px;
          font-weight: 850;
          letter-spacing: 0.9px;
        }

        .dashboard-page .map-live-zone-status-header strong {
          display: block;
          margin-top: 3px;
          color: #cbd5e1;
          font-size: 14px;
          font-weight: 700;
        }

        .dashboard-page .map-live-zone-status-header > span:last-child {
          color: #475569;
          font-size: 12px;
          font-weight: 750;
        }

        .dashboard-page .map-live-zone-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 7px;
        }

        .dashboard-page .map-live-zone-chip {
          min-width: 0;
          padding: 10px 11px;
          border: 1px solid rgba(71, 105, 155, 0.18);
          border-radius: 8px;
          outline: none;
          text-align: left;
          appearance: none;
          -webkit-appearance: none;
          background: rgba(7, 16, 30, 0.48) !important;
          color: inherit;
          cursor: pointer;
          transition: transform 0.2s ease, border-color 0.2s ease,
            background 0.2s ease, box-shadow 0.2s ease;
        }

        .dashboard-page .map-live-zone-chip:hover {
          transform: translateY(-2px);
          background: rgba(14, 30, 50, 0.72) !important;
          border-color: rgba(56, 189, 248, 0.30);
          box-shadow: 0 6px 16px rgba(0, 0, 0, 0.12);
        }

        /* Light theme: keep live zone cards clean and readable.
           Explicit button reset prevents browser/native grey button styling. */
        html.light-theme .dashboard-page .map-live-zone-chip,
        body.light-theme .dashboard-page .map-live-zone-chip {
          background: #ffffff !important;
          border-color: #dbe3ec;
          color: #0f172a;
          -webkit-appearance: none;
          appearance: none;
        }

        html.light-theme .dashboard-page .map-live-zone-chip:hover,
        body.light-theme .dashboard-page .map-live-zone-chip:hover {
          background: #f8fafc !important;
          border-color: #93c5fd;
          box-shadow: 0 6px 16px rgba(15, 23, 42, 0.08);
        }

        html.light-theme .dashboard-page .map-live-zone-chip-top > span,
        body.light-theme .dashboard-page .map-live-zone-chip-top > span {
          color: #334155;
        }

        html.light-theme .dashboard-page .map-live-zone-chip-bottom,
        body.light-theme .dashboard-page .map-live-zone-chip-bottom {
          color: #64748b;
        }

        html.light-theme .dashboard-page .map-live-zone-chip-top > strong,
        body.light-theme .dashboard-page .map-live-zone-chip-top > strong {
          color: #7c3aed;
        }

        html.dark-theme .dashboard-page .map-live-zone-chip,
        body.dark-theme .dashboard-page .map-live-zone-chip {
          background: rgba(7, 16, 30, 0.48) !important;
          border-color: rgba(71, 105, 155, 0.18);
          color: #f8fafc;
        }

        html.dark-theme .dashboard-page .map-live-zone-chip:hover,
        body.dark-theme .dashboard-page .map-live-zone-chip:hover {
          background: rgba(14, 30, 50, 0.72) !important;
        }

        .dashboard-page .map-live-zone-chip:focus-visible {
          border-color: rgba(168, 85, 247, 0.60);
          box-shadow: 0 0 0 2px rgba(168, 85, 247, 0.12);
        }

        .dashboard-page .map-live-zone-chip-top,
        .dashboard-page .map-live-zone-chip-bottom {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
        }

        .dashboard-page .map-live-zone-chip-top > span {
          min-width: 0;
          display: flex;
          align-items: center;
          gap: 5px;
          overflow: hidden;
          color: #cbd5e1;
          font-size: 10px;
          font-weight: 800;
          white-space: nowrap;
          text-overflow: ellipsis;
        }

        .dashboard-page .map-live-zone-chip-top > span i {
          width: 5px;
          height: 5px;
          flex: 0 0 5px;
          border-radius: 50%;
        }

        .dashboard-page .map-live-zone-chip.high .map-live-zone-chip-top > span i {
          background: #ef4444;
          box-shadow: 0 0 6px rgba(239, 68, 68, 0.45);
        }

        .dashboard-page .map-live-zone-chip.medium .map-live-zone-chip-top > span i {
          background: #f97316;
          box-shadow: 0 0 6px rgba(249, 115, 22, 0.45);
        }

        .dashboard-page .map-live-zone-chip.low .map-live-zone-chip-top > span i {
          background: #22c55e;
          box-shadow: 0 0 6px rgba(34, 197, 94, 0.45);
        }

        .dashboard-page .map-live-zone-chip-top > strong {
          color: #c4b5fd;
          font-size: 15px;
          font-weight: 850;
        }

        .dashboard-page .map-live-zone-chip-bottom {
          margin-top: 5px;
          color: #475569;
          font-size: 9px;
          font-weight: 650;
        }

        .dashboard-page .map-live-zone-chip-bottom em {
          font-style: normal;
          font-size: 9px;
          font-weight: 850;
        }

        .dashboard-page .map-live-zone-chip.high .map-live-zone-chip-bottom em {
          color: #f87171;
        }

        .dashboard-page .map-live-zone-chip.medium .map-live-zone-chip-bottom em {
          color: #fb923c;
        }

        .dashboard-page .map-live-zone-chip.low .map-live-zone-chip-bottom em {
          color: #4ade80;
        }

        body.light-theme .dashboard-page .map-coverage-detail {
          border-color: #dbeafe;
          background: #f8fafc;
        }

        body.light-theme .dashboard-page .map-coverage-detail-header strong,
        body.light-theme .dashboard-page .map-selected-zone-card > strong {
          color: #1e293b;
        }

        body.light-theme .dashboard-page .map-coverage-bar-row > div:first-child span {
          color: #475569;
        }

        body.light-theme .dashboard-page .map-coverage-bar-row > div:first-child strong {
          color: #334155;
        }

        body.light-theme .dashboard-page .map-coverage-track {
          background: #e2e8f0;
        }

        body.light-theme .dashboard-page .map-selected-zone-card {
          border-color: #e9d5ff;
          background: #faf7ff;
        }

        body.light-theme .dashboard-page .map-selected-zone-card > span {
          color: #7c3aed;
        }

        body.light-theme .dashboard-page .map-selected-zone-meta b {
          color: #7c3aed;
        }

        .dashboard-page .map-operations-strip::before {
          content: "";
          position: absolute;
          top: 0;
          left: 0;
          width: 100%;
          height: 2px;
          background:
            linear-gradient(
              90deg,
              #38bdf8,
              #6366f1,
              transparent
            );
          opacity: 0.8;
        }

        .dashboard-page .map-operations-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }

        .dashboard-page .map-operations-label {
          display: block;
          color: #38bdf8;
          font-size: 11px;
          font-weight: 850;
          letter-spacing: 1.05px;
        }

        .dashboard-page .map-operations-header strong {
          display: block;
          margin-top: 4px;
          color: #e2e8f0;
          font-size: 14px;
          font-weight: 750;
          letter-spacing: -0.1px;
        }

        .dashboard-page .map-operations-status {
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 5px 8px;
          border: 1px solid rgba(34, 197, 94, 0.22);
          border-radius: 999px;
          color: #86efac;
          background: rgba(34, 197, 94, 0.06);
          font-size: 11px;
          font-weight: 850;
          letter-spacing: 0.6px;
        }

        /* =====================================================
           ALL ZONE AI RISK SCORES
           ===================================================== */

        .dashboard-page .ai-zone-score-list {
          margin-top: 14px;
          padding: 11px;
          border: 1px solid rgba(168, 85, 247, 0.16);
          border-radius: 10px;
          background: rgba(8, 17, 31, 0.42);
        }

        .dashboard-page .ai-zone-score-list-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          margin-bottom: 9px;
        }

        .dashboard-page .ai-zone-score-list-header > span {
          color: #a78bfa;
          font-size: 11px;
          font-weight: 850;
          letter-spacing: 1px;
        }

        .dashboard-page .ai-zone-score-list-header small {
          color: #64748b;
          font-size: 13px;
        }

        .dashboard-page .ai-zone-score-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 7px;
          max-height: 178px;
          overflow-y: auto;
          padding-right: 3px;
        }

        .dashboard-page .ai-zone-score-card {
          appearance: none;
          width: 100%;
          min-width: 0;
          padding: 9px;
          border: 1px solid rgba(71, 105, 155, 0.18);
          border-radius: 8px;
          background: rgba(9, 20, 36, 0.70);
          color: inherit;
          text-align: left;
          cursor: pointer;
          transition:
            transform 0.18s ease,
            border-color 0.18s ease,
            background 0.18s ease,
            box-shadow 0.18s ease;
        }

        .dashboard-page .ai-zone-score-card:hover {
          transform: translateY(-1px);
          border-color: rgba(56, 189, 248, 0.38);
          background: rgba(14, 29, 49, 0.90);
        }

        .dashboard-page .ai-zone-score-card.selected {
          border-color: rgba(168, 85, 247, 0.65);
          background:
            linear-gradient(
              135deg,
              rgba(91, 33, 182, 0.18),
              rgba(14, 29, 49, 0.88)
            );
          box-shadow:
            inset 0 0 0 1px rgba(168, 85, 247, 0.10),
            0 0 16px rgba(168, 85, 247, 0.08);
        }

        .dashboard-page .ai-zone-score-card-top,
        .dashboard-page .ai-zone-score-card-bottom {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 7px;
        }

        .dashboard-page .ai-zone-score-card-top > span {
          min-width: 0;
          overflow: hidden;
          color: #cbd5e1;
          font-size: 11px;
          font-weight: 750;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .dashboard-page .ai-zone-score-value {
          flex: 0 0 auto;
          font-size: 13px;
          font-weight: 850;
        }

        .dashboard-page .ai-zone-score-value.high {
          color: #f87171;
        }

        .dashboard-page .ai-zone-score-value.medium {
          color: #fb923c;
        }

        .dashboard-page .ai-zone-score-value.low {
          color: #4ade80;
        }

        .dashboard-page .ai-zone-score-value.critical {
          color: #fb7185;
        }

        .dashboard-page .ai-zone-score-bar {
          width: 100%;
          height: 4px;
          margin: 7px 0;
          overflow: hidden;
          border-radius: 999px;
          background: rgba(30, 41, 59, 0.90);
        }

        .dashboard-page .ai-zone-score-bar span {
          display: block;
          height: 100%;
          border-radius: inherit;
          transition: width 0.45s ease;
        }

        .dashboard-page .ai-zone-score-bar span.high {
          background: linear-gradient(90deg, #ef4444, #f97316);
        }

        .dashboard-page .ai-zone-score-bar span.medium {
          background: linear-gradient(90deg, #f97316, #facc15);
        }

        .dashboard-page .ai-zone-score-bar span.low {
          background: linear-gradient(90deg, #22c55e, #34d399);
        }

        .dashboard-page .ai-zone-score-bar span.critical {
          background: linear-gradient(90deg, #e11d48, #ef4444);
        }

        .dashboard-page .ai-zone-score-card-bottom small {
          color: #64748b;
          font-size: 13px;
        }

        .dashboard-page .ai-zone-score-card-bottom em {
          font-style: normal;
          font-size: 9px;
          font-weight: 850;
          letter-spacing: 0.6px;
        }

        .dashboard-page .ai-zone-score-card-bottom em.high {
          color: #f87171;
        }

        .dashboard-page .ai-zone-score-card-bottom em.medium {
          color: #fb923c;
        }

        .dashboard-page .ai-zone-score-card-bottom em.low {
          color: #4ade80;
        }

        .dashboard-page .ai-zone-score-card-bottom em.critical {
          color: #fb7185;
        }

        body.light-theme .dashboard-page .ai-zone-score-list {
          border-color: #e9d5ff;
          background: #faf7ff;
        }

        body.light-theme .dashboard-page .ai-zone-score-list-header > span {
          color: #7c3aed;
        }

        body.light-theme .dashboard-page .ai-zone-score-card {
          border-color: #e2e8f0;
          background: #ffffff;
        }

        body.light-theme .dashboard-page .ai-zone-score-card:hover {
          border-color: #93c5fd;
          background: #f8fafc;
        }

        body.light-theme .dashboard-page .ai-zone-score-card.selected {
          border-color: #a78bfa;
          background: #faf5ff;
        }

        body.light-theme .dashboard-page .ai-zone-score-card-top > span {
          color: #334155;
        }

        .dashboard-page .ai-recommendations-zone-selector {
          position: relative;
          z-index: 3;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          margin-top: 16px;
          padding: 12px;
          border: 1px solid rgba(56, 189, 248, 0.16);
          border-radius: 10px;
          background: rgba(8, 17, 31, 0.48);
        }

        .dashboard-page .ai-zone-selector-copy {
          min-width: 0;
        }

        .dashboard-page .ai-zone-selector-copy span {
          display: block;
          color: #38bdf8;
          font-size: 11px;
          font-weight: 850;
          letter-spacing: 1px;
        }

        .dashboard-page .ai-zone-selector-copy strong {
          display: block;
          margin-top: 4px;
          color: #94a3b8;
          font-size: 12px;
          font-weight: 600;
        }

        .dashboard-page .ai-zone-selector {
          width: min(360px, 48%);
          min-height: 38px;
          padding: 8px 11px;
          border: 1px solid rgba(56, 189, 248, 0.28);
          border-radius: 9px;
          outline: none;
          background: #0b1729;
          color: #e2e8f0;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
          transition:
            border-color 0.22s ease,
            box-shadow 0.22s ease,
            background-color 0.22s ease;
        }

        .dashboard-page .ai-zone-selector:hover {
          border-color: rgba(56, 189, 248, 0.50);
          background: #0e1d31;
        }

        .dashboard-page .ai-zone-selector:focus {
          border-color: rgba(168, 85, 247, 0.60);
          box-shadow:
            0 0 0 3px rgba(168, 85, 247, 0.10),
            0 0 18px rgba(56, 189, 248, 0.08);
        }

        .dashboard-page .ai-zone-selector option {
          background: #0b1729;
          color: #e2e8f0;
        }

        body.light-theme .dashboard-page .ai-recommendations-zone-selector {
          border-color: #dbeafe;
          background: #f8fafc;
        }

        body.light-theme .dashboard-page .ai-zone-selector-copy span {
          color: #0284c7;
        }

        body.light-theme .dashboard-page .ai-zone-selector-copy strong {
          color: #64748b;
        }

        body.light-theme .dashboard-page .ai-zone-selector {
          border-color: #cbd5e1;
          background: #ffffff;
          color: #1e293b;
        }

        body.light-theme .dashboard-page .ai-zone-selector option {
          background: #ffffff;
          color: #1e293b;
        }

        .dashboard-page .ai-recommendations-actions {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          margin-top: 14px;
          margin-bottom: 10px;
          color: #60a5fa;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 0.8px;
        }

        .dashboard-page .ai-recommendations-hint {
          color: #64748b;
          font-size: 11px;
          font-weight: 600;
          letter-spacing: 0;
        }

        .dashboard-page .ai-recommendations-list {
          display: grid;
          gap: 9px;
        }

        .dashboard-page .ai-recommendation-item {
          width: 100%;
          display: grid;
          grid-template-columns: 28px minmax(0, 1fr) auto 20px;
          align-items: center;
          gap: 10px;
          padding: 12px 13px;
          border: 1px solid rgba(96, 165, 250, 0.18);
          border-radius: 10px;
          background: rgba(15, 23, 42, 0.72);
          color: #e2e8f0;
          text-align: left;
          font: inherit;
          cursor: pointer;
          transition:
            transform 0.2s ease,
            border-color 0.2s ease,
            background 0.2s ease,
            opacity 0.2s ease;
          animation: aiRecommendationAppear 0.45s ease both;
          animation-delay: var(--recommendation-delay);
        }

        .dashboard-page .ai-recommendation-item:hover {
          transform: translateX(3px);
          border-color: rgba(96, 165, 250, 0.42);
          background: rgba(30, 41, 59, 0.9);
        }

        .dashboard-page .ai-recommendation-item.enabled {
          border-color: rgba(34, 197, 94, 0.28);
          background: rgba(22, 101, 52, 0.12);
        }

        .dashboard-page .ai-recommendation-item.disabled {
          opacity: 0.58;
          border-color: rgba(100, 116, 139, 0.22);
          background: rgba(15, 23, 42, 0.42);
        }

        .dashboard-page .ai-recommendation-check {
          width: 26px;
          height: 26px;
          display: grid;
          place-items: center;
          border-radius: 8px;
          color: #86efac;
          background: rgba(34, 197, 94, 0.10);
          font-size: 15px;
          font-weight: 900;
        }

        .dashboard-page .ai-recommendation-item.disabled .ai-recommendation-check {
          color: #94a3b8;
          background: rgba(100, 116, 139, 0.10);
        }

        .dashboard-page .ai-recommendation-text {
          min-width: 0;
          color: #e2e8f0;
          font-size: 14px;
          font-weight: 700;
        }

        .dashboard-page .ai-recommendation-state {
          color: #4ade80;
          font-size: 10px;
          font-weight: 850;
          letter-spacing: 0.7px;
          white-space: nowrap;
        }

        .dashboard-page .ai-recommendation-item.disabled .ai-recommendation-state {
          color: #94a3b8;
        }

        .dashboard-page .ai-recommendation-arrow {
          color: #60a5fa;
          font-size: 14px;
          font-weight: 800;
        }

        @keyframes aiRecommendationAppear {
          from {
            opacity: 0;
            transform: translateY(5px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        body.light-theme .dashboard-page .ai-recommendations-actions {
          color: #2563eb;
        }

        body.light-theme .dashboard-page .ai-recommendations-hint {
          color: #64748b;
        }

        body.light-theme .dashboard-page .ai-recommendation-item {
          border-color: #dbe5f2;
          background: #f8fafc;
          color: #1e293b;
        }

        body.light-theme .dashboard-page .ai-recommendation-item:hover {
          border-color: #93c5fd;
          background: #f1f5f9;
        }

        body.light-theme .dashboard-page .ai-recommendation-item.enabled {
          border-color: rgba(22, 163, 74, 0.28);
          background: rgba(22, 163, 74, 0.06);
        }

        body.light-theme .dashboard-page .ai-recommendation-item.disabled {
          border-color: #e2e8f0;
          background: #f8fafc;
        }

        body.light-theme .dashboard-page .ai-recommendation-text {
          color: #1e293b;
        }

        body.light-theme .dashboard-page .ai-recommendation-state {
          color: #15803d;
        }

        body.light-theme .dashboard-page .ai-recommendation-item.disabled .ai-recommendation-state {
          color: #64748b;
        }

        body.light-theme .dashboard-page .ai-recommendation-check {
          color: #15803d;
          background: rgba(22, 163, 74, 0.08);
        }

        body.light-theme .dashboard-page .ai-recommendation-item.disabled .ai-recommendation-check {
          color: #64748b;
          background: #e2e8f0;
        }

        @media (max-width: 600px) {
          .dashboard-page .ai-zone-score-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
            max-height: 210px;
          }

          .dashboard-page .ai-zone-score-list-header {
            align-items: flex-start;
            flex-direction: column;
            gap: 3px;
          }

          .dashboard-page .ai-recommendations-zone-selector {
            align-items: stretch;
            flex-direction: column;
            gap: 10px;
          }

          .dashboard-page .ai-zone-selector {
            width: 100%;
          }

          .dashboard-page .ai-recommendations-actions {
            align-items: flex-start;
            flex-direction: column;
            gap: 5px;
          }

          .dashboard-page .ai-recommendation-item {
            grid-template-columns: 28px minmax(0, 1fr) 20px;
          }

          .dashboard-page .ai-recommendation-state {
            display: none;
          }
        }

        .dashboard-page .map-operations-status i {
          width: 6px;
          height: 6px;
          flex: 0 0 6px;
          border-radius: 50%;
          background: #22c55e;
          box-shadow:
            0 0 0 3px rgba(34, 197, 94, 0.10),
            0 0 9px rgba(34, 197, 94, 0.50);
          animation: mapOperationsLivePulse 1.8s ease-in-out infinite;
        }

        @keyframes mapOperationsLivePulse {
          0%,
          100% {
            opacity: 0.65;
            transform: scale(1);
          }

          50% {
            opacity: 1;
            transform: scale(1.2);
          }
        }

        .dashboard-page .map-operations-metrics {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 8px;
          margin-top: 11px;
        }

        .dashboard-page .map-operation-metric {
          min-width: 0;
          padding: 9px 10px;
          border: 1px solid rgba(71, 105, 155, 0.18);
          border-radius: 9px;
          background: rgba(7, 16, 31, 0.48);
          transition:
            transform 0.22s ease,
            border-color 0.22s ease,
            background 0.22s ease;
        }

        .dashboard-page .map-operation-metric:hover {
          transform: translateY(-2px);
          border-color: rgba(56, 189, 248, 0.30);
          background: rgba(14, 30, 50, 0.68);
        }

        .dashboard-page .map-operation-metric > span {
          display: block;
          color: #64748b;
          font-size: 10px;
          font-weight: 850;
          letter-spacing: 0.75px;
          white-space: nowrap;
        }

        .dashboard-page .map-operation-metric > strong {
          display: block;
          margin-top: 4px;
          color: #e2e8f0;
          font-size: 18px;
          line-height: 1;
          font-weight: 850;
        }

        .dashboard-page .map-operation-metric > small {
          display: block;
          margin-top: 5px;
          color: #64748b;
          font-size: 10px;
          line-height: 1.25;
        }

        .dashboard-page .map-high-value {
          color: #f87171 !important;
          text-shadow: 0 0 10px rgba(239, 68, 68, 0.20);
        }

        .dashboard-page .map-medium-value {
          color: #fb923c !important;
          text-shadow: 0 0 10px rgba(249, 115, 22, 0.20);
        }

        .dashboard-page .map-low-value {
          color: #4ade80 !important;
          text-shadow: 0 0 10px rgba(34, 197, 94, 0.20);
        }

        .dashboard-page .map-operations-footer {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          margin-top: 10px;
          padding-top: 9px;
          border-top: 1px solid rgba(71, 105, 155, 0.16);
          color: #64748b;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 0.65px;
        }

        .dashboard-page .map-zone-legend {
          display: flex;
          align-items: center;
          gap: 11px;
        }

        .dashboard-page .map-zone-legend > span {
          display: flex;
          align-items: center;
          gap: 5px;
          color: #94a3b8;
          font-size: 10px;
          font-weight: 750;
          letter-spacing: 0;
        }

        .dashboard-page .map-legend-dot {
          width: 6px;
          height: 6px;
          flex: 0 0 6px;
          display: inline-block;
          border-radius: 50%;
        }

        .dashboard-page .map-legend-dot.high {
          background: #ef4444;
          box-shadow: 0 0 7px rgba(239, 68, 68, 0.50);
        }

        .dashboard-page .map-legend-dot.medium {
          background: #f97316;
          box-shadow: 0 0 7px rgba(249, 115, 22, 0.50);
        }

        .dashboard-page .map-legend-dot.low {
          background: #22c55e;
          box-shadow: 0 0 7px rgba(34, 197, 94, 0.50);
        }

        .dashboard-page .map-sync-status {
          color: #475569;
          font-size: 10px;
          font-weight: 650;
          letter-spacing: 0;
          white-space: nowrap;
        }

        /* Light theme */

        body.light-theme .dashboard-page .map-operations-strip {
          border-color: #dbe5f2;
          background:
            linear-gradient(
              145deg,
              #ffffff,
              #f8fafc
            );
          box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.9),
            0 7px 18px rgba(15, 23, 42, 0.07);
        }

        body.light-theme .dashboard-page .map-operations-strip::before {
          background:
            linear-gradient(
              90deg,
              #2563eb,
              #6366f1,
              transparent
            );
        }

        body.light-theme .dashboard-page .map-operations-label {
          color: #2563eb;
        }

        body.light-theme .dashboard-page .map-operations-header strong {
          color: #0f172a;
        }

        body.light-theme .dashboard-page .map-operations-status {
          border-color: rgba(22, 163, 74, 0.22);
          color: #15803d;
          background: rgba(22, 163, 74, 0.06);
        }

        body.light-theme .dashboard-page .map-operations-status i {
          background: #16a34a;
          box-shadow:
            0 0 0 3px rgba(22, 163, 74, 0.10),
            0 0 9px rgba(22, 163, 74, 0.35);
        }

        body.light-theme .dashboard-page .map-operation-metric {
          border-color: #e2e8f0;
          background: #f8fafc;
        }

        body.light-theme .dashboard-page .map-operation-metric:hover {
          border-color: #bfdbfe;
          background: #f1f5f9;
        }

        body.light-theme .dashboard-page .map-operation-metric > span {
          color: #64748b;
        }

        body.light-theme .dashboard-page .map-operation-metric > strong {
          color: #0f172a;
        }

        body.light-theme .dashboard-page .map-operation-metric > small {
          color: #64748b;
        }

        body.light-theme .dashboard-page .map-operations-footer {
          border-color: #e2e8f0;
          color: #64748b;
        }

        body.light-theme .dashboard-page .map-zone-legend > span {
          color: #475569;
        }

        body.light-theme .dashboard-page .map-sync-status {
          color: #64748b;
        }

        @media (max-width: 900px) {
          .dashboard-page .map-operations-metrics {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }

        @media (max-width: 600px) {
          .dashboard-page .map-live-zone-grid {
            grid-template-columns: 1fr;
          }

          .dashboard-page .map-operations-strip {
            padding: 12px;
          }

          .dashboard-page .map-operations-metrics {
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 7px;
          }

          .dashboard-page .map-operation-metric {
            padding: 8px;
          }

          .dashboard-page .map-operation-metric > strong {
            font-size: 16px;
          }

          .dashboard-page .map-operations-footer {
            align-items: flex-start;
            flex-direction: column;
            gap: 7px;
          }

          .dashboard-page .map-zone-legend {
            flex-wrap: wrap;
          }

          .dashboard-page .map-sync-status {
            white-space: normal;
          }
        }

        @media (max-width: 430px) {
          .dashboard-page .map-operations-header {
            align-items: flex-start;
            flex-direction: column;
          }

          .dashboard-page .map-operations-status {
            align-self: flex-start;
          }

          .dashboard-page .map-operations-metrics {
            grid-template-columns: 1fr 1fr;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .dashboard-page .map-operations-status i {
            animation: none !important;
          }

          .dashboard-page .map-operation-metric {
            transition: none !important;
          }
        }



        .dashboard-page .demand-intelligence-zone-selector {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          margin-top: 18px;
          padding: 12px 14px;
          border: 1px solid rgba(56, 189, 248, 0.16);
          border-radius: 12px;
          background: rgba(8, 17, 31, 0.5);
        }

        .dashboard-page .demand-zone-selector-copy {
          min-width: 0;
        }

        .dashboard-page .demand-zone-selector-copy span {
          display: block;
          color: #38bdf8;
          font-size: 15px;
          font-weight: 850;
          letter-spacing: 1px;
        }

        .dashboard-page .demand-zone-selector-copy strong {
          display: block;
          margin-top: 4px;
          color: #94a3b8;
          font-size: 13px;
          font-weight: 600;
        }

        .dashboard-page .demand-zone-selector {
          width: min(360px, 48%);
          min-height: 38px;
          padding: 8px 11px;
          border: 1px solid rgba(56, 189, 248, 0.22);
          border-radius: 9px;
          background: #0b1528;
          color: #e2e8f0;
          font-size: 14px;
          font-weight: 700;
          outline: none;
          cursor: pointer;
        }

        .dashboard-page .demand-zone-selector:hover,
        .dashboard-page .demand-zone-selector:focus {
          border-color: rgba(56, 189, 248, 0.55);
        }

        .dashboard-page .demand-zone-selector option {
          background: #0b1528;
          color: #e2e8f0;
        }

        .dashboard-page .demand-selected-zone-context {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          margin-top: 18px;
          padding: 12px 14px;
          border: 1px solid rgba(56, 189, 248, 0.12);
          border-radius: 10px;
          background: rgba(8, 17, 31, 0.38);
        }

        .dashboard-page .demand-selected-zone-context strong {
          color: #e2e8f0;
          font-size: 15px;
          font-weight: 850;
        }

        .dashboard-page .demand-selected-zone-context span {
          color: #38bdf8;
          font-size: 15px;
          font-weight: 850;
          letter-spacing: 0.8px;
        }

        .dashboard-page .demand-selected-zone-metrics {
          margin-top: 12px;
        }

        .dashboard-page .demand-selected-zone-footer {
          margin-top: 12px;
        }

        .dashboard-page .demand-recalibration-panel {
          position: relative;
          overflow: hidden;
          margin-top: 12px;
          padding: 20px;
          border: 1px solid rgba(139, 92, 246, 0.22);
          border-radius: 14px;
          background: linear-gradient(145deg, rgba(16, 15, 37, 0.96), rgba(9, 14, 29, 0.98));
        }

        .dashboard-page .demand-recalibration-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 10px;
        }

        .dashboard-page .demand-recalibration-metric {
          padding: 14px;
          border: 1px solid #27324a;
          border-radius: 11px;
          background: rgba(15, 23, 42, 0.72);
        }

        .dashboard-page .demand-recalibration-metric span {
          display: block;
          color: #64748b;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 0.9px;
        }

        .dashboard-page .demand-recalibration-metric strong {
          display: block;
          margin-top: 8px;
          color: #f8fafc;
          font-size: 16px;
          font-weight: 800;
        }

        .dashboard-page .demand-recalibration-status {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          margin-top: 14px;
          padding: 11px 13px;
          border: 1px solid rgba(56, 189, 248, 0.14);
          border-radius: 10px;
          background: rgba(8, 17, 31, 0.58);
          color: #94a3b8;
          font-size: 12px;
        }

        .dashboard-page .demand-recalibration-status strong {
          color: #38bdf8;
          font-weight: 800;
        }

        .dashboard-page .demand-recalibration-action {
          margin-top: 14px;
          padding: 9px 14px;
          border: 1px solid rgba(99, 102, 241, 0.45);
          border-radius: 9px;
          background: rgba(79, 70, 229, 0.12);
          color: #a5b4fc;
          font-size: 12px;
          font-weight: 800;
          cursor: pointer;
        }

        .dashboard-page .demand-recalibration-action:disabled {
          opacity: 0.55;
          cursor: not-allowed;
        }

        body.light-theme .dashboard-page .demand-recalibration-panel {
          border-color: #ddd6fe;
          background: linear-gradient(145deg, #ffffff, #f8fafc);
        }

        body.light-theme .dashboard-page .demand-recalibration-metric {
          border-color: #e2e8f0;
          background: #ffffff;
        }

        body.light-theme .dashboard-page .demand-recalibration-metric strong {
          color: #0f172a;
        }

        body.light-theme .dashboard-page .demand-recalibration-status {
          border-color: #dbeafe;
          background: #f8fafc;
          color: #64748b;
        }

        body.light-theme .dashboard-page .demand-recalibration-status strong {
          color: #2563eb;
        }

        body.light-theme .dashboard-page .demand-recalibration-action {
          border-color: #c7d2fe;
          background: #eef2ff;
          color: #4338ca;
        }

        /* =========================================================
           STEP 6 — LIVE DEMAND RECALIBRATION
           ========================================================= */
        .dashboard-page .demand-recalibration-header { margin-bottom: 14px; }
        .dashboard-page .demand-recalibration-live { padding: 6px 9px; border: 1px solid rgba(56,189,248,.25); border-radius: 999px; color:#38bdf8; background:rgba(56,189,248,.07); font-size: 11px; font-weight:850; letter-spacing:.8px; white-space:nowrap; }
        .dashboard-page .demand-recalibration-live.updated { color:#4ade80; border-color:rgba(34,197,94,.3); background:rgba(34,197,94,.08); }
        .dashboard-page .demand-recalibration-live.recalculating { color:#fbbf24; border-color:rgba(245,158,11,.3); background:rgba(245,158,11,.08); }
        .dashboard-page .demand-recalibration-live.scenarios_ready { color:#a5b4fc; border-color:rgba(129,140,248,.3); background:rgba(129,140,248,.08); }
        .dashboard-page .demand-recalibration-live.failed { color:#f87171; border-color:rgba(239,68,68,.3); background:rgba(239,68,68,.08); }
        .dashboard-page .demand-recalibration-assessment { display:flex; align-items:center; justify-content:space-between; gap:14px; margin-bottom:12px; padding:12px 14px; border:1px solid rgba(56,189,248,.14); border-radius:10px; background:rgba(8,17,31,.58); }
        .dashboard-page .demand-recalibration-assessment > div { min-width:0; }
        .dashboard-page .demand-recalibration-assessment > div:first-child { display:flex; flex-direction:column; gap:3px; }
        .dashboard-page .demand-recalibration-assessment span { display:block; color:#64748b; font-size: 10px; font-weight:850; letter-spacing:.8px; }
        .dashboard-page .demand-recalibration-assessment strong { display:block; color:#e2e8f0; font-size: 14px; font-weight:850; }
        .dashboard-page .demand-recalibration-assessment small { color:#64748b; font-size: 11px; }
        .dashboard-page .demand-recalibration-assessment-meta { min-width:120px!important; padding-left:14px; border-left:1px solid #27324a; }
        .dashboard-page .demand-recalibration-assessment-meta strong { margin-top:4px; color:#38bdf8; font-size: 12px; }
        .dashboard-page .demand-recalibration-comparison { display:grid; grid-template-columns:minmax(0,1fr) 30px minmax(0,1fr); align-items:stretch; gap:10px; }
        .dashboard-page .demand-recalibration-demand-block { min-width:0; padding:14px; border:1px solid #27324a; border-radius:11px; background:rgba(15,23,42,.72); }
        .dashboard-page .demand-recalibration-demand-block.updated { border-color:rgba(56,189,248,.32); background:linear-gradient(145deg,rgba(8,35,55,.72),rgba(15,23,42,.82)); }
        .dashboard-page .demand-recalibration-block-header { display:flex; align-items:flex-start; justify-content:space-between; gap:8px; margin-bottom:11px; }
        .dashboard-page .demand-recalibration-block-header span { display:block; color:#94a3b8; font-size: 11px; font-weight:850; letter-spacing:.8px; }
        .dashboard-page .demand-recalibration-demand-block.updated .demand-recalibration-block-header span { color:#38bdf8; }
        .dashboard-page .demand-recalibration-block-header small { display:block; margin-top:3px; color:#64748b; font-size: 11px; }
        .dashboard-page .demand-recalibration-values { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:7px; }
        .dashboard-page .demand-recalibration-values > div { min-width:0; padding:8px; border:1px solid rgba(51,65,85,.75); border-radius:8px; background:rgba(8,15,29,.55); }
        .dashboard-page .demand-recalibration-values span { display:block; color:#64748b; font-size: 10px; font-weight:800; letter-spacing:.6px; }
        .dashboard-page .demand-recalibration-values strong { display:block; margin-top:4px; overflow:hidden; color:#f8fafc; font-size: 15px; font-weight:850; text-overflow:ellipsis; white-space:nowrap; }
        .dashboard-page .demand-recalibration-demand-block.updated .demand-recalibration-values strong { color:#67e8f9; }
        .dashboard-page .demand-recalibration-arrow { display:flex; align-items:center; justify-content:center; align-self:center; color:#818cf8; font-size: 22px; font-weight:850; }
        .dashboard-page .demand-recalibration-status { display:grid; grid-template-columns:minmax(0,.8fr) minmax(0,1.2fr); gap:10px; margin-top:12px; padding:11px 13px; border:1px solid rgba(56,189,248,.14); border-radius:10px; background:rgba(8,17,31,.58); }
        .dashboard-page .demand-recalibration-status > div { min-width:0; }
        .dashboard-page .demand-recalibration-status > div + div { padding-left:12px; border-left:1px solid #27324a; }
        .dashboard-page .demand-recalibration-status span { display:block; color:#64748b; font-size: 13px; font-weight:900; letter-spacing:.8px; }
        .dashboard-page .demand-recalibration-status strong { display:block; margin-top:5px; overflow:hidden; color:#38bdf8; font-size: 15px; font-weight:850; line-height:1.4; text-overflow:ellipsis; }
        .dashboard-page .demand-recalibration-last-updated { display:flex; align-items:center; justify-content:space-between; gap:10px; margin-top:9px; }
        .dashboard-page .demand-recalibration-last-updated span { color:#64748b; font-size: 10px; font-weight:850; letter-spacing:.8px; }
        .dashboard-page .demand-recalibration-last-updated strong { color:#cbd5e1; font-size: 12px; font-weight:800; }
        .dashboard-page .scenario-recalibrate-button { width:100%; margin-top:10px; padding:7px 10px; border:1px solid rgba(56,189,248,.24); border-radius:8px; background:rgba(14,116,144,.1); color:#67e8f9; font-size: 11px; font-weight:850; cursor:pointer; transition:background .2s ease,border-color .2s ease,transform .2s ease; }
        .dashboard-page .scenario-recalibrate-button:hover:not(:disabled) { background:rgba(14,116,144,.2); border-color:rgba(56,189,248,.45); transform:translateY(-1px); }
        .dashboard-page .scenario-recalibrate-button:disabled { opacity:.45; cursor:not-allowed; }
        body.light-theme .dashboard-page .demand-recalibration-assessment { border-color:#dbeafe; background:#f8fafc; }
        body.light-theme .dashboard-page .demand-recalibration-assessment strong { color:#0f172a; }
        body.light-theme .dashboard-page .demand-recalibration-assessment small { color:#64748b; }
        body.light-theme .dashboard-page .demand-recalibration-assessment-meta { border-color:#e2e8f0; }
        body.light-theme .dashboard-page .demand-recalibration-assessment-meta strong { color:#2563eb; }
        body.light-theme .dashboard-page .demand-recalibration-demand-block { border-color:#e2e8f0; background:#fff; }
        body.light-theme .dashboard-page .demand-recalibration-demand-block.updated { border-color:#bfdbfe; background:#f8fbff; }
        body.light-theme .dashboard-page .demand-recalibration-values > div { border-color:#e2e8f0; background:#f8fafc; }
        body.light-theme .dashboard-page .demand-recalibration-values strong { color:#0f172a; }
        body.light-theme .dashboard-page .demand-recalibration-demand-block.updated .demand-recalibration-values strong { color:#0284c7; }
        body.light-theme .dashboard-page .demand-recalibration-status { border-color:#dbeafe; background:#f8fafc; }
        body.light-theme .dashboard-page .demand-recalibration-status > div + div { border-color:#e2e8f0; }
        body.light-theme .dashboard-page .demand-recalibration-status strong { color:#1d4ed8; }
        body.light-theme .dashboard-page .demand-recalibration-last-updated strong { color:#1e293b; }
        body.light-theme .dashboard-page .scenario-recalibrate-button { border-color:#bae6fd; background:#f0f9ff; color:#0369a1; }
        @media (max-width:900px) { .dashboard-page .demand-recalibration-comparison { grid-template-columns:1fr; } .dashboard-page .demand-recalibration-arrow { transform:rotate(90deg); } .dashboard-page .demand-recalibration-status { grid-template-columns:1fr; } .dashboard-page .demand-recalibration-status > div + div { padding-left:0; padding-top:9px; border-left:0; border-top:1px solid #27324a; } body.light-theme .dashboard-page .demand-recalibration-status > div + div { border-color:#e2e8f0; } }
        @media (max-width:600px) { .dashboard-page .demand-recalibration-assessment { flex-direction:column; align-items:flex-start; } .dashboard-page .demand-recalibration-assessment-meta { width:100%; min-width:0!important; padding-left:0; padding-top:9px; border-left:0; border-top:1px solid #27324a; } body.light-theme .dashboard-page .demand-recalibration-assessment-meta { border-color:#e2e8f0; } .dashboard-page .demand-recalibration-values { grid-template-columns:repeat(2,minmax(0,1fr)); } }


        /* STEP 7 CLEAN UI — hide technical backend/source badges */
        .dashboard-page .step7-backend-evidence,
        .dashboard-page .step7-scenario-status,
        .dashboard-page .step7-scenario-source {
          display: none !important;
        }

        /* =========================================================
           STEP 8 — RESPONSE SCENARIO ANALYSIS
           LARGE READABLE UI + EMOJI ICONS
           ========================================================= */

        .dashboard-page .scenario-analysis-panel {
          position: relative;
          overflow: hidden;
          margin-top: 24px;
          padding: 28px;
          border: 1px solid rgba(56, 189, 248, 0.25);
          border-radius: 18px;
          background:
            radial-gradient(circle at 100% 0%, rgba(99, 102, 241, 0.10), transparent 35%),
            linear-gradient(145deg, rgba(8, 20, 36, 0.98), rgba(7, 15, 29, 0.99));
          box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.035),
            0 14px 35px rgba(0, 0, 0, 0.18);
        }

        .dashboard-page .scenario-analysis-header {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 24px;
          margin-bottom: 20px;
        }

        .dashboard-page .scenario-analysis-header h2 {
          margin: 8px 0 7px;
          color: #f8fafc;
          font-size: 28px;
          line-height: 1.2;
          font-weight: 900;
          letter-spacing: -0.5px;
        }

        .dashboard-page .scenario-analysis-header p {
          margin: 0;
          color: #94a3b8;
          font-size: 15px;
          line-height: 1.55;
        }

        .dashboard-page .scenario-analysis-action {
          flex: 0 0 auto;
          min-height: 48px;
          padding: 0 20px;
          border: 1px solid rgba(168, 85, 247, 0.55);
          border-radius: 11px;
          background: rgba(126, 34, 206, 0.10);
          color: #c084fc;
          font-size: 16px;
          font-weight: 900;
          white-space: nowrap;
          cursor: pointer;
          transition: 0.2s ease;
        }

        .dashboard-page .scenario-analysis-action:hover:not(:disabled) {
          transform: translateY(-2px);
          background: rgba(126, 34, 206, 0.18);
          border-color: rgba(192, 132, 252, 0.75);
        }

        .dashboard-page .scenario-analysis-action:disabled {
          opacity: 0.55;
          cursor: not-allowed;
        }

        .dashboard-page .scenario-analysis-status {
          min-height: 50px;
          display: flex;
          align-items: center;
          padding: 0 16px;
          margin-bottom: 20px;
          border: 1px solid rgba(56, 189, 248, 0.14);
          border-radius: 11px;
          background: rgba(8, 17, 31, 0.62);
          color: #94a3b8;
          font-size: 17px;
          font-weight: 650;
          line-height: 1.45;
        }

        .dashboard-page .scenario-analysis-status strong {
          color: #e2e8f0;
          font-size: 17px;
          font-weight: 900;
        }

        .dashboard-page .scenario-analysis-error {
          color: #f87171;
        }

        .dashboard-page .scenario-controls {
          display: grid;
          grid-template-columns: repeat(5, minmax(0, 1fr));
          gap: 12px;
          margin-top: 0;
          margin-bottom: 20px;
        }

        .dashboard-page .scenario-control {
          min-width: 0;
          min-height: 94px;
          padding: 15px;
          border: 1px solid rgba(71, 105, 155, 0.32);
          border-radius: 13px;
          background: rgba(10, 20, 36, 0.72);
        }

        .dashboard-page .scenario-control label {
          display: flex;
          align-items: center;
          gap: 7px;
          margin-bottom: 10px;
          color: #a5b4fc;
          font-size: 14px;
          line-height: 1.35;
          font-weight: 900;
          letter-spacing: 0.45px;
        }

        .dashboard-page .scenario-input-emoji {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 22px;
          height: 22px;
          min-width: 22px;
          border-radius: 7px;
          background: rgba(99, 102, 241, 0.16);
          font-size: 15px;
        }

        .dashboard-page .scenario-control-input {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .dashboard-page .scenario-control-input input {
          width: 100%;
          min-width: 0;
          min-height: 43px;
          padding: 0 12px;
          border: 1px solid rgba(71, 105, 155, 0.42);
          border-radius: 9px;
          background: rgba(5, 14, 27, 0.72);
          color: #f8fafc;
          font-size: 15px;
          font-weight: 800;
          outline: none;
        }

        .dashboard-page .scenario-control-input input:focus {
          border-color: rgba(99, 102, 241, 0.75);
          box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.10);
        }

        .dashboard-page .scenario-control-input input::placeholder {
          color: #64748b;
        }

        .dashboard-page .scenario-control-input span {
          color: #67e8f9;
          font-size: 14px;
          font-weight: 900;
          white-space: nowrap;
        }

        .dashboard-page .scenario-analysis-grid {
          display: grid;
          grid-template-columns: repeat(5, minmax(0, 1fr));
          gap: 13px;
        }

        .dashboard-page .scenario-analysis-card {
          min-width: 0;
          min-height: 250px;
          padding: 18px;
          border: 1px solid rgba(71, 105, 155, 0.34);
          border-radius: 15px;
          background: linear-gradient(145deg, rgba(12, 24, 42, 0.90), rgba(7, 16, 30, 0.96));
          transition: transform 0.22s ease, border-color 0.22s ease, box-shadow 0.22s ease;
        }

        .dashboard-page .scenario-analysis-card:hover {
          transform: translateY(-3px);
          border-color: rgba(96, 165, 250, 0.48);
          box-shadow: 0 12px 28px rgba(0, 0, 0, 0.18);
        }

        .dashboard-page .scenario-analysis-card.active {
          box-shadow: inset 0 0 0 1px rgba(56, 189, 248, 0.08);
        }

        .dashboard-page .scenario-card-title {
          display: flex;
          align-items: flex-start;
          gap: 12px;
          min-height: 66px;
        }

        .dashboard-page .scenario-card-icon {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 44px;
          height: 44px;
          min-width: 44px;
          border: 1px solid rgba(129, 140, 248, 0.30);
          border-radius: 12px;
          background: rgba(99, 102, 241, 0.16);
          font-size: 23px;
          line-height: 1;
        }

        .dashboard-page .scenario-card-heading {
          min-width: 0;
        }

        .dashboard-page .scenario-analysis-card h3 {
          margin: 2px 0 5px;
          color: #f8fafc;
          font-size: 17px;
          line-height: 1.25;
          font-weight: 900;
        }

        .dashboard-page .scenario-analysis-card p {
          margin: 0;
          color: #64748b;
          font-size: 13px;
          line-height: 1.4;
        }

        .dashboard-page .scenario-analysis-metrics {
          margin-top: 10px;
        }

        .dashboard-page .scenario-analysis-metric {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          min-height: 39px;
          padding: 7px 0;
          border-top: 1px solid rgba(51, 65, 85, 0.50);
        }

        .dashboard-page .scenario-analysis-metric span {
          display: flex;
          align-items: center;
          gap: 7px;
          color: #cbd5e1;
          font-size: 14px;
          font-weight: 850;
          letter-spacing: 0.35px;
        }

        .dashboard-page .scenario-analysis-metric span b {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 21px;
          min-width: 21px;
          font-size: 15px;
          line-height: 1;
        }

        .dashboard-page .scenario-analysis-metric strong {
          color: #f8fafc;
          font-size: 15px;
          font-weight: 900;
        }

        .dashboard-page .scenario-analysis-card:nth-child(1) {
          border-color: rgba(139, 92, 246, 0.45);
        }

        .dashboard-page .scenario-analysis-card:nth-child(1) .scenario-card-icon {
          background: rgba(139, 92, 246, 0.18);
        }

        .dashboard-page .scenario-analysis-card:nth-child(2) {
          border-color: rgba(59, 130, 246, 0.45);
        }

        .dashboard-page .scenario-analysis-card:nth-child(2) .scenario-card-icon {
          background: rgba(59, 130, 246, 0.18);
        }

        .dashboard-page .scenario-analysis-card:nth-child(3) {
          border-color: rgba(20, 184, 166, 0.45);
        }

        .dashboard-page .scenario-analysis-card:nth-child(3) .scenario-card-icon {
          background: rgba(20, 184, 166, 0.18);
        }

        .dashboard-page .scenario-analysis-card:nth-child(4) {
          border-color: rgba(245, 158, 11, 0.45);
        }

        .dashboard-page .scenario-analysis-card:nth-child(4) .scenario-card-icon {
          background: rgba(245, 158, 11, 0.18);
        }

        .dashboard-page .scenario-analysis-card:nth-child(5) {
          border-color: rgba(236, 72, 153, 0.45);
        }

        .dashboard-page .scenario-analysis-card:nth-child(5) .scenario-card-icon {
          background: rgba(236, 72, 153, 0.18);
        }

        /* =========================================================
           AI RESOURCE ALLOCATION
           LARGE READABLE UI + EMOJI ICONS
           ========================================================= */

        .dashboard-page .allocation-intelligence-panel {
          position: relative;
          overflow: hidden;
          margin-top: 24px;
          padding: 28px;
          border-radius: 18px;
        }

        .dashboard-page .allocation-intelligence-header {
          margin-bottom: 0;
        }

        .dashboard-page .allocation-intelligence-panel h2 {
          margin: 8px 0 7px;
          color: #f8fafc;
          font-size: 28px;
          line-height: 1.2;
          font-weight: 900;
        }

        .dashboard-page .allocation-subtitle {
          margin: 0;
          color: #94a3b8;
          font-size: 15px;
          line-height: 1.55;
        }

        .dashboard-page .allocation-action {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-height: 46px;
          padding: 0 20px;
          border-radius: 11px;
          font-size: 15px;
          font-weight: 900;
          white-space: nowrap;
        }

        .dashboard-page .allocation-metrics {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 14px;
          margin-top: 22px;
        }

        .dashboard-page .allocation-metric {
          min-width: 0;
          min-height: 145px;
          padding: 19px;
          display: flex;
          align-items: center;
          gap: 15px;
          border-radius: 15px;
        }

        .dashboard-page .allocation-metric-icon {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 58px;
          height: 58px;
          min-width: 58px;
          border-radius: 50%;
          background: rgba(59, 130, 246, 0.16);
          font-size: 28px;
          line-height: 1;
        }

        .dashboard-page .allocation-metric-content {
          min-width: 0;
        }

        .dashboard-page .allocation-metric span {
          display: block;
          color: #cbd5e1;
          font-size: 14px;
          font-weight: 900;
          letter-spacing: 1px;
        }

        .dashboard-page .allocation-metric strong {
          display: block;
          margin-top: 7px;
          color: #f8fafc;
          font-size: 30px;
          line-height: 1.05;
          font-weight: 900;
        }

        .dashboard-page .allocation-metric small {
          display: block;
          margin-top: 7px;
          color: #64748b;
          font-size: 14px;
          line-height: 1.35;
        }

        .dashboard-page .allocation-metric.available {
          border-color: rgba(34, 197, 94, 0.35);
        }

        .dashboard-page .allocation-metric.available .allocation-metric-icon {
          background: rgba(34, 197, 94, 0.18);
        }

        .dashboard-page .allocation-metric.available strong {
          color: #4ade80;
        }

        .dashboard-page .allocation-metric.required {
          border-color: rgba(245, 158, 11, 0.35);
        }

        .dashboard-page .allocation-metric.required .allocation-metric-icon {
          background: rgba(245, 158, 11, 0.18);
        }

        .dashboard-page .allocation-metric.required strong {
          color: #fbbf24;
        }

        .dashboard-page .allocation-metric.allocated {
          border-color: rgba(59, 130, 246, 0.35);
        }

        .dashboard-page .allocation-metric.allocated .allocation-metric-icon {
          background: rgba(59, 130, 246, 0.18);
        }

        .dashboard-page .allocation-metric.allocated strong {
          color: #60a5fa;
        }

        .dashboard-page .allocation-metric.remaining {
          border-color: rgba(168, 85, 247, 0.35);
        }

        .dashboard-page .allocation-metric.remaining .allocation-metric-icon {
          background: rgba(168, 85, 247, 0.18);
        }

        .dashboard-page .allocation-metric.remaining strong {
          color: #c084fc;
        }

        /* =========================================================
           RESPONSE / ALLOCATION RESPONSIVE
           ========================================================= */

        @media (max-width: 1250px) {
          .dashboard-page .scenario-controls,
          .dashboard-page .scenario-analysis-grid {
            grid-template-columns: repeat(3, minmax(0, 1fr));
          }

          .dashboard-page .allocation-metrics {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }

        @media (max-width: 800px) {
          .dashboard-page .scenario-analysis-panel,
          .dashboard-page .allocation-intelligence-panel {
            padding: 20px;
          }

          .dashboard-page .scenario-analysis-header,
          .dashboard-page .allocation-intelligence-header {
            flex-direction: column;
          }

          .dashboard-page .scenario-controls,
          .dashboard-page .scenario-analysis-grid,
          .dashboard-page .allocation-metrics {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }

          .dashboard-page .scenario-analysis-header h2,
          .dashboard-page .allocation-intelligence-panel h2 {
            font-size: 24px;
          }
        }

        @media (max-width: 520px) {
          .dashboard-page .scenario-controls,
          .dashboard-page .scenario-analysis-grid,
          .dashboard-page .allocation-metrics {
            grid-template-columns: 1fr;
          }

          .dashboard-page .scenario-analysis-panel,
          .dashboard-page .allocation-intelligence-panel {
            padding: 16px;
          }

          .dashboard-page .scenario-analysis-card {
            min-height: auto;
          }
        }

        /* =========================================================
           LIGHT THEME — SCENARIO + ALLOCATION
           ========================================================= */

        body.light-theme .dashboard-page .scenario-analysis-panel,
        body.light-theme .dashboard-page .allocation-intelligence-panel {
          background:
            radial-gradient(circle at 100% 0%, rgba(99, 102, 241, 0.05), transparent 35%),
            linear-gradient(145deg, #ffffff, #f8fafc);
          border-color: #dbe3ef;
        }

        body.light-theme .dashboard-page .scenario-analysis-header h2,
        body.light-theme .dashboard-page .allocation-intelligence-panel h2 {
          color: #0f172a;
        }

        body.light-theme .dashboard-page .scenario-analysis-header p,
        body.light-theme .dashboard-page .allocation-subtitle {
          color: #64748b;
        }

        body.light-theme .dashboard-page .scenario-analysis-status {
          min-height: 50px;
          background: #f8fafc;
          border-color: #cbd5e1;
          color: #334155;
          font-size: 17px;
          font-weight: 700;
        }

        body.light-theme .dashboard-page .scenario-analysis-status strong {
          color: #0f172a;
          font-size: 17px;
          font-weight: 900;
        }

        body.light-theme .dashboard-page .scenario-analysis-action {
          border-color: #c084fc;
          background: #f3e8ff;
          color: #7c3aed;
          font-size: 16px;
          font-weight: 900;
          opacity: 1;
          box-shadow: 0 2px 8px rgba(124, 58, 237, 0.10);
        }

        body.light-theme .dashboard-page .scenario-analysis-action:hover:not(:disabled) {
          background: #ede9fe;
          border-color: #a855f7;
          color: #6d28d9;
        }

        body.light-theme .dashboard-page .scenario-analysis-action:disabled {
          opacity: 0.75;
          color: #6d28d9;
          background: #f3e8ff;
        }

        body.light-theme .dashboard-page .scenario-control {
          background: #ffffff;
          border-color: #dbe3ef;
        }

        body.light-theme .dashboard-page .scenario-control label {
          color: #475569;
        }

        body.light-theme .dashboard-page .scenario-control-input input {
          background: #f8fafc;
          color: #0f172a;
          border-color: #cbd5e1;
        }

        body.light-theme .dashboard-page .scenario-control-input input::placeholder {
          color: #94a3b8;
        }

        body.light-theme .dashboard-page .scenario-analysis-card {
          background: #ffffff;
          border-color: #dbe3ef;
          box-shadow: 0 8px 24px rgba(15, 23, 42, 0.05);
        }

        body.light-theme .dashboard-page .scenario-analysis-card h3 {
          color: #0f172a;
        }

        body.light-theme .dashboard-page .scenario-analysis-card p {
          color: #64748b;
        }

        body.light-theme .dashboard-page .scenario-analysis-metric {
          border-color: #e2e8f0;
        }

        body.light-theme .dashboard-page .scenario-analysis-metric span {
          color: #334155;
        }

        body.light-theme .dashboard-page .scenario-analysis-metric strong {
          color: #0f172a;
        }

        body.light-theme .dashboard-page .allocation-metric {
          background: #ffffff;
          border-color: #dbe3ef;
          box-shadow: 0 8px 24px rgba(15, 23, 42, 0.05);
        }

        body.light-theme .dashboard-page .allocation-metric span {
          color: #334155;
        }

        body.light-theme .dashboard-page .allocation-metric small {
          color: #64748b;
        }

        body.light-theme .dashboard-page .allocation-metric.available strong {
          color: #16a34a;
        }

        body.light-theme .dashboard-page .allocation-metric.required strong {
          color: #d97706;
        }

        body.light-theme .dashboard-page .allocation-metric.allocated strong {
          color: #2563eb;
        }

        body.light-theme .dashboard-page .allocation-metric.remaining strong {
          color: #9333ea;
        }

        /* =========================================================
           STEP 5 — VULNERABILITY IMPACT
           ========================================================= */

        .dashboard-page .vulnerability-impact-panel {
          position: relative;
          overflow: hidden;
          margin-top: 18px;
          padding: 20px;
          border: 1px solid rgba(168, 85, 247, 0.20);
          border-radius: 14px;
          background: linear-gradient(145deg, rgba(14, 20, 38, 0.97), rgba(8, 15, 29, 0.98));
        }

        .dashboard-page .vulnerability-flow {
          display: grid;
          grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr) auto minmax(0, 1fr) auto minmax(0, 1fr);
          align-items: center;
          gap: 8px;
          margin-top: 16px;
        }

        .dashboard-page .vulnerability-flow-node {
          min-height: 72px;
          padding: 11px 12px;
          border: 1px solid #29364e;
          border-radius: 10px;
          background: rgba(15, 23, 42, 0.72);
        }

        .dashboard-page .vulnerability-flow-kicker {
          display: block;
          margin-bottom: 5px;
          color: #a78bfa;
          font-size: 13px;
          font-weight: 850;
          letter-spacing: 1.2px;
        }

        .dashboard-page .vulnerability-flow-node strong {
          display: block;
          color: #e2e8f0;
          font-size: 15px;
          font-weight: 850;
        }

        .dashboard-page .vulnerability-flow-node small {
          display: block;
          margin-top: 5px;
          color: #64748b;
          font-size: 14px;
          line-height: 1.45;
        }

        .dashboard-page .vulnerability-flow-arrow {
          color: #8b5cf6;
          font-size: 17px;
          font-weight: 800;
        }

        .dashboard-page .vulnerability-factor-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 9px;
          margin-top: 12px;
        }

        .dashboard-page .vulnerability-factor-card {
          padding: 11px 12px;
          border: 1px solid #29364e;
          border-radius: 10px;
          background: rgba(15, 23, 42, 0.55);
        }

        .dashboard-page .vulnerability-factor-card span,
        .dashboard-page .vulnerability-impact-footer span {
          display: block;
          color: #64748b;
          font-size: 13px;
          font-weight: 850;
          letter-spacing: 0.7px;
        }

        .dashboard-page .vulnerability-factor-card strong {
          display: block;
          margin-top: 5px;
          color: #f8fafc;
          font-size: 24px;
          font-weight: 900;
        }

        .dashboard-page .vulnerability-demand-grid {
          display: grid;
          grid-template-columns: minmax(0, 1fr) 150px minmax(0, 1fr);
          gap: 12px;
          align-items: stretch;
          margin-top: 12px;
        }

        .dashboard-page .vulnerability-demand-column {
          padding: 13px;
          border: 1px solid #29364e;
          border-radius: 11px;
          background: rgba(15, 23, 42, 0.55);
        }

        .dashboard-page .vulnerability-demand-column.adjusted {
          border-color: rgba(56, 189, 248, 0.28);
        }

        .dashboard-page .vulnerability-demand-heading {
          padding-bottom: 8px;
          border-bottom: 1px solid rgba(51, 65, 85, 0.55);
        }

        .dashboard-page .vulnerability-demand-heading span {
          display: block;
          color: #cbd5e1;
          font-size: 14px;
          font-weight: 900;
          letter-spacing: 0.7px;
        }

        .dashboard-page .vulnerability-demand-heading small {
          display: block;
          margin-top: 3px;
          color: #64748b;
          font-size: 13px;
        }

        .dashboard-page .vulnerability-demand-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 7px 0;
          border-bottom: 1px solid rgba(51, 65, 85, 0.38);
        }

        .dashboard-page .vulnerability-demand-row:last-child {
          border-bottom: 0;
        }

        .dashboard-page .vulnerability-demand-row span {
          color: #94a3b8;
          font-size: 14px;
          font-weight: 700;
        }

        .dashboard-page .vulnerability-demand-row strong {
          color: #f8fafc;
          font-size: 15px;
          font-weight: 850;
        }

        .dashboard-page .vulnerability-adjustment-center {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          min-height: 150px;
          padding: 12px;
          border: 1px solid rgba(168, 85, 247, 0.25);
          border-radius: 11px;
          background: rgba(88, 28, 135, 0.10);
          text-align: center;
        }

        .dashboard-page .vulnerability-adjustment-center span {
          color: #a78bfa;
          font-size: 13px;
          font-weight: 900;
          letter-spacing: 0.8px;
        }

        .dashboard-page .vulnerability-adjustment-center strong {
          margin-top: 7px;
          color: #c4b5fd;
          font-size: 30px;
          font-weight: 900;
        }

        .dashboard-page .vulnerability-adjustment-center small {
          margin-top: 4px;
          color: #64748b;
          font-size: 13px;
        }

        .dashboard-page .vulnerability-impact-footer {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 9px;
          margin-top: 12px;
          padding-top: 12px;
          border-top: 1px solid rgba(51, 65, 85, 0.45);
        }

        .dashboard-page .vulnerability-impact-footer strong {
          display: block;
          margin-top: 4px;
          color: #f8fafc;
          font-size: 14px;
          font-weight: 850;
        }

        body.light-theme .dashboard-page .vulnerability-impact-panel {
          border-color: #e9d5ff;
          background: linear-gradient(145deg, #ffffff, #faf5ff);
        }

        body.light-theme .dashboard-page .vulnerability-flow-node,
        body.light-theme .dashboard-page .vulnerability-factor-card,
        body.light-theme .dashboard-page .vulnerability-demand-column {
          border-color: #e2e8f0;
          background: #ffffff;
        }

        body.light-theme .dashboard-page .vulnerability-flow-node strong,
        body.light-theme .dashboard-page .vulnerability-demand-heading span,
        body.light-theme .dashboard-page .vulnerability-demand-row strong,
        body.light-theme .dashboard-page .vulnerability-factor-card strong,
        body.light-theme .dashboard-page .vulnerability-impact-footer strong {
          color: #0f172a;
        }

        body.light-theme .dashboard-page .vulnerability-demand-row {
          border-color: #e2e8f0;
        }

        body.light-theme .dashboard-page .vulnerability-demand-row span {
          color: #475569;
          font-size: 14px;
          font-weight: 750;
        }

        body.light-theme .dashboard-page .vulnerability-demand-row strong {
          color: #0f172a;
          font-size: 15px;
          font-weight: 900;
        }

        body.light-theme .dashboard-page .vulnerability-adjustment-center {
          border-color: #d8b4fe;
          background: #faf5ff;
        }

        body.light-theme .dashboard-page .vulnerability-adjustment-center span {
          color: #7c3aed;
          font-size: 13px;
          font-weight: 900;
          letter-spacing: 0.8px;
        }

        body.light-theme .dashboard-page .vulnerability-adjustment-center strong {
          color: #6d28d9;
          font-size: 30px;
          font-weight: 900;
        }

        body.light-theme .dashboard-page .vulnerability-adjustment-center small {
          color: #475569;
          font-size: 13px;
          font-weight: 650;
        }

        /* UI POLISH — clearer hierarchy and presentation */
        .dashboard-page .vulnerability-impact-panel {
          padding: 24px;
          border-radius: 16px;
          box-shadow: 0 18px 45px rgba(2, 6, 23, 0.24);
        }

        .dashboard-page .vulnerability-impact-panel .panel-header {
          margin-bottom: 18px;
        }

        .dashboard-page .vulnerability-impact-panel .panel-header h2 {
          margin-top: 5px;
          font-size: 24px;
          line-height: 1.15;
        }

        .dashboard-page .vulnerability-impact-panel .panel-header p {
          margin-top: 7px;
          font-size: 15px;
          line-height: 1.5;
          color: #94a3b8;
        }

        .dashboard-page .vulnerability-flow {
          gap: 12px;
          margin-top: 20px;
        }

        .dashboard-page .vulnerability-flow-node {
          min-height: 92px;
          padding: 16px;
          border-radius: 12px;
        }

        .dashboard-page .vulnerability-flow-node strong {
          font-size: 14px;
          line-height: 1.3;
        }

        .dashboard-page .vulnerability-flow-node small {
          margin-top: 8px;
          font-size: 14px;
        }

        .dashboard-page .vulnerability-flow-arrow {
          font-size: 21px;
        }

        .dashboard-page .vulnerability-factor-grid {
          gap: 12px;
          margin-top: 16px;
        }

        .dashboard-page .vulnerability-factor-card {
          min-height: 92px;
          padding: 15px 16px;
          border-radius: 12px;
        }

        .dashboard-page .vulnerability-factor-card span {
          font-size: 13px;
          letter-spacing: 0.8px;
        }

        .dashboard-page .vulnerability-factor-card strong {
          margin-top: 8px;
          font-size: 25px;
        }

        .dashboard-page .vulnerability-demand-grid {
          gap: 14px;
          margin-top: 16px;
        }

        .dashboard-page .vulnerability-demand-column {
          padding: 16px;
          border-radius: 12px;
        }

        .dashboard-page .vulnerability-demand-heading {
          padding-bottom: 11px;
        }

        .dashboard-page .vulnerability-demand-heading span {
          font-size: 14px;
        }

        .dashboard-page .vulnerability-demand-heading small {
          margin-top: 5px;
          font-size: 13px;
        }

        .dashboard-page .vulnerability-demand-row {
          padding: 10px 0;
        }

        .dashboard-page .vulnerability-demand-row span {
          font-size: 14px;
        }

        .dashboard-page .vulnerability-demand-row strong {
          font-size: 15px;
        }

        .dashboard-page .vulnerability-adjustment-center {
          min-height: 190px;
          padding: 16px;
          border-radius: 12px;
        }

        .dashboard-page .vulnerability-adjustment-center span {
          font-size: 13px;
        }

        .dashboard-page .vulnerability-adjustment-center strong {
          margin-top: 9px;
          font-size: 30px;
        }

        .dashboard-page .vulnerability-adjustment-center small {
          margin-top: 7px;
          font-size: 13px;
        }

        .dashboard-page .vulnerability-impact-footer {
          gap: 16px;
          margin-top: 18px;
          padding-top: 16px;
        }

        .dashboard-page .vulnerability-impact-footer span {
          font-size: 13px;
          letter-spacing: 0.7px;
        }

        .dashboard-page .vulnerability-impact-footer strong {
          margin-top: 6px;
          font-size: 15px;
        }

        body.light-theme .dashboard-page .vulnerability-impact-panel .panel-header p {
          color: #64748b;
        }

        @media (max-width: 950px) {
          .dashboard-page .vulnerability-flow {
            grid-template-columns: 1fr;
          }

          .dashboard-page .vulnerability-flow-arrow {
            display: none;
          }

          .dashboard-page .vulnerability-demand-grid {
            grid-template-columns: 1fr;
          }
        }

        @media (max-width: 700px) {
          .dashboard-page .vulnerability-factor-grid,
          .dashboard-page .vulnerability-impact-footer {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }

        @media (max-width: 480px) {
          .dashboard-page .vulnerability-factor-grid,
          .dashboard-page .vulnerability-impact-footer {
            grid-template-columns: 1fr;
          }
        }

        body.light-theme .dashboard-page .demand-intelligence-zone-selector {
          border-color: #dbeafe;
          background: #f8fafc;
        }

        body.light-theme .dashboard-page .demand-zone-selector-copy span {
          color: #2563eb;
        }

        body.light-theme .dashboard-page .demand-zone-selector-copy strong {
          color: #64748b;
        }

        body.light-theme .dashboard-page .demand-zone-selector {
          border-color: #cbd5e1;
          background: #ffffff;
          color: #0f172a;
        }

        body.light-theme .dashboard-page .demand-zone-selector option {
          background: #ffffff;
          color: #0f172a;
        }

        body.light-theme .dashboard-page .demand-selected-zone-context {
          border-color: #dbeafe;
          background: #f8fafc;
        }

        body.light-theme .dashboard-page .demand-selected-zone-context strong {
          color: #0f172a;
        }

        body.light-theme .dashboard-page .demand-selected-zone-context span {
          color: #2563eb;
        }

        body.light-theme .dashboard-page .vulnerability-impact-metric {
          border-color: #e2e8f0;
          background: #ffffff;
        }

        body.light-theme .dashboard-page .vulnerability-impact-metric strong {
          color: #0f172a;
        }

        body.light-theme .dashboard-page .vulnerability-impact-meter-header,
        body.light-theme .dashboard-page .vulnerability-impact-footer {
          color: #64748b;
        }

        body.light-theme .dashboard-page .vulnerability-impact-active {
          color: #2563eb;
        }

        @media (max-width: 900px) {
          .dashboard-page .demand-intelligence-zone-selector {
            flex-direction: column;
            align-items: stretch;
          }

          .dashboard-page .demand-zone-selector {
            width: 100%;
          }

          .dashboard-page .vulnerability-impact-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }

        @media (max-width: 560px) {
          .dashboard-page .vulnerability-impact-grid {
            grid-template-columns: 1fr;
          }
        }

        @media (max-width: 900px) {
          .dashboard-page .demand-recalibration-grid {
            grid-template-columns: 1fr;
          }
        }

        /* =====================================================
           STEP 7 — RESPONSE SCENARIOS
           ===================================================== */

        .dashboard-page .step7-response-scenarios-panel {
          overflow: hidden;
        }

        .dashboard-page .step7-scenario-controls {
          display: grid;
          grid-template-columns:
            minmax(0, 0.8fr)
            minmax(0, 0.8fr)
            minmax(0, 1.4fr);
          gap: 10px;
          margin-top: 14px;
        }

        .dashboard-page .step7-scenario-control {
          min-width: 0;
        }

        .dashboard-page .step7-scenario-control small {
          display: block;
          margin-top: 5px;
          color: #64748b;
          font-size: 11px;
        }

        .dashboard-page .step7-backend-evidence {
          display: flex;
          flex-direction: column;
          justify-content: center;
          min-width: 0;
          padding: 11px 13px;
          border: 1px solid rgba(56, 189, 248, 0.18);
          border-radius: 10px;
          background: rgba(8, 17, 31, 0.5);
        }

        .dashboard-page .step7-backend-evidence span {
          color: #64748b;
          font-size: 10px;
          font-weight: 850;
          letter-spacing: 0.8px;
        }

        .dashboard-page .step7-backend-evidence strong {
          margin-top: 4px;
          color: #38bdf8;
          font-size: 14px;
          font-weight: 850;
        }

        .dashboard-page .step7-backend-evidence small {
          margin-top: 3px;
          color: #64748b;
          font-size: 11px;
        }

        .dashboard-page .step7-response-scenario-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 12px;
          margin-top: 14px;
        }

        .dashboard-page .step7-response-scenario-card {
          display: flex;
          flex-direction: column;
          min-width: 0;
          padding: 14px;
          border: 1px solid #27324a;
          border-radius: 12px;
          background:
            linear-gradient(
              145deg,
              rgba(12, 20, 36, 0.96),
              rgba(8, 15, 29, 0.96)
            );
          transition:
            border-color 0.2s ease,
            transform 0.2s ease,
            box-shadow 0.2s ease;
        }

        .dashboard-page .step7-response-scenario-card.active {
          border-color: rgba(56, 189, 248, 0.38);
          box-shadow:
            0 10px 28px rgba(0, 0, 0, 0.18),
            inset 0 1px 0 rgba(255, 255, 255, 0.02);
        }

        .dashboard-page .step7-response-scenario-card:hover {
          transform: translateY(-1px);
        }

        .dashboard-page .step7-scenario-card-header {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 10px;
        }

        .dashboard-page .step7-scenario-card-header > div:first-child {
          display: flex;
          gap: 9px;
          min-width: 0;
        }

        .dashboard-page .step7-scenario-number {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 32px;
          height: 32px;
          flex: 0 0 32px;
          border: 1px solid rgba(99, 102, 241, 0.28);
          border-radius: 8px;
          color: #a5b4fc;
          background: rgba(79, 70, 229, 0.08);
          font-size: 14px;
          font-weight: 900;
        }

        .dashboard-page .step7-scenario-card-header h3 {
          margin: 1px 0 4px;
          color: #f8fafc;
          font-size: 18px;
          font-weight: 850;
        }

        .dashboard-page .step7-scenario-card-header p {
          margin: 0;
          color: #64748b;
          font-size: 13px;
          line-height: 1.45;
        }

        .dashboard-page .step7-scenario-status {
          flex: 0 0 auto;
          padding: 5px 7px;
          border: 1px solid #334155;
          border-radius: 999px;
          color: #64748b;
          font-size: 9px;
          font-weight: 850;
          letter-spacing: 0.7px;
          white-space: nowrap;
        }

        .dashboard-page .step7-scenario-status.ready {
          border-color: rgba(34, 197, 94, 0.28);
          color: #4ade80;
          background: rgba(34, 197, 94, 0.06);
        }

        .dashboard-page .step7-scenario-source {
          display: grid;
          grid-template-columns: minmax(0, 1fr) auto;
          align-items: center;
          gap: 12px;
          margin-top: 12px;
          padding: 9px 10px;
          border: 1px solid rgba(51, 65, 85, 0.72);
          border-radius: 9px;
          background: linear-gradient(135deg, rgba(8, 15, 29, 0.7), rgba(15, 23, 42, 0.48));
        }

        .dashboard-page .step7-source-main {
          display: flex;
          flex-direction: column;
          min-width: 0;
          gap: 3px;
        }

        .dashboard-page .step7-source-main > span {
          color: #64748b;
          font-size: 9px;
          font-weight: 850;
          letter-spacing: 0.8px;
        }

        .dashboard-page .step7-source-main > strong {
          min-width: 0;
          overflow: hidden;
          color: #cbd5e1;
          font-size: 11px;
          font-weight: 750;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .dashboard-page .step7-source-api {
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          gap: 2px;
          min-width: 0;
          padding-left: 12px;
          border-left: 1px solid #263247;
        }

        .dashboard-page .step7-source-api-label {
          padding: 3px 6px;
          border: 1px solid rgba(34, 197, 94, 0.25);
          border-radius: 999px;
          color: #4ade80;
          background: rgba(34, 197, 94, 0.06);
          font-size: 9px;
          font-weight: 900;
          letter-spacing: 0.7px;
        }

        .dashboard-page .step7-source-api > strong {
          color: #38bdf8;
          font-size: 10px;
          font-weight: 800;
          white-space: nowrap;
        }

        .dashboard-page .step7-source-api > small {
          color: #94a3b8;
          font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
          font-size: 10px;
          font-weight: 650;
          white-space: nowrap;
        }

        .dashboard-page .step7-scenario-metrics {
          margin-top: 11px;
        }

        .dashboard-page .step7-response-scenario-card .scenario-analysis-metric span {
          font-size: 15px;
          font-weight: 900;
        }

        .dashboard-page .step7-response-scenario-card .scenario-analysis-metric strong {
          font-size: 17px;
          font-weight: 900;
        }

        .dashboard-page .step7-scenario-footer {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          margin-top: auto;
          padding-top: 11px;
          border-top: 1px solid #1e293b;
        }

        .dashboard-page .step7-scenario-footer > span {
          color: #64748b;
          font-size: 12px;
          font-weight: 650;
          line-height: 1.35;
        }

        .dashboard-page .step7-scenario-footer .scenario-recalibrate-button {
          width: auto;
          flex: 0 0 auto;
          margin-top: 0;
          padding: 7px 10px;
          font-size: 12px;
          font-weight: 900;
        }

        body.light-theme .dashboard-page .step7-backend-evidence {
          border-color: #dbeafe;
          background: #f8fafc;
        }

        body.light-theme .dashboard-page .step7-backend-evidence strong {
          color: #2563eb;
        }

        body.light-theme .dashboard-page .step7-response-scenario-card {
          border-color: #e2e8f0;
          background:
            linear-gradient(
              145deg,
              #ffffff,
              #f8fafc
            );
        }

        body.light-theme .dashboard-page .step7-response-scenario-card.active {
          border-color: #bfdbfe;
          box-shadow:
            0 10px 26px rgba(15, 23, 42, 0.06);
        }

        body.light-theme .dashboard-page .step7-scenario-number {
          width: 32px;
          height: 32px;
          flex-basis: 32px;
          border-color: #c7d2fe;
          color: #3730a3;
          background: #eef2ff;
          font-size: 14px;
          font-weight: 900;
        }

        body.light-theme .dashboard-page .step7-scenario-card-header h3 {
          color: #0f172a;
          font-size: 18px;
          font-weight: 850;
        }

        body.light-theme .dashboard-page .step7-scenario-card-header p {
          color: #475569;
          font-size: 13px;
          font-weight: 650;
        }

        body.light-theme .dashboard-page .step7-response-scenario-card .scenario-analysis-metric span {
          color: #1e3a5f;
          font-size: 15px;
          font-weight: 900;
        }

        body.light-theme .dashboard-page .step7-response-scenario-card .scenario-analysis-metric strong {
          color: #0f172a;
          font-size: 17px;
          font-weight: 900;
        }

        body.light-theme .dashboard-page .step7-scenario-footer > span {
          color: #475569;
          font-size: 12px;
          font-weight: 700;
        }

        body.light-theme .dashboard-page .step7-scenario-footer .scenario-recalibrate-button {
          font-size: 12px;
          font-weight: 900;
        }

        body.light-theme .dashboard-page .step7-scenario-status {
          border-color: #e2e8f0;
          color: #64748b;
        }

        body.light-theme .dashboard-page .step7-scenario-status.ready {
          border-color: #bbf7d0;
          color: #15803d;
          background: #f0fdf4;
        }

        body.light-theme .dashboard-page .step7-scenario-source {
          border-color: #e2e8f0;
          background: #f8fafc;
        }

        body.light-theme .dashboard-page .step7-scenario-source strong {
          color: #334155;
        }

        body.light-theme .dashboard-page .step7-scenario-source small {
          color: #2563eb;
        }

        body.light-theme .dashboard-page .step7-scenario-footer {
          border-color: #e2e8f0;
        }

        body.light-theme .dashboard-page .step7-scenario-control small {
          color: #64748b;
        }

        @media (max-width: 900px) {
          .dashboard-page .step7-scenario-controls {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }

          .dashboard-page .step7-backend-evidence {
            grid-column: 1 / -1;
          }

          .dashboard-page .step7-response-scenario-grid {
            grid-template-columns: 1fr;
          }
        }

        @media (max-width: 600px) {
          .dashboard-page .step7-scenario-controls {
            grid-template-columns: 1fr;
          }

          .dashboard-page .step7-backend-evidence {
            grid-column: auto;
          }

          .dashboard-page .step7-scenario-source {
            grid-template-columns: 1fr;
          }

          .dashboard-page .step7-scenario-source small {
            white-space: normal;
          }

          .dashboard-page .step7-scenario-footer {
            align-items: flex-start;
            flex-direction: column;
          }

          .dashboard-page .step7-scenario-footer .scenario-recalibrate-button {
            width: 100%;
          }
        }


        /* =========================================================
           STEP 8 — ZONE-WISE RESOURCE FORECAST
           ========================================================= */

        .dashboard-page .zone-resource-forecast-panel {
          position: relative;
          overflow: hidden;
          margin-top: 24px;
          padding: 24px;
          border: 1px solid rgba(56, 189, 248, 0.16);
          border-radius: 16px;
          background:
            radial-gradient(circle at 100% 0%, rgba(56, 189, 248, 0.07), transparent 34%),
            linear-gradient(145deg, rgba(10, 18, 34, 0.98), rgba(7, 13, 27, 0.98));
        }

        .dashboard-page .zone-resource-forecast-header {
          margin-bottom: 16px;
        }

        .dashboard-page .zone-resource-forecast-status {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          padding: 7px 10px;
          border: 1px solid rgba(56, 189, 248, 0.18);
          border-radius: 999px;
          background: rgba(8, 17, 31, 0.58);
          color: #7dd3fc;
          font-size: 12px;
          font-weight: 850;
          letter-spacing: 0.8px;
          white-space: nowrap;
        }

        .dashboard-page .zone-resource-forecast-status::before {
          content: "";
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: #38bdf8;
          box-shadow: 0 0 0 4px rgba(56, 189, 248, 0.08);
        }

        .dashboard-page .zone-resource-forecast-table-wrap {
          overflow-x: auto;
          border: 1px solid #1e293b;
          border-radius: 12px;
          background: rgba(2, 6, 23, 0.36);
        }

        .dashboard-page .zone-resource-forecast-table {
          width: 100%;
          min-width: 980px;
          border-collapse: separate;
          border-spacing: 0;
          table-layout: fixed;
        }

        .dashboard-page .zone-resource-forecast-table th {
          padding: 12px 14px;
          border-bottom: 1px solid #263247;
          background: rgba(15, 23, 42, 0.88);
          color: #64748b;
          font-size: 11px;
          font-weight: 850;
          letter-spacing: 0.85px;
          text-align: right;
          white-space: nowrap;
        }

        .dashboard-page .zone-resource-forecast-table th:first-child,
        .dashboard-page .zone-resource-forecast-table td:first-child {
          width: 16%;
          min-width: 150px;
          text-align: left;
          position: sticky;
          left: 0;
          z-index: 2;
        }

        .dashboard-page .zone-resource-forecast-table th:first-child {
          z-index: 3;
          background: #0f172a;
        }

        .dashboard-page .zone-resource-forecast-table td:first-child {
          background: #0a1222;
        }

        .dashboard-page .zone-resource-forecast-table th:nth-child(2),
        .dashboard-page .zone-resource-forecast-table td:nth-child(2),
        .dashboard-page .zone-resource-forecast-table th:nth-child(3),
        .dashboard-page .zone-resource-forecast-table td:nth-child(3),
        .dashboard-page .zone-resource-forecast-table th:nth-child(4),
        .dashboard-page .zone-resource-forecast-table td:nth-child(4),
        .dashboard-page .zone-resource-forecast-table th:nth-child(5),
        .dashboard-page .zone-resource-forecast-table td:nth-child(5) {
          width: 11%;
        }

        .dashboard-page .zone-resource-forecast-table th:nth-child(6),
        .dashboard-page .zone-resource-forecast-table td:nth-child(6) {
          width: 10%;
          text-align: center;
        }

        .dashboard-page .zone-resource-forecast-table th:nth-child(7),
        .dashboard-page .zone-resource-forecast-table td:nth-child(7) {
          width: 32%;
          min-width: 330px;
        }

        .dashboard-page .zone-resource-forecast-table td {
          padding: 13px 14px;
          border-bottom: 1px solid rgba(30, 41, 59, 0.72);
          color: #cbd5e1;
          font-size: 14px;
          font-weight: 700;
          text-align: right;
          white-space: nowrap;
        }

        .dashboard-page .zone-resource-forecast-table tbody tr:last-child td {
          border-bottom: 0;
        }

        .dashboard-page .zone-resource-forecast-table tbody tr {
          transition: background 160ms ease;
        }

        .dashboard-page .zone-resource-forecast-table tbody tr:hover {
          background: rgba(56, 189, 248, 0.045);
        }

        .dashboard-page .zone-resource-forecast-zone {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          gap: 3px;
          min-width: 0;
        }

        .dashboard-page .zone-resource-forecast-zone strong {
          overflow: hidden;
          max-width: 100%;
          color: #e2e8f0;
          font-size: 14px;
          font-weight: 850;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .dashboard-page .zone-resource-forecast-zone span {
          overflow: hidden;
          max-width: 100%;
          color: #64748b;
          font-size: 11px;
          font-weight: 650;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .dashboard-page .zone-resource-forecast-table tr.forecast-unavailable-row
          .zone-resource-forecast-number {
          color: #64748b;
        }

        .dashboard-page .zone-resource-forecast-table tr.forecast-unavailable-row
          .zone-resource-forecast-confidence {
          color: #64748b;
          border-color: #334155;
        }

        body.light-theme .dashboard-page .zone-resource-forecast-table tr.forecast-unavailable-row
          .zone-resource-forecast-number {
          color: #94a3b8;
        }

        body.light-theme .dashboard-page .zone-resource-forecast-table tr.forecast-unavailable-row
          .zone-resource-forecast-confidence {
          color: #94a3b8;
          border-color: #cbd5e1;
        }

        .dashboard-page .zone-resource-forecast-number {
          color: #e2e8f0 !important;
          font-variant-numeric: tabular-nums;
        }

        .dashboard-page .zone-resource-forecast-confidence {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-width: 58px;
          padding: 5px 8px;
          border: 1px solid rgba(56, 189, 248, 0.2);
          border-radius: 999px;
          background: rgba(56, 189, 248, 0.08);
          color: #7dd3fc;
          font-size: 12px;
          font-weight: 850;
          font-variant-numeric: tabular-nums;
        }

        .dashboard-page .zone-resource-forecast-range {
          display: grid;
          grid-template-columns: repeat(2, minmax(145px, 1fr));
          gap: 5px 12px;
          width: 100%;
          min-width: 0;
          color: #dbeafe;
          font-size: 12px;
          line-height: 1.35;
          font-weight: 700;
          white-space: nowrap;
        }

        .dashboard-page .zone-resource-forecast-range span {
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .dashboard-page .zone-resource-forecast-range strong {
          font-weight: 850;
        }

        body.light-theme .dashboard-page .zone-resource-forecast-table-wrap,
        html.light-theme .dashboard-page .zone-resource-forecast-table-wrap {
          border-color: #cbd5e1;
          background: #ffffff;
        }

        body.light-theme .dashboard-page .zone-resource-forecast-table th,
        html.light-theme .dashboard-page .zone-resource-forecast-table th {
          border-bottom-color: #e2e8f0;
          background: #f8fafc;
          color: #475569;
        }

        body.light-theme .dashboard-page .zone-resource-forecast-table th:first-child,
        html.light-theme .dashboard-page .zone-resource-forecast-table th:first-child {
          background: #f1f5f9;
        }

        body.light-theme .dashboard-page .zone-resource-forecast-table td,
        html.light-theme .dashboard-page .zone-resource-forecast-table td {
          border-bottom-color: #e2e8f0;
          color: #334155;
        }

        body.light-theme .dashboard-page .zone-resource-forecast-table td:first-child,
        html.light-theme .dashboard-page .zone-resource-forecast-table td:first-child {
          background: #ffffff;
        }

        body.light-theme .dashboard-page .zone-resource-forecast-table tbody tr:hover,
        html.light-theme .dashboard-page .zone-resource-forecast-table tbody tr:hover {
          background: #f8fafc;
        }

        body.light-theme .dashboard-page .zone-resource-forecast-number,
        html.light-theme .dashboard-page .zone-resource-forecast-number {
          color: #1e293b !important;
        }

        body.light-theme .dashboard-page .zone-resource-forecast-zone strong,
        html.light-theme .dashboard-page .zone-resource-forecast-zone strong {
          color: #0f172a;
        }

        body.light-theme .dashboard-page .zone-resource-forecast-zone span,
        html.light-theme .dashboard-page .zone-resource-forecast-zone span {
          color: #64748b;
        }

        body.light-theme .dashboard-page .zone-resource-forecast-confidence,
        html.light-theme .dashboard-page .zone-resource-forecast-confidence {
          border-color: #bae6fd;
          background: #f0f9ff;
          color: #0369a1;
        }

        body.light-theme .dashboard-page .zone-resource-forecast-range,
        html.light-theme .dashboard-page .zone-resource-forecast-range {
          color: #334155;
        }

        .dashboard-page .zone-resource-forecast-loading {
          padding: 22px;
          color: #64748b;
          font-size: 13px;
          text-align: center;
        }

        .dashboard-page .zone-resource-forecast-error {
          margin-top: 10px;
          color: #f59e0b;
          font-size: 12px;
          font-weight: 700;
        }


        @media (max-width: 900px) {
          .dashboard-page .zone-resource-forecast-panel {
            padding: 18px;
          }

          .dashboard-page .zone-resource-forecast-header {
            align-items: flex-start;
            gap: 12px;
          }

          .dashboard-page .zone-resource-forecast-table-wrap {
            overflow-x: auto;
            -webkit-overflow-scrolling: touch;
          }

          .dashboard-page .zone-resource-forecast-table {
            min-width: 980px;
          }
        }

        @media (max-width: 560px) {
          .dashboard-page .zone-resource-forecast-panel {
            padding: 14px;
          }

          .dashboard-page .zone-resource-forecast-header {
            flex-direction: column;
          }

          .dashboard-page .zone-resource-forecast-status {
            align-self: flex-start;
          }

          .dashboard-page .zone-resource-forecast-table th,
          .dashboard-page .zone-resource-forecast-table td {
            padding: 11px 12px;
          }
        }

        /* TEAM DEPLOYMENT — CLEAN FINAL LAYOUT */
        .dashboard-page .team-deployment-overview {
          grid-template-columns: minmax(0, 1.25fr) minmax(0, 0.95fr) !important;
          gap: 10px !important;
          min-width: 0 !important;
        }

        .dashboard-page .team-readiness-card { min-width: 0 !important; min-height: 220px !important; padding: 18px !important; box-sizing: border-box; }
        .dashboard-page .team-readiness-top { gap: 14px !important; }
        .dashboard-page .team-force-number { gap: 7px !important; flex-wrap: nowrap; }
        .dashboard-page .team-force-number strong { font-size: 40px !important; line-height: 1 !important; }
        .dashboard-page .team-force-number span { font-size: 14px !important; font-weight: 600 !important; white-space: nowrap !important; }
        .dashboard-page .team-readiness-top p { margin-top: 8px !important; font-size: 14px !important; line-height: 1.4 !important; }

        .dashboard-page .team-readiness-ring { width: 112px !important; height: 112px !important; flex: 0 0 112px !important; box-shadow: 0 0 0 5px rgba(129, 140, 248, 0.08), 0 8px 24px rgba(79, 70, 229, 0.16) !important; }
        .dashboard-page .team-readiness-ring > div { width: 84px !important; height: 84px !important; }
        .dashboard-page .team-readiness-ring strong { font-size: 28px !important; font-weight: 900 !important; }
        .dashboard-page .team-readiness-ring span { margin-top: 4px !important; font-size: 11px !important; font-weight: 900 !important; letter-spacing: 1px !important; }
        .dashboard-page .team-readiness-status { margin-top: 18px !important; }
        .dashboard-page .team-readiness-track { height: 8px !important; margin-top: 10px !important; }

        .dashboard-page .team-status-panel { min-width: 0 !important; padding: 16px !important; box-sizing: border-box; }
        .dashboard-page .team-status-heading { margin-bottom: 12px !important; }
        .dashboard-page .team-status-heading span { font-size: 11px !important; line-height: 1.25 !important; }
        .dashboard-page .team-status-heading strong { font-size: 12px !important; white-space: nowrap; }
        .dashboard-page .team-status-stack { gap: 14px !important; }
        .dashboard-page .team-status-row { grid-template-columns: 82px minmax(45px, 1fr) 28px !important; gap: 8px !important; min-width: 0; }
        .dashboard-page .team-status-name strong { font-size: 12px !important; white-space: nowrap; }
        .dashboard-page .team-status-bar { min-width: 0; height: 8px !important; }
        .dashboard-page .team-status-value { font-size: 14px !important; text-align: right; }
        .dashboard-page .team-status-percent { display: none !important; }

        .dashboard-page .team-deployment-summary { display: grid !important; grid-template-columns: repeat(2, minmax(0, 1fr)) !important; grid-template-rows: repeat(2, auto); gap: 8px !important; margin-top: 10px !important; min-width: 0; }
        .dashboard-page .team-summary-card { min-width: 0 !important; min-height: 86px !important; padding: 12px 14px !important; box-sizing: border-box; overflow: hidden; }
        .dashboard-page .team-summary-card span { font-size: 11px !important; line-height: 1.25 !important; letter-spacing: 1px !important; }
        .dashboard-page .team-summary-card strong { margin-top: 5px !important; font-size: 23px !important; line-height: 1.05 !important; }
        .dashboard-page .team-summary-card small { margin-top: 4px !important; font-size: 11px !important; line-height: 1.25 !important; }

        body.light-theme .dashboard-page .team-readiness-card, html.light-theme .dashboard-page .team-readiness-card { background: #ffffff !important; color: #0f172a !important; border-color: #dbe3ef !important; }
        body.light-theme .dashboard-page .team-card-label, html.light-theme .dashboard-page .team-card-label { color: #64748b !important; }
        body.light-theme .dashboard-page .team-force-number strong, html.light-theme .dashboard-page .team-force-number strong { color: #0f172a !important; }
        body.light-theme .dashboard-page .team-force-number span, html.light-theme .dashboard-page .team-force-number span { color: #475569 !important; }
        body.light-theme .dashboard-page .team-readiness-top p, html.light-theme .dashboard-page .team-readiness-top p { color: #475569 !important; }
        body.light-theme .dashboard-page .team-readiness-ring > div, html.light-theme .dashboard-page .team-readiness-ring > div { background: #ffffff !important; box-shadow: inset 0 0 0 1px #e2e8f0 !important; }
        body.light-theme .dashboard-page .team-readiness-ring strong, html.light-theme .dashboard-page .team-readiness-ring strong { color: #0f172a !important; }
        body.light-theme .dashboard-page .team-readiness-ring span, html.light-theme .dashboard-page .team-readiness-ring span { color: #475569 !important; }
        body.light-theme .dashboard-page .team-readiness-status strong, html.light-theme .dashboard-page .team-readiness-status strong { color: #0f172a !important; }
        body.light-theme .dashboard-page .team-status-panel, html.light-theme .dashboard-page .team-status-panel { background: #ffffff !important; border-color: #dbe3ef !important; }
        body.light-theme .dashboard-page .team-status-name strong, html.light-theme .dashboard-page .team-status-name strong { color: #334155 !important; }
        body.light-theme .dashboard-page .team-status-value, html.light-theme .dashboard-page .team-status-value { color: #0f172a !important; }
        body.light-theme .dashboard-page .team-status-bar, html.light-theme .dashboard-page .team-status-bar { background: #e2e8f0 !important; }
        body.light-theme .dashboard-page .team-summary-card, html.light-theme .dashboard-page .team-summary-card { background: #ffffff !important; border-color: #dbe3ef !important; }
        body.light-theme .dashboard-page .team-summary-card strong, html.light-theme .dashboard-page .team-summary-card strong { color: #0f172a !important; }
        body.light-theme .dashboard-page .team-summary-card small, html.light-theme .dashboard-page .team-summary-card small { color: #64748b !important; }
        /* Light theme: Deployment Attention must match the other clean white summary cards. */
        body.light-theme .dashboard-page .team-summary-card.attention,
        html.light-theme .dashboard-page .team-summary-card.attention {
          background: #ffffff !important;
          border-color: #dbe3ef !important;
          box-shadow: none !important;
        }

        body.light-theme .dashboard-page .team-summary-card.attention span,
        html.light-theme .dashboard-page .team-summary-card.attention span {
          color: #64748b !important;
        }

        body.light-theme .dashboard-page .team-summary-card.attention strong,
        html.light-theme .dashboard-page .team-summary-card.attention strong {
          color: #0f172a !important;
        }

        body.light-theme .dashboard-page .team-summary-card.attention small,
        html.light-theme .dashboard-page .team-summary-card.attention small {
          color: #64748b !important;
        }

        @media (max-width: 1100px) {
          .dashboard-page .team-deployment-overview { grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr) !important; }
        }
        @media (max-width: 900px) {
          .dashboard-page .team-deployment-overview { grid-template-columns: 1fr !important; }
          .dashboard-page .team-deployment-summary { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
        }
        @media (max-width: 560px) {
          .dashboard-page .team-readiness-top { align-items: flex-start; flex-direction: column; }
          .dashboard-page .team-status-row { grid-template-columns: 75px minmax(40px, 1fr) 28px !important; gap: 6px !important; }
          .dashboard-page .team-deployment-summary { grid-template-columns: 1fr !important; }
        }

        /* FINAL READABILITY PASS */
        .dashboard-page {
          -webkit-font-smoothing: antialiased;
          text-rendering: optimizeLegibility;
        }

        .dashboard-page .panel-label,
        .dashboard-page .eyebrow,
        .dashboard-page .section-label {
          line-height: 1.35;
        }

        .dashboard-page .panel-header h2,
        .dashboard-page .section-header h2 {
          line-height: 1.25;
        }

        .dashboard-page table th,
        .dashboard-page table td {
          line-height: 1.4;
        }

        .dashboard-page button,
        .dashboard-page input,
        .dashboard-page select {
          font-family: inherit;
        }

        /* =========================================================
           FINAL COMMAND-CENTER UI POLISH
           Typography, spacing, interactions and theme parity
           ========================================================= */

        .dashboard-page {
          --dash-text: #0f172a;
          --dash-muted: #64748b;
          --dash-border: #dbe3ef;
          --dash-surface: #ffffff;
          --dash-surface-soft: #f8fafc;
          --dash-blue: #2563eb;
          font-size: 14px;
          letter-spacing: -0.005em;
        }

        .dashboard-page .dashboard-heading {
          margin-bottom: 22px;
        }

        .dashboard-page .dashboard-heading h1 {
          margin: 4px 0 0;
          font-size: clamp(30px, 3vw, 38px);
          line-height: 1.08;
          letter-spacing: -0.035em;
          font-weight: 850;
        }

        .dashboard-page .dashboard-heading p {
          margin-top: 8px;
          font-size: 15px;
          line-height: 1.5;
          color: var(--dash-muted);
        }

        .dashboard-page .eyebrow {
          font-size: 11px;
          font-weight: 850;
          letter-spacing: 1.25px;
        }

        .dashboard-heading-actions {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .dashboard-sync-meta {
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          gap: 4px;
        }

        .dashboard-sync-meta > small {
          color: #64748b;
          font-size: 11px;
          font-weight: 650;
          white-space: nowrap;
        }

        .dashboard-refresh-button {
          min-height: 40px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          padding: 0 14px;
          border: 1px solid #bfdbfe;
          border-radius: 10px;
          background: #eff6ff;
          color: #1d4ed8;
          font-size: 13px;
          font-weight: 800;
          cursor: pointer;
          transition: transform .18s ease, box-shadow .18s ease, background .18s ease, border-color .18s ease;
        }

        .dashboard-refresh-button svg {
          color: #0284c7;
          stroke: currentColor;
          flex: 0 0 auto;
        }

        .dashboard-refresh-button:hover:not(:disabled) {
          transform: translateY(-1px);
          background: #dbeafe;
          border-color: #93c5fd;
          box-shadow: 0 8px 18px rgba(37, 99, 235, .12);
        }

        .dashboard-refresh-button:hover:not(:disabled) svg {
          color: #0369a1;
        }

        .dashboard-refresh-button:active:not(:disabled) {
          transform: translateY(0);
        }

        .dashboard-refresh-button:disabled {
          opacity: .72;
          cursor: wait;
        }

        .dashboard-refresh-button.is-refreshing svg {
          animation: dashboardRefreshSpin .85s linear infinite;
        }

        @keyframes dashboardRefreshSpin {
          to { transform: rotate(360deg); }
        }

        .dashboard-page .dashboard-kpis {
          gap: 14px;
          margin-bottom: 18px;
        }

        .dashboard-page .dashboard-kpis > * {
          min-width: 0;
          transition: transform .18s ease, box-shadow .18s ease, border-color .18s ease;
        }

        .dashboard-page .dashboard-kpis > *:hover {
          transform: translateY(-2px);
          box-shadow: 0 12px 28px rgba(15, 23, 42, .10);
        }

        .dashboard-page .dashboard-panel {
          border-radius: 16px;
          transition: border-color .18s ease, box-shadow .18s ease;
        }

        .dashboard-page .dashboard-panel:hover {
          border-color: rgba(37, 99, 235, .18);
        }

        .dashboard-page .panel-header h2,
        .dashboard-page .demand-intelligence-header h2,
        .dashboard-page .scenario-analysis-header h2 {
          font-size: 21px;
          line-height: 1.2;
          letter-spacing: -0.02em;
          font-weight: 850;
        }

        /* AI INTELLIGENCE — tighter header and larger title */
        .dashboard-page .demand-intelligence-panel .panel-label {
          font-size: 12px !important;
          letter-spacing: 1.25px;
        }

        .dashboard-page .demand-intelligence-header h2 {
          font-size: 28px !important;
          line-height: 1.12 !important;
          font-weight: 900 !important;
          letter-spacing: -0.03em !important;
        }

        .dashboard-page .demand-intelligence-header p {
          margin-top: 7px;
          font-size: 16px !important;
          line-height: 1.5;
        }

        .dashboard-page .demand-intelligence-live {
          min-height: 34px;
          padding: 7px 13px;
          font-size: 12px;
          font-weight: 850;
          letter-spacing: 0.8px;
        }

        .dashboard-page .demand-zone-selector-copy span {
          font-size: 17px !important;
          letter-spacing: 1px;
        }

        .dashboard-page .demand-zone-selector-copy strong {
          font-size: 14.5px !important;
          line-height: 1.45;
        }

        .dashboard-page .demand-zone-selector {
          min-height: 42px;
          font-size: 15px !important;
        }

        .dashboard-page .demand-selected-zone-context strong {
          font-size: 18px !important;
          font-weight: 850;
        }

        .dashboard-page .demand-selected-zone-context span {
          font-size: 16px !important;
          letter-spacing: 0.9px;
        }

        .dashboard-page .demand-selected-zone-metrics span {
          font-size: 11.5px !important;
          letter-spacing: 0.7px;
        }

        .dashboard-page .demand-selected-zone-metrics strong {
          font-size: 17px !important;
          font-weight: 850;
        }

        .dashboard-page .demand-selected-zone-footer {
          font-size: 12.5px !important;
        }

        .dashboard-page .ai-panel .panel-header {
          margin-bottom: 8px !important;
          align-items: flex-start;
        }

        .dashboard-page .ai-panel .panel-header .panel-label {
          font-size: 11px !important;
          line-height: 1.2 !important;
          margin-bottom: 2px !important;
        }

        .dashboard-page .ai-panel .panel-header h2 {
          margin: 0 !important;
          font-size: 27px !important;
          line-height: 1.08 !important;
          letter-spacing: -0.035em !important;
          font-weight: 900 !important;
        }

        .dashboard-page .ai-panel .ai-badge {
          margin-top: 0;
        }

        .dashboard-page .ai-panel {
          display: flex;
          flex-direction: column;
          min-height: 100%;
        }

        .dashboard-page .ai-panel .ai-risk-intelligence {
          flex: 1;
          display: flex;
          flex-direction: column;
        }

        .dashboard-page .ai-operational-impact {
          flex: 1;
          min-height: 220px;
          margin-top: 14px;
          padding: 16px;
          border: 1px solid rgba(124, 58, 237, 0.20);
          border-radius: 13px;
          background: linear-gradient(145deg, rgba(124, 58, 237, 0.055), rgba(59, 130, 246, 0.025));
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          gap: 16px;
        }

        .dashboard-page .ai-operational-impact-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }

        .dashboard-page .ai-operational-impact-header span,
        .dashboard-page .ai-response-priority-row > span {
          display: block;
          color: #7c3aed;
          font-size: 9px;
          font-weight: 900;
          letter-spacing: 1px;
        }

        .dashboard-page .ai-operational-impact-header strong {
          display: block;
          margin-top: 4px;
          color: #0f172a;
          font-size: 15px;
          font-weight: 850;
        }

        .dashboard-page .ai-operational-impact-header em {
          flex-shrink: 0;
          padding: 6px 9px;
          border: 1px solid rgba(239, 68, 68, 0.34);
          border-radius: 7px;
          color: #dc2626;
          background: rgba(239, 68, 68, 0.11);
          box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.28);
          font-size: 9px;
          font-style: normal;
          font-weight: 900;
          letter-spacing: .55px;
          white-space: nowrap;
        }

        .dashboard-page .ai-operational-impact-header em.medium {
          color: #ea580c;
          border-color: rgba(249, 115, 22, 0.25);
          background: rgba(249, 115, 22, 0.07);
        }

        .dashboard-page .ai-operational-impact-header em.low {
          color: #16a34a;
          border-color: rgba(34, 197, 94, 0.25);
          background: rgba(34, 197, 94, 0.07);
        }

        .dashboard-page .ai-operational-impact-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 9px;
          flex: 1;
        }

        .dashboard-page .ai-operational-impact-card {
          min-width: 0;
          padding: 12px;
          border: 1px solid rgba(148, 163, 184, 0.22);
          border-radius: 10px;
          background: rgba(255, 255, 255, 0.62);
          display: flex;
          flex-direction: column;
          justify-content: center;
        }

        .dashboard-page .ai-operational-impact-card span {
          color: #64748b;
          font-size: 8.5px;
          font-weight: 850;
          letter-spacing: .65px;
        }

        .dashboard-page .ai-operational-impact-card strong {
          margin-top: 7px;
          color: #0f172a;
          font-size: 17px;
          line-height: 1.05;
          font-weight: 900;
        }

        .dashboard-page .ai-operational-impact-card strong.alert {
          color: #dc2626;
        }

        .dashboard-page .ai-operational-impact-card strong.ready {
          color: #16a34a;
        }

        .dashboard-page .ai-operational-impact-card small {
          margin-top: 6px;
          color: #64748b;
          font-size: 10px;
          line-height: 1.35;
        }

        .dashboard-page .ai-response-priority-row {
          display: grid;
          grid-template-columns: 88px minmax(0, 1fr);
          align-items: center;
          gap: 10px;
          padding-top: 12px;
          border-top: 1px solid rgba(148, 163, 184, 0.20);
        }

        .dashboard-page .ai-response-priority-row > div {
          min-width: 0;
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 7px;
        }

        .dashboard-page .ai-response-priority-row b {
          min-width: 0;
          padding: 6px 5px;
          border: 1px solid rgba(37, 99, 235, 0.16);
          border-radius: 6px;
          color: #2563eb;
          background: rgba(37, 99, 235, 0.05);
          font-size: 8.5px;
          line-height: 1.2;
          font-weight: 800;
          text-align: center;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        body.light-theme .dashboard-page .ai-operational-impact {
          border-color: #ddd6fe;
          background: linear-gradient(145deg, #faf5ff, #f8fbff);
        }

        body.light-theme .dashboard-page .ai-operational-impact-header strong {
          color: #0f172a;
        }

        body.light-theme .dashboard-page .ai-operational-impact-header em.high {
          color: #dc2626;
          border-color: #fca5a5;
          background: #fff1f2;
        }

        body.light-theme .dashboard-page .ai-operational-impact-card {
          border-color: #e2e8f0;
          background: rgba(255, 255, 255, 0.82);
        }

        @media (max-width: 900px) {
          /* FINAL LIVE ZONE STATUS — show all 9 operational zones without wasting space */
          .dashboard-page .map-live-zone-status {
            padding-bottom: 12px !important;
          }

          .dashboard-page .map-live-zone-status-header span:first-child {
            font-size: 17px !important;
            line-height: 1.15 !important;
            letter-spacing: 1px !important;
          }

          .dashboard-page .map-live-zone-status-header strong {
            font-size: 15px !important;
            line-height: 1.2 !important;
          }

          .dashboard-page .map-live-zone-grid {
            grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
            gap: 8px !important;
          }

          .dashboard-page .map-live-zone-chip {
            min-height: 76px !important;
            padding: 11px 12px !important;
          }

          .dashboard-page .map-live-zone-chip-top > span {
            font-size: 13px !important;
            font-weight: 800 !important;
          }

          .dashboard-page .map-live-zone-chip-top > strong {
            font-size: 18px !important;
            font-weight: 900 !important;
          }

          .dashboard-page .map-live-zone-chip-bottom {
            margin-top: 12px !important;
            font-size: 11px !important;
          }

          .dashboard-page .map-live-zone-chip-bottom em {
            font-size: 11px !important;
            font-weight: 850 !important;
          }

          .dashboard-page .map-live-zone-monitoring-summary {
            margin-top: 12px !important;
            padding-top: 12px !important;
            border-top: 1px solid rgba(71, 105, 155, 0.14) !important;
          }

          .dashboard-page .map-live-zone-summary-heading {
            display: flex !important;
            align-items: baseline !important;
            justify-content: space-between !important;
            gap: 12px !important;
            margin-bottom: 9px !important;
          }

          .dashboard-page .map-live-zone-summary-heading span {
            color: #0f172a !important;
            font-size: 11px !important;
            font-weight: 900 !important;
            letter-spacing: 1px !important;
          }

          .dashboard-page .map-live-zone-summary-heading small {
            color: #64748b !important;
            font-size: 10px !important;
            font-weight: 700 !important;
          }

          .dashboard-page .map-live-zone-summary-stats {
            display: grid !important;
            grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
            gap: 8px !important;
          }

          .dashboard-page .map-live-zone-summary-stat {
            min-width: 0 !important;
            min-height: 54px !important;
            padding: 8px 10px !important;
            border: 1px solid rgba(71, 105, 155, 0.16) !important;
            border-radius: 9px !important;
            background: rgba(255, 255, 255, 0.82) !important;
            display: flex !important;
            flex-direction: column !important;
            justify-content: center !important;
            gap: 2px !important;
          }

          .dashboard-page .map-live-zone-summary-stat strong {
            color: #0f172a !important;
            font-size: 18px !important;
            line-height: 1 !important;
            font-weight: 900 !important;
          }

          .dashboard-page .map-live-zone-summary-stat span {
            color: #64748b !important;
            font-size: 8px !important;
            line-height: 1.15 !important;
            font-weight: 850 !important;
            letter-spacing: .55px !important;
            white-space: nowrap !important;
          }

          .dashboard-page .map-live-zone-summary-stat.high strong,
          .dashboard-page .map-live-zone-summary-stat.high span {
            color: #ef4444 !important;
          }

          .dashboard-page .map-live-zone-summary-stat.medium strong,
          .dashboard-page .map-live-zone-summary-stat.medium span {
            color: #f97316 !important;
          }

          .dashboard-page .map-live-zone-summary-stat.low strong,
          .dashboard-page .map-live-zone-summary-stat.low span {
            color: #16a34a !important;
          }

          body.dark-theme .dashboard-page .map-live-zone-summary-heading span,
          body.dark-mode .dashboard-page .map-live-zone-summary-heading span,
          html.dark-theme .dashboard-page .map-live-zone-summary-heading span {
            color: #f8fafc !important;
          }

          body.dark-theme .dashboard-page .map-live-zone-summary-heading small,
          body.dark-mode .dashboard-page .map-live-zone-summary-heading small,
          html.dark-theme .dashboard-page .map-live-zone-summary-heading small {
            color: #94a3b8 !important;
          }

          body.dark-theme .dashboard-page .map-live-zone-summary-stat,
          body.dark-mode .dashboard-page .map-live-zone-summary-stat,
          html.dark-theme .dashboard-page .map-live-zone-summary-stat {
            background: rgba(15, 23, 42, 0.72) !important;
            border-color: rgba(148, 163, 184, 0.18) !important;
          }

          body.dark-theme .dashboard-page .map-live-zone-summary-stat.total strong,
          body.dark-mode .dashboard-page .map-live-zone-summary-stat.total strong,
          html.dark-theme .dashboard-page .map-live-zone-summary-stat.total strong {
            color: #f8fafc !important;
          }

          body.dark-theme .dashboard-page .map-live-zone-summary-stat.total span,
          body.dark-mode .dashboard-page .map-live-zone-summary-stat.total span,
          html.dark-theme .dashboard-page .map-live-zone-summary-stat.total span {
            color: #94a3b8 !important;
          }

          html.dark-theme .dashboard-page .map-live-zone-monitoring-summary > strong,
          body.dark-theme .dashboard-page .map-live-zone-monitoring-summary > strong,
          body.dark-mode .dashboard-page .map-live-zone-monitoring-summary > strong {
            color: #e2e8f0 !important;
          }

          @media (max-width: 900px) {
            .dashboard-page .map-live-zone-grid {
              grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
            }
          }

          @media (max-width: 560px) {
            .dashboard-page .map-live-zone-grid {
              grid-template-columns: 1fr !important;
            }

            .dashboard-page .map-live-zone-monitoring-summary {
              justify-content: flex-start !important;
              flex-wrap: wrap !important;
              gap: 8px 12px !important;
            }
          }

          .dashboard-page .ai-operational-impact-grid {
            grid-template-columns: 1fr;
          }

          .dashboard-page .ai-response-priority-row {
            grid-template-columns: 1fr;
            align-items: stretch;
          }

          .dashboard-page .ai-response-priority-row > div {
            grid-template-columns: repeat(3, minmax(0, 1fr));
          }

          .dashboard-page .ai-operational-impact {
            min-height: auto;
          }
        }


        .dashboard-page .panel-header p,
        .dashboard-page .demand-intelligence-header p,
        .dashboard-page .scenario-analysis-header p {
          font-size: 13.5px;
          line-height: 1.5;
        }

        .dashboard-page .panel-label {
          font-size: 10.5px;
          font-weight: 850;
          letter-spacing: 1.15px;
        }

        .dashboard-command-strip {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 18px;
          margin: 0 0 18px;
          padding: 13px 15px;
          border: 1px solid #dbe3ef;
          border-radius: 14px;
          background: linear-gradient(135deg, #ffffff, #f8fbff);
          box-shadow: 0 7px 22px rgba(15, 23, 42, .055);
        }

        .dashboard-command-context {
          min-width: 0;
          display: flex;
          align-items: center;
          gap: 10px;
          flex-wrap: wrap;
        }

        .dashboard-command-kicker {
          color: #2563eb;
          font-size: 10px;
          font-weight: 900;
          letter-spacing: 1px;
        }

        .dashboard-command-context strong {
          color: #0f172a;
          font-size: 14px;
          font-weight: 850;
        }

        .dashboard-command-context > span:last-child {
          color: #64748b;
          font-size: 12px;
          font-weight: 650;
        }

        .dashboard-command-actions {
          display: flex;
          align-items: center;
          gap: 7px;
          flex-shrink: 0;
        }

        .dashboard-command-button {
          min-height: 34px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          padding: 0 11px;
          border: 1px solid #d5dfed;
          border-radius: 8px;
          background: #ffffff;
          color: #334155;
          text-decoration: none;
          font-size: 11.5px;
          font-weight: 800;
          cursor: pointer;
          transition: all .18s ease;
        }

        .dashboard-command-button:hover {
          border-color: #93c5fd;
          color: #1d4ed8;
          background: #eff6ff;
          transform: translateY(-1px);
        }

        .dashboard-command-button.primary {
          border-color: #2563eb;
          background: #2563eb;
          color: #ffffff;
        }

        .dashboard-command-button.primary:hover {
          background: #1d4ed8;
          color: #ffffff;
          box-shadow: 0 7px 16px rgba(37, 99, 235, .18);
        }

        /* LIGHT THEME — keep clicked/focused command buttons light.
           Prevent browser/global focus styles from applying a dark background. */
        body.light-theme .dashboard-page .dashboard-command-button:not(.primary):focus,
        html.light-theme .dashboard-page .dashboard-command-button:not(.primary):focus,
        body.light-mode .dashboard-page .dashboard-command-button:not(.primary):focus,
        html.light-mode .dashboard-page .dashboard-command-button:not(.primary):focus,
        body.light-theme .dashboard-page .dashboard-command-button:not(.primary):active,
        html.light-theme .dashboard-page .dashboard-command-button:not(.primary):active,
        body.light-mode .dashboard-page .dashboard-command-button:not(.primary):active,
        html.light-mode .dashboard-page .dashboard-command-button:not(.primary):active {
          border-color: #93c5fd !important;
          background: #ffffff !important;
          color: #334155 !important;
          box-shadow: 0 0 0 3px rgba(59, 130, 246, .10);
          outline: none;
        }

        body.light-theme .dashboard-page .dashboard-command-button:not(.primary):focus-visible,
        html.light-theme .dashboard-page .dashboard-command-button:not(.primary):focus-visible,
        body.light-mode .dashboard-page .dashboard-command-button:not(.primary):focus-visible,
        html.light-mode .dashboard-page .dashboard-command-button:not(.primary):focus-visible {
          border-color: #60a5fa !important;
          background: #eff6ff !important;
          color: #1d4ed8 !important;
          box-shadow: 0 0 0 3px rgba(59, 130, 246, .14);
          outline: none;
        }

        /* LIGHT THEME — Demand Intelligence uses the same neutral button style. */
        body.light-theme .dashboard-page .dashboard-command-button.primary,
        html.light-theme .dashboard-page .dashboard-command-button.primary,
        body.light-mode .dashboard-page .dashboard-command-button.primary,
        html.light-mode .dashboard-page .dashboard-command-button.primary {
          border-color: #d5dfed !important;
          background: #ffffff !important;
          color: #334155 !important;
          box-shadow: none;
        }

        body.light-theme .dashboard-page .dashboard-command-button.primary:hover,
        html.light-theme .dashboard-page .dashboard-command-button.primary:hover,
        body.light-mode .dashboard-page .dashboard-command-button.primary:hover,
        html.light-mode .dashboard-page .dashboard-command-button.primary:hover {
          border-color: #93c5fd !important;
          background: #eff6ff !important;
          color: #1d4ed8 !important;
          box-shadow: 0 7px 16px rgba(37, 99, 235, .10);
        }

        body.light-theme .dashboard-page .dashboard-command-button.primary:focus,
        html.light-theme .dashboard-page .dashboard-command-button.primary:focus,
        body.light-mode .dashboard-page .dashboard-command-button.primary:focus,
        html.light-mode .dashboard-page .dashboard-command-button.primary:focus,
        body.light-theme .dashboard-page .dashboard-command-button.primary:active,
        html.light-theme .dashboard-page .dashboard-command-button.primary:active,
        body.light-mode .dashboard-page .dashboard-command-button.primary:active,
        html.light-mode .dashboard-page .dashboard-command-button.primary:active {
          border-color: #93c5fd !important;
          background: #ffffff !important;
          color: #334155 !important;
          box-shadow: 0 0 0 3px rgba(59, 130, 246, .10);
          outline: none;
        }

        body.light-theme .dashboard-page .dashboard-command-button.primary:focus-visible,
        html.light-theme .dashboard-page .dashboard-command-button.primary:focus-visible,
        body.light-mode .dashboard-page .dashboard-command-button.primary:focus-visible,
        html.light-mode .dashboard-page .dashboard-command-button.primary:focus-visible {
          border-color: #60a5fa !important;
          background: #eff6ff !important;
          color: #1d4ed8 !important;
          box-shadow: 0 0 0 3px rgba(59, 130, 246, .14);
          outline: none;
        }

        .dashboard-page .map-preview-container {
          height: 400px !important;
          border-radius: 14px !important;
        }

        .dashboard-page .map-operation-metric strong {
          font-size: 24px;
          line-height: 1;
        }

        .dashboard-page .map-operation-metric span {
          font-size: 10px;
          letter-spacing: .9px;
          font-weight: 850;
        }

        .dashboard-page .map-operation-metric small {
          font-size: 11px;
        }

        .dashboard-page .ai-zone-score-card,
        .dashboard-page .map-live-zone-chip,
        .dashboard-page .ai-recommendation-item {
          cursor: pointer;
          transition: transform .18s ease, border-color .18s ease, box-shadow .18s ease, background .18s ease;
        }

        .dashboard-page .ai-zone-score-card:hover,
        .dashboard-page .map-live-zone-chip:hover,
        .dashboard-page .ai-recommendation-item:hover {
          transform: translateY(-1px);
          box-shadow: 0 7px 18px rgba(15, 23, 42, .10);
        }

        .dashboard-page .ai-zone-score-card.selected {
          box-shadow: 0 0 0 2px rgba(37, 99, 235, .20), 0 9px 22px rgba(37, 99, 235, .10);
        }

        .dashboard-page .demand-intelligence-panel,
        .dashboard-page .demand-recalibration-panel,
        .dashboard-page .vulnerability-impact-panel,
        .dashboard-page .scenario-analysis-panel,
        .dashboard-page .zone-resource-forecast-panel,
        .dashboard-page .allocation-intelligence-panel,
        .dashboard-page .disaster-distribution-panel,
        .dashboard-page .ai-recommendations-panel {
          scroll-margin-top: 18px;
        }

        .dashboard-page table th {
          font-size: 10px;
          font-weight: 900;
          letter-spacing: .75px;
        }

        .dashboard-page table td {
          font-size: 13px;
        }

        .dashboard-page .zone-resource-forecast-table tbody tr {
          transition: background .16s ease;
        }

        .dashboard-page .zone-resource-forecast-table tbody tr:hover {
          background: rgba(37, 99, 235, .035);
        }

        .dashboard-page .resource-row {
          transition: transform .16s ease, background .16s ease;
          border-radius: 9px;
          padding: 8px 6px;
        }

        .dashboard-page .resource-row:hover {
          transform: translateX(2px);
          background: rgba(37, 99, 235, .035);
        }

        .dashboard-page .priority-row,
        .dashboard-page .recent-alert-row {
          transition: transform .16s ease, background .16s ease, border-color .16s ease;
        }

        .dashboard-page .priority-row:hover,
        .dashboard-page .recent-alert-row:hover {
          transform: translateX(2px);
        }

        .dashboard-page button:focus-visible,
        .dashboard-page a:focus-visible,
        .dashboard-page select:focus-visible,
        .dashboard-page input:focus-visible {
          outline: 3px solid rgba(37, 99, 235, .22);
          outline-offset: 2px;
        }

        /* Dark theme */
        body.dark-theme .dashboard-page,
        html.dark-theme .dashboard-page,
        body.dark-mode .dashboard-page,
        html.dark-mode .dashboard-page {
          --dash-text: #f8fafc;
          --dash-muted: #94a3b8;
          --dash-border: #243247;
          --dash-surface: #0f172a;
          --dash-surface-soft: #111c2e;
          --dash-blue: #60a5fa;
        }

        body.dark-theme .dashboard-sync-meta > small,
        html.dark-theme .dashboard-sync-meta > small,
        body.dark-mode .dashboard-sync-meta > small,
        html.dark-mode .dashboard-sync-meta > small {
          color: #94a3b8;
        }

        body.dark-theme .dashboard-refresh-button,
        html.dark-theme .dashboard-refresh-button,
        body.dark-mode .dashboard-refresh-button,
        html.dark-mode .dashboard-refresh-button {
          border-color: rgba(96, 165, 250, .30);
          background: rgba(37, 99, 235, .12);
          color: #93c5fd;
        }

        body.dark-theme .dashboard-refresh-button svg,
        html.dark-theme .dashboard-refresh-button svg,
        body.dark-mode .dashboard-refresh-button svg,
        html.dark-mode .dashboard-refresh-button svg {
          color: #38bdf8;
          stroke: currentColor;
        }

        body.dark-theme .dashboard-refresh-button:hover:not(:disabled) svg,
        html.dark-theme .dashboard-refresh-button:hover:not(:disabled) svg,
        body.dark-mode .dashboard-refresh-button:hover:not(:disabled) svg,
        html.dark-mode .dashboard-refresh-button:hover:not(:disabled) svg {
          color: #7dd3fc;
        }

        body.dark-theme .dashboard-refresh-button:hover:not(:disabled),
        html.dark-theme .dashboard-refresh-button:hover:not(:disabled),
        body.dark-mode .dashboard-refresh-button:hover:not(:disabled),
        html.dark-mode .dashboard-refresh-button:hover:not(:disabled) {
          background: rgba(37, 99, 235, .20);
          border-color: rgba(96, 165, 250, .55);
        }

        body.dark-theme .dashboard-command-strip,
        html.dark-theme .dashboard-command-strip,
        body.dark-mode .dashboard-command-strip,
        html.dark-mode .dashboard-command-strip {
          border-color: #243247;
          background: linear-gradient(135deg, #0f172a, #111c2e);
          box-shadow: 0 10px 26px rgba(2, 6, 23, .22);
        }

        body.dark-theme .dashboard-command-context strong,
        html.dark-theme .dashboard-command-context strong,
        body.dark-mode .dashboard-command-context strong,
        html.dark-mode .dashboard-command-context strong {
          color: #f8fafc;
        }

        body.dark-theme .dashboard-command-context > span:last-child,
        html.dark-theme .dashboard-command-context > span:last-child,
        body.dark-mode .dashboard-command-context > span:last-child,
        html.dark-mode .dashboard-command-context > span:last-child {
          color: #94a3b8;
        }

        body.dark-theme .dashboard-command-button,
        html.dark-theme .dashboard-command-button,
        body.dark-mode .dashboard-command-button,
        html.dark-mode .dashboard-command-button {
          border-color: #334155;
          background: #111c2e;
          color: #cbd5e1;
        }

        body.dark-theme .dashboard-command-button:hover,
        html.dark-theme .dashboard-command-button:hover,
        body.dark-mode .dashboard-command-button:hover,
        html.dark-mode .dashboard-command-button:hover {
          border-color: #60a5fa;
          background: rgba(37, 99, 235, .14);
          color: #93c5fd;
        }

        body.dark-theme .dashboard-command-button.primary,
        html.dark-theme .dashboard-command-button.primary,
        body.dark-mode .dashboard-command-button.primary,
        html.dark-mode .dashboard-command-button.primary {
          border-color: #2563eb;
          background: #2563eb;
          color: #ffffff;
        }

        body.dark-theme .dashboard-command-button.primary:hover,
        html.dark-theme .dashboard-command-button.primary:hover,
        body.dark-mode .dashboard-command-button.primary:hover,
        html.dark-mode .dashboard-command-button.primary:hover {
          background: #3b82f6;
          color: #ffffff;
        }

        body.dark-theme .dashboard-page .dashboard-kpis > *:hover,
        html.dark-theme .dashboard-page .dashboard-kpis > *:hover,
        body.dark-mode .dashboard-page .dashboard-kpis > *:hover,
        html.dark-mode .dashboard-page .dashboard-kpis > *:hover {
          box-shadow: 0 14px 30px rgba(2, 6, 23, .30);
        }

        @media (max-width: 900px) {
          .dashboard-heading-actions {
            align-items: flex-start;
          }

          .dashboard-command-strip {
            align-items: flex-start;
            flex-direction: column;
          }

          .dashboard-command-actions {
            width: 100%;
            flex-wrap: wrap;
          }
        }

        @media (max-width: 620px) {
          .dashboard-page .dashboard-heading {
            gap: 14px;
          }

          .dashboard-heading-actions {
            width: 100%;
            justify-content: space-between;
          }

          .dashboard-sync-meta {
            align-items: flex-start;
          }

          .dashboard-page .dashboard-heading h1 {
            font-size: 30px;
          }

          .dashboard-page .panel-header h2,
          .dashboard-page .demand-intelligence-header h2,
          .dashboard-page .scenario-analysis-header h2 {
            font-size: 19px;
          }

          .dashboard-page .ai-panel .panel-header h2 {
            font-size: 24px !important;
          }

          .dashboard-command-actions {
            display: grid;
            grid-template-columns: 1fr 1fr;
          }

          .dashboard-command-button.primary {
            grid-column: 1 / -1;
          }

          .dashboard-page .map-preview-container {
            height: 330px !important;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .dashboard-page *,
          .dashboard-page *::before,
          .dashboard-page *::after {
            scroll-behavior: auto !important;
            animation-duration: .001ms !important;
            animation-iteration-count: 1 !important;
            transition-duration: .001ms !important;
          }
        }



        /* =========================================================
           AI INTELLIGENCE — REFERENCE UI POLISH
           Matches the requested India Risk Overview layout.
           ========================================================= */
        .dashboard-page .dashboard-map-grid {
          align-items: stretch !important;
        }

        .dashboard-page .dashboard-map-grid > .ai-panel {
          align-self: stretch !important;
          height: 100% !important;
          min-height: 100% !important;
          box-sizing: border-box;
        }

        .dashboard-page .ai-panel {
          padding: 14px !important;
          gap: 0 !important;
          overflow: hidden;
        }

        .dashboard-page .ai-panel .panel-header {
          margin-bottom: 9px !important;
          padding: 0 1px !important;
        }

        .dashboard-page .ai-panel .panel-header .panel-label {
          font-size: 10px !important;
          letter-spacing: 1.05px !important;
          line-height: 1.2 !important;
          margin-bottom: 3px !important;
        }

        .dashboard-page .ai-panel .panel-header h2 {
          font-size: 21px !important;
          line-height: 1.12 !important;
          letter-spacing: -0.025em !important;
          font-weight: 900 !important;
        }

        .dashboard-page .ai-panel .ai-badge {
          min-width: 30px;
          height: 30px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          padding: 0 7px;
          border: 1px solid #c4b5fd;
          border-radius: 7px;
          color: #7c3aed;
          background: #f5f3ff;
          font-size: 10px;
          font-weight: 900;
        }

        .dashboard-page .ai-panel .risk-summary {
          display: grid !important;
          grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
          gap: 7px !important;
          margin-bottom: 9px !important;
        }

        .dashboard-page .ai-panel .risk-item {
          min-width: 0 !important;
          min-height: 43px !important;
          padding: 7px 9px !important;
          border: 1px solid #dbe3ef !important;
          border-radius: 7px !important;
          background: #f8fafc !important;
          display: flex !important;
          align-items: center !important;
          gap: 7px !important;
        }

        .dashboard-page .ai-panel .risk-item:last-child {
          grid-column: auto !important;
          grid-row: auto !important;
        }

        .dashboard-page .ai-panel .risk-item strong {
          display: block !important;
          margin: 0 !important;
          color: #0f172a !important;
          font-size: 14px !important;
          line-height: 1 !important;
          font-weight: 900 !important;
        }

        .dashboard-page .ai-panel .risk-item > div > span {
          display: block !important;
          margin-top: 3px !important;
          color: #64748b !important;
          font-size: 7px !important;
          line-height: 1.1 !important;
          white-space: nowrap;
        }

        .dashboard-page .ai-panel .risk-dot {
          width: 7px !important;
          height: 7px !important;
          flex: 0 0 7px !important;
        }

        .dashboard-page .ai-panel .ai-risk-intelligence {
          flex: 1 1 auto !important;
          min-height: 0 !important;
          display: flex !important;
          flex-direction: column !important;
          padding: 10px !important;
          border: 1px solid #ddd6fe !important;
          border-radius: 10px !important;
          background: linear-gradient(145deg, #faf5ff 0%, #ffffff 100%) !important;
          overflow: hidden !important;
        }

        .dashboard-page .ai-panel .ai-risk-intelligence-header {
          display: flex !important;
          align-items: flex-start !important;
          justify-content: space-between !important;
          gap: 8px !important;
          padding-bottom: 7px !important;
          border-bottom: 1px solid #ddd6fe !important;
        }

        .dashboard-page .ai-panel .ai-section-kicker {
          display: block !important;
          color: #7c3aed !important;
          font-size: 8px !important;
          line-height: 1.2 !important;
          font-weight: 900 !important;
          letter-spacing: .8px !important;
        }

        .dashboard-page .ai-panel .ai-risk-intelligence-header h3 {
          margin: 3px 0 4px !important;
          color: #0f172a !important;
          font-size: 14px !important;
          line-height: 1.15 !important;
          font-weight: 900 !important;
        }

        .dashboard-page .ai-panel .ai-zone-level {
          display: inline-flex !important;
          align-items: center !important;
          padding: 3px 6px !important;
          border: 1px solid #fca5a5 !important;
          border-radius: 5px !important;
          color: #dc2626 !important;
          background: #fff1f2 !important;
          font-size: 7px !important;
          line-height: 1 !important;
          font-weight: 900 !important;
        }

        .dashboard-page .ai-panel .ai-live-map-link {
          flex: 0 0 auto !important;
          padding: 4px 7px !important;
          border: 1px solid #c4b5fd !important;
          border-radius: 6px !important;
          color: #7c3aed !important;
          background: #ffffff !important;
          text-decoration: none !important;
          font-size: 7px !important;
          font-weight: 850 !important;
          white-space: nowrap !important;
        }

        .dashboard-page .ai-panel .ai-zone-score-list {
          margin-top: 8px !important;
        }

        .dashboard-page .ai-panel .ai-zone-score-list-header {
          display: flex !important;
          align-items: center !important;
          justify-content: space-between !important;
          gap: 8px !important;
          margin-bottom: 5px !important;
        }

        .dashboard-page .ai-panel .ai-zone-score-list-header > span {
          color: #7c3aed !important;
          font-size: 8px !important;
          font-weight: 900 !important;
          letter-spacing: .75px !important;
        }

        .dashboard-page .ai-panel .ai-zone-score-list-header small {
          color: #64748b !important;
          font-size: 7px !important;
        }

        .dashboard-page .ai-panel .ai-zone-score-grid {
          grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
          gap: 6px !important;
          max-height: 112px !important;
          overflow-y: auto !important;
          padding-right: 2px !important;
        }

        .dashboard-page .ai-panel .ai-zone-score-card {
          min-width: 0 !important;
          padding: 7px !important;
          border: 1px solid #e2e8f0 !important;
          border-radius: 7px !important;
          background: #ffffff !important;
          color: #0f172a !important;
          box-shadow: none !important;
        }

        .dashboard-page .ai-panel .ai-zone-score-card.selected {
          border-color: #c4b5fd !important;
          box-shadow: inset 0 0 0 1px rgba(124, 58, 237, .12) !important;
          background: #faf5ff !important;
        }

        .dashboard-page .ai-panel .ai-zone-score-card-top,
        .dashboard-page .ai-panel .ai-zone-score-card-bottom {
          gap: 5px !important;
        }

        .dashboard-page .ai-panel .ai-zone-score-card-top > span {
          color: #1e293b !important;
          font-size: 8px !important;
          font-weight: 850 !important;
        }

        .dashboard-page .ai-panel .ai-zone-score-value {
          font-size: 10px !important;
          font-weight: 900 !important;
        }

        .dashboard-page .ai-panel .ai-zone-score-bar {
          height: 3px !important;
          margin: 5px 0 !important;
          border-radius: 99px !important;
          background: #e2e8f0 !important;
        }

        .dashboard-page .ai-panel .ai-zone-score-card-bottom small,
        .dashboard-page .ai-panel .ai-zone-score-card-bottom em {
          font-size: 6.5px !important;
        }

        .dashboard-page .ai-panel .ai-score-block {
          margin-top: 8px !important;
        }

        .dashboard-page .ai-panel .ai-score-header {
          display: flex !important;
          align-items: center !important;
          justify-content: space-between !important;
          gap: 8px !important;
        }

        .dashboard-page .ai-panel .ai-score-header span {
          color: #475569 !important;
          font-size: 8px !important;
          font-weight: 900 !important;
          letter-spacing: .7px !important;
        }

        .dashboard-page .ai-panel .ai-score-header strong {
          color: #7c3aed !important;
          font-size: 15px !important;
          font-weight: 900 !important;
        }

        .dashboard-page .ai-panel .ai-score-track {
          height: 4px !important;
          margin-top: 5px !important;
          border-radius: 99px !important;
          background: #e2e8f0 !important;
        }

        .dashboard-page .ai-panel .ai-score-fill {
          border-radius: inherit !important;
          background: linear-gradient(90deg, #6366f1, #a855f7) !important;
        }

        .dashboard-page .ai-panel .ai-risk-reasons {
          margin-top: 8px !important;
        }

        .dashboard-page .ai-panel .ai-reasons-title {
          margin-bottom: 5px !important;
          color: #7c3aed !important;
          font-size: 8px !important;
          font-weight: 900 !important;
          letter-spacing: .8px !important;
        }

        .dashboard-page .ai-panel .ai-reason-grid {
          display: grid !important;
          grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
          gap: 6px !important;
        }

        .dashboard-page .ai-panel .ai-reason-item {
          min-width: 0 !important;
          padding: 7px 8px !important;
          border: 1px solid #e2e8f0 !important;
          border-radius: 7px !important;
          background: #ffffff !important;
        }

        .dashboard-page .ai-panel .ai-reason-item span {
          display: block !important;
          color: #64748b !important;
          font-size: 6.5px !important;
          line-height: 1.1 !important;
        }

        .dashboard-page .ai-panel .ai-reason-item strong {
          display: block !important;
          margin-top: 3px !important;
          color: #0f172a !important;
          font-size: 11px !important;
          line-height: 1 !important;
          font-weight: 900 !important;
        }

        .dashboard-page .ai-panel .ai-analysis-box {
          margin-top: 7px !important;
          padding: 8px 9px !important;
          border: 1px solid #ddd6fe !important;
          border-radius: 7px !important;
          background: #faf5ff !important;
        }

        .dashboard-page .ai-panel .ai-analysis-label {
          color: #7c3aed !important;
          font-size: 7px !important;
          font-weight: 900 !important;
          letter-spacing: .75px !important;
        }

        .dashboard-page .ai-panel .ai-analysis-box p {
          margin: 4px 0 0 !important;
          color: #334155 !important;
          font-size: 8px !important;
          line-height: 1.35 !important;
        }

        .dashboard-page .ai-panel .ai-operational-impact {
          flex: 0 0 auto !important;
          min-height: 0 !important;
          margin-top: 7px !important;
          padding: 9px !important;
          gap: 8px !important;
          border: 1px solid #ddd6fe !important;
          border-radius: 9px !important;
          background: linear-gradient(145deg, #faf5ff, #f8fbff) !important;
        }

        .dashboard-page .ai-panel .ai-operational-impact-header span,
        .dashboard-page .ai-panel .ai-response-priority-row > span {
          font-size: 7px !important;
          letter-spacing: .75px !important;
        }

        .dashboard-page .ai-panel .ai-operational-impact-header strong {
          margin-top: 3px !important;
          font-size: 12px !important;
          line-height: 1.15 !important;
        }

        .dashboard-page .ai-panel .ai-operational-impact-header em {
          padding: 5px 7px !important;
          font-size: 7px !important;
          border-radius: 6px !important;
        }

        .dashboard-page .ai-panel .ai-operational-impact-grid {
          grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
          gap: 6px !important;
        }

        .dashboard-page .ai-panel .ai-operational-impact-card {
          min-width: 0 !important;
          min-height: 92px !important;
          padding: 8px !important;
          border: 1px solid #e2e8f0 !important;
          border-radius: 8px !important;
          background: #ffffff !important;
          justify-content: flex-start !important;
        }

        .dashboard-page .ai-panel .ai-operational-impact-card span {
          font-size: 7px !important;
          line-height: 1.2 !important;
          letter-spacing: .45px !important;
        }

        .dashboard-page .ai-panel .ai-operational-impact-card strong {
          margin-top: 6px !important;
          font-size: 15px !important;
          line-height: 1.05 !important;
          overflow-wrap: anywhere !important;
        }

        .dashboard-page .ai-panel .ai-operational-impact-card small {
          margin-top: 5px !important;
          font-size: 7.5px !important;
          line-height: 1.3 !important;
          overflow-wrap: anywhere !important;
        }

        .dashboard-page .ai-panel .ai-response-priority-row {
          grid-template-columns: 70px minmax(0, 1fr) !important;
          gap: 6px !important;
          padding-top: 7px !important;
        }

        .dashboard-page .ai-panel .ai-response-priority-row > div {
          grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
          gap: 5px !important;
        }

        .dashboard-page .ai-panel .ai-response-priority-row b {
          min-width: 0 !important;
          min-height: 27px !important;
          display: flex !important;
          align-items: center !important;
          justify-content: center !important;
          padding: 4px 3px !important;
          border: 1px solid #bfdbfe !important;
          border-radius: 6px !important;
          color: #2563eb !important;
          background: #eff6ff !important;
          font-size: 7px !important;
          line-height: 1.15 !important;
          font-weight: 850 !important;
          text-align: center !important;
          white-space: normal !important;
          overflow: visible !important;
          text-overflow: clip !important;
        }

        .dashboard-page .ai-panel .ai-recommendation {
          flex: 0 0 auto !important;
          margin-top: 8px !important;
          padding: 10px !important;
          border: 1px solid #c7d2fe !important;
          border-radius: 8px !important;
          background: #eff6ff !important;
        }

        .dashboard-page .ai-panel .ai-recommendation > span {
          color: #6366f1 !important;
          font-size: 7px !important;
          font-weight: 900 !important;
          letter-spacing: .75px !important;
        }

        .dashboard-page .ai-panel .ai-recommendation p {
          margin: 5px 0 0 !important;
          color: #334155 !important;
          font-size: 8px !important;
          line-height: 1.35 !important;
        }

        /* Dark theme counterpart */
        body.dark-theme .dashboard-page .ai-panel .risk-item,
        body.dark-mode .dashboard-page .ai-panel .risk-item {
          border-color: rgba(71, 105, 155, .28) !important;
          background: rgba(15, 23, 42, .72) !important;
        }

        body.dark-theme .dashboard-page .ai-panel .risk-item strong,
        body.dark-mode .dashboard-page .ai-panel .risk-item strong,
        body.dark-theme .dashboard-page .ai-panel .ai-risk-intelligence-header h3,
        body.dark-mode .dashboard-page .ai-panel .ai-risk-intelligence-header h3,
        body.dark-theme .dashboard-page .ai-panel .ai-operational-impact-header strong,
        body.dark-mode .dashboard-page .ai-panel .ai-operational-impact-header strong,
        body.dark-theme .dashboard-page .ai-panel .ai-operational-impact-card strong,
        body.dark-mode .dashboard-page .ai-panel .ai-operational-impact-card strong,
        body.dark-theme .dashboard-page .ai-panel .ai-reason-item strong,
        body.dark-mode .dashboard-page .ai-panel .ai-reason-item strong {
          color: #f8fafc !important;
        }

        body.dark-theme .dashboard-page .ai-panel .ai-risk-intelligence,
        body.dark-mode .dashboard-page .ai-panel .ai-risk-intelligence,
        body.dark-theme .dashboard-page .ai-panel .ai-operational-impact,
        body.dark-mode .dashboard-page .ai-panel .ai-operational-impact {
          border-color: rgba(167, 139, 250, .28) !important;
          background: linear-gradient(145deg, rgba(91, 33, 182, .10), rgba(15, 23, 42, .82)) !important;
        }

        body.dark-theme .dashboard-page .ai-panel .ai-zone-score-card,
        body.dark-mode .dashboard-page .ai-panel .ai-zone-score-card,
        body.dark-theme .dashboard-page .ai-panel .ai-reason-item,
        body.dark-mode .dashboard-page .ai-panel .ai-reason-item,
        body.dark-theme .dashboard-page .ai-panel .ai-operational-impact-card,
        body.dark-mode .dashboard-page .ai-panel .ai-operational-impact-card {
          border-color: rgba(71, 105, 155, .28) !important;
          background: rgba(15, 23, 42, .72) !important;
        }

        body.dark-theme .dashboard-page .ai-panel .ai-zone-score-card-top > span,
        body.dark-mode .dashboard-page .ai-panel .ai-zone-score-card-top > span,
        body.dark-theme .dashboard-page .ai-panel .ai-reason-item span,
        body.dark-mode .dashboard-page .ai-panel .ai-reason-item span,
        body.dark-theme .dashboard-page .ai-panel .ai-operational-impact-card span,
        body.dark-mode .dashboard-page .ai-panel .ai-operational-impact-card span,
        body.dark-theme .dashboard-page .ai-panel .ai-operational-impact-card small,
        body.dark-mode .dashboard-page .ai-panel .ai-operational-impact-card small {
          color: #94a3b8 !important;
        }

        body.dark-theme .dashboard-page .ai-panel .ai-analysis-box,
        body.dark-mode .dashboard-page .ai-panel .ai-analysis-box {
          border-color: rgba(167, 139, 250, .28) !important;
          background: rgba(91, 33, 182, .10) !important;
        }

        body.dark-theme .dashboard-page .ai-panel .ai-analysis-box p,
        body.dark-mode .dashboard-page .ai-panel .ai-analysis-box p,
        body.dark-theme .dashboard-page .ai-panel .ai-recommendation p,
        body.dark-mode .dashboard-page .ai-panel .ai-recommendation p {
          color: #cbd5e1 !important;
        }

        body.dark-theme .dashboard-page .ai-panel .ai-recommendation,
        body.dark-mode .dashboard-page .ai-panel .ai-recommendation {
          border-color: rgba(96, 165, 250, .28) !important;
          background: rgba(30, 64, 175, .14) !important;
        }

        body.dark-theme .dashboard-page .ai-panel .ai-response-priority-row b,
        body.dark-mode .dashboard-page .ai-panel .ai-response-priority-row b {
          border-color: rgba(96, 165, 250, .30) !important;
          color: #60a5fa !important;
          background: rgba(37, 99, 235, .10) !important;
        }

        @media (max-width: 900px) {
          .dashboard-page .dashboard-map-grid {
            align-items: stretch !important;
          }

          .dashboard-page .dashboard-map-grid > .ai-panel {
            height: auto !important;
            min-height: 0 !important;
          }
        }

        @media (max-width: 600px) {
          .dashboard-page .ai-panel .risk-summary {
            grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
          }

          .dashboard-page .ai-panel .risk-item:last-child {
            grid-column: auto;
          }

          .dashboard-page .ai-panel .ai-zone-score-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
          }

          .dashboard-page .ai-panel .ai-operational-impact-grid,
          .dashboard-page .ai-panel .ai-response-priority-row > div {
            grid-template-columns: 1fr !important;
          }

          .dashboard-page .ai-panel .ai-response-priority-row {
            grid-template-columns: 1fr !important;
          }
        }

        /* FINAL AI INTELLIGENCE TYPOGRAPHY / SPACING PASS - reference match */
        .dashboard-page .ai-panel {
          padding: 18px !important;
          min-height: 780px !important;
          height: auto !important;
          overflow: visible !important;
        }

        .dashboard-page .ai-panel .ai-risk-intelligence {
          overflow: visible !important;
        }

        .dashboard-page .ai-panel .panel-header {
          margin-bottom: 13px !important;
          padding: 0 2px !important;
        }

        .dashboard-page .ai-panel .panel-header .panel-label {
          font-size: 12px !important;
          letter-spacing: 1.25px !important;
          line-height: 1.25 !important;
          margin-bottom: 5px !important;
        }

        .dashboard-page .ai-panel .panel-header h2 {
          font-size: 28px !important;
          line-height: 1.08 !important;
          letter-spacing: -0.035em !important;
          font-weight: 900 !important;
        }

        .dashboard-page .ai-panel .ai-badge {
          min-width: 34px !important;
          height: 34px !important;
          font-size: 12px !important;
        }

        .dashboard-page .ai-panel .risk-summary {
          gap: 9px !important;
          margin-bottom: 12px !important;
        }

        .dashboard-page .ai-panel .risk-item {
          min-height: 54px !important;
          padding: 9px 11px !important;
          gap: 9px !important;
          border-radius: 9px !important;
        }

        .dashboard-page .ai-panel .risk-item strong {
          font-size: 19px !important;
        }

        .dashboard-page .ai-panel .risk-item > div > span {
          margin-top: 4px !important;
          font-size: 9px !important;
        }

        .dashboard-page .ai-panel .risk-dot {
          width: 9px !important;
          height: 9px !important;
          flex-basis: 9px !important;
        }

        .dashboard-page .ai-panel .ai-risk-intelligence {
          padding: 15px !important;
          border-radius: 12px !important;
        }

        .dashboard-page .ai-panel .ai-risk-intelligence-header {
          gap: 12px !important;
          padding-bottom: 11px !important;
        }

        .dashboard-page .ai-panel .ai-section-kicker {
          font-size: 11px !important;
          letter-spacing: 1px !important;
        }

        .dashboard-page .ai-panel .ai-risk-intelligence-header h3 {
          margin: 5px 0 6px !important;
          font-size: 22px !important;
          line-height: 1.12 !important;
        }

        .dashboard-page .ai-panel .ai-zone-level {
          padding: 5px 8px !important;
          border-radius: 6px !important;
          font-size: 9px !important;
        }

        .dashboard-page .ai-panel .ai-live-map-link {
          padding: 7px 10px !important;
          border-radius: 7px !important;
          font-size: 9px !important;
        }

        .dashboard-page .ai-panel .ai-zone-score-list {
          margin-top: 12px !important;
        }

        .dashboard-page .ai-panel .ai-zone-score-list-header {
          margin-bottom: 8px !important;
        }

        .dashboard-page .ai-panel .ai-zone-score-list-header > span {
          font-size: 10px !important;
          letter-spacing: .95px !important;
        }

        .dashboard-page .ai-panel .ai-zone-score-list-header small {
          font-size: 9px !important;
        }

        .dashboard-page .ai-panel .ai-zone-score-grid {
          gap: 8px !important;
          max-height: 150px !important;
        }

        .dashboard-page .ai-panel .ai-zone-score-card {
          padding: 10px !important;
          border-radius: 9px !important;
        }

        .dashboard-page .ai-panel .ai-zone-score-card-top > span {
          font-size: 10px !important;
          line-height: 1.2 !important;
        }

        .dashboard-page .ai-panel .ai-zone-score-value {
          font-size: 15px !important;
        }

        .dashboard-page .ai-panel .ai-zone-score-bar {
          height: 4px !important;
          margin: 7px 0 !important;
        }

        .dashboard-page .ai-panel .ai-zone-score-card-bottom small,
        .dashboard-page .ai-panel .ai-zone-score-card-bottom em {
          font-size: 8px !important;
        }

        .dashboard-page .ai-panel .ai-score-block {
          margin-top: 12px !important;
        }

        .dashboard-page .ai-panel .ai-score-header span {
          font-size: 10px !important;
          letter-spacing: .9px !important;
        }

        .dashboard-page .ai-panel .ai-score-header strong {
          font-size: 20px !important;
        }

        .dashboard-page .ai-panel .ai-score-track {
          height: 5px !important;
          margin-top: 7px !important;
        }

        .dashboard-page .ai-panel .ai-risk-reasons {
          margin-top: 12px !important;
        }

        .dashboard-page .ai-panel .ai-reasons-title {
          margin-bottom: 8px !important;
          font-size: 10px !important;
          letter-spacing: .95px !important;
        }

        .dashboard-page .ai-panel .ai-reason-grid {
          gap: 8px !important;
        }

        .dashboard-page .ai-panel .ai-reason-item {
          padding: 10px !important;
          border-radius: 9px !important;
        }

        .dashboard-page .ai-panel .ai-reason-item span {
          font-size: 8px !important;
        }

        .dashboard-page .ai-panel .ai-reason-item strong {
          margin-top: 4px !important;
          font-size: 15px !important;
        }

        .dashboard-page .ai-panel .ai-analysis-box {
          margin-top: 10px !important;
          padding: 11px 12px !important;
          border-radius: 9px !important;
        }

        .dashboard-page .ai-panel .ai-analysis-label {
          font-size: 9px !important;
          letter-spacing: .9px !important;
        }

        .dashboard-page .ai-panel .ai-analysis-box p {
          margin-top: 6px !important;
          font-size: 12px !important;
          line-height: 1.45 !important;
        }

        .dashboard-page .ai-panel .ai-operational-impact {
          margin-top: 10px !important;
          padding: 13px !important;
          gap: 11px !important;
          border-radius: 11px !important;
        }

        .dashboard-page .ai-panel .ai-operational-impact-header span,
        .dashboard-page .ai-panel .ai-response-priority-row > span {
          font-size: 9px !important;
          letter-spacing: .9px !important;
        }

        .dashboard-page .ai-panel .ai-operational-impact-header strong {
          margin-top: 4px !important;
          font-size: 21px !important;
          line-height: 1.12 !important;
        }

        .dashboard-page .ai-panel .ai-operational-impact-header em {
          padding: 7px 10px !important;
          font-size: 9px !important;
          border-radius: 7px !important;
        }

        .dashboard-page .ai-panel .ai-operational-impact-grid {
          gap: 8px !important;
          grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
        }

        .dashboard-page .ai-panel .ai-operational-impact-card {
          min-height: 145px !important;
          padding: 12px !important;
          border-radius: 10px !important;
        }

        .dashboard-page .ai-panel .ai-operational-impact-card span {
          font-size: 10px !important;
          line-height: 1.25 !important;
          letter-spacing: .55px !important;
        }

        .dashboard-page .ai-panel .ai-operational-impact-card strong {
          display: block !important;
          margin-top: 8px !important;
          font-size: 19px !important;
          line-height: 1.05 !important;
          white-space: nowrap !important;
          word-break: normal !important;
          overflow-wrap: normal !important;
          letter-spacing: -0.45px !important;
          max-width: 100% !important;
        }

        .dashboard-page .ai-panel .ai-operational-impact-card {
          min-width: 0 !important;
          overflow: hidden !important;
        }

        .dashboard-page .ai-panel .ai-operational-impact-card small {
          white-space: normal !important;
          overflow-wrap: normal !important;
          word-break: normal !important;
        }

        .dashboard-page .ai-panel .ai-operational-impact-card small {
          margin-top: 7px !important;
          font-size: 10px !important;
          line-height: 1.35 !important;
        }

        .dashboard-page .ai-panel .ai-response-priority-row {
          grid-template-columns: 92px minmax(0, 1fr) !important;
          gap: 9px !important;
          padding-top: 10px !important;
        }

        .dashboard-page .ai-panel .ai-response-priority-row > div {
          gap: 8px !important;
        }

        .dashboard-page .ai-panel .ai-response-priority-row b {
          min-height: 52px !important;
          padding: 7px 5px !important;
          border-radius: 8px !important;
          font-size: 11px !important;
          line-height: 1.2 !important;
        }

        .dashboard-page .ai-panel .ai-recommendation {
          margin-top: 10px !important;
          padding: 13px !important;
          border-radius: 10px !important;
        }

        .dashboard-page .ai-panel .ai-recommendation > span {
          font-size: 9px !important;
          letter-spacing: .9px !important;
        }

        .dashboard-page .ai-panel .ai-recommendation p {
          margin-top: 6px !important;
          font-size: 12px !important;
          line-height: 1.4 !important;
        }

        @media (max-width: 1100px) {
          .dashboard-page .ai-panel .panel-header h2 {
            font-size: 24px !important;
          }

          .dashboard-page .ai-panel .ai-risk-intelligence-header h3 {
            font-size: 19px !important;
          }

          .dashboard-page .ai-panel .ai-operational-impact-card strong {
            font-size: 19px !important;
            white-space: nowrap !important;
            word-break: normal !important;
            overflow-wrap: normal !important;
          }
        }

        @media (max-width: 900px) {
          .dashboard-page .ai-panel .ai-operational-impact-grid,
          .dashboard-page .ai-panel .ai-response-priority-row > div {
            grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
          }

          .dashboard-page .ai-panel .ai-operational-impact-card {
            min-height: 125px !important;
          }
        }

        /* OPERATIONAL IMPACT — full-width horizontal rows */
        .dashboard-page .ai-panel .ai-operational-impact-grid {
          display: grid !important;
          grid-template-columns: 1fr !important;
          gap: 10px !important;
          width: 100% !important;
        }

        .dashboard-page .ai-panel .ai-operational-impact-card {
          width: 100% !important;
          min-width: 0 !important;
          min-height: 78px !important;
          box-sizing: border-box !important;
          padding: 13px 15px !important;
          display: grid !important;
          grid-template-columns: minmax(135px, 1fr) minmax(125px, 0.9fr) minmax(150px, 1.35fr) !important;
          align-items: center !important;
          column-gap: 14px !important;
          row-gap: 4px !important;
        }

        .dashboard-page .ai-panel .ai-operational-impact-card span {
          min-width: 0 !important;
          margin: 0 !important;
          font-size: 10px !important;
          line-height: 1.25 !important;
          letter-spacing: .55px !important;
          overflow-wrap: normal !important;
          white-space: normal !important;
        }

        .dashboard-page .ai-panel .ai-operational-impact-card strong {
          min-width: 0 !important;
          margin: 0 !important;
          font-size: 22px !important;
          line-height: 1.05 !important;
          white-space: nowrap !important;
          overflow: visible !important;
          word-break: normal !important;
        }

        .dashboard-page .ai-panel .ai-operational-impact-card small {
          min-width: 0 !important;
          margin: 0 !important;
          font-size: 10px !important;
          line-height: 1.35 !important;
          overflow-wrap: normal !important;
        }

        @media (max-width: 900px) {
          .dashboard-page .ai-panel .ai-operational-impact-card {
            grid-template-columns: minmax(120px, 1fr) minmax(115px, .9fr) minmax(130px, 1.2fr) !important;
            column-gap: 10px !important;
            padding: 11px 12px !important;
          }

          .dashboard-page .ai-panel .ai-operational-impact-card strong {
            font-size: 19px !important;
          }
        }

        @media (max-width: 600px) {
          .dashboard-page .ai-panel .ai-operational-impact-card {
            grid-template-columns: 1fr !important;
            gap: 5px !important;
            min-height: 0 !important;
          }

          .dashboard-page .ai-panel .ai-operational-impact-card strong {
            font-size: 21px !important;
          }
        }
      /* =========================================================
           FINAL OPERATIONAL IMPACT + LIVE ZONE STATUS BALANCE
           ========================================================= */
        @media (min-width: 901px) {
          .dashboard-page .dashboard-map-grid {
            align-items: stretch !important;
          }

          .dashboard-page .dashboard-map-grid > .map-preview,
          .dashboard-page .dashboard-map-grid > .ai-panel {
            height: 100% !important;
            min-height: 100% !important;
          }

          .dashboard-page .dashboard-map-grid > .map-preview {
            display: flex !important;
            flex-direction: column !important;
            min-height: 780px !important;
          }

          .dashboard-page .map-coverage-detail {
            flex: 1 1 auto !important;
            display: flex !important;
            flex-direction: column !important;
            min-height: 0 !important;
          }

          .dashboard-page .map-live-zone-status {
            flex: 1 1 auto !important;
            display: flex !important;
            flex-direction: column !important;
            justify-content: flex-start !important;
            min-height: 0 !important;
          }

          .dashboard-page .map-live-zone-grid {
            flex: 0 0 auto !important;
            display: grid !important;
            grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
            grid-template-rows: repeat(2, minmax(0, 1fr)) !important;
            gap: 10px !important;
            align-content: stretch !important;
            min-height: 0 !important;
          }

          .dashboard-page .map-live-zone-chip {
            height: 112px !important;
            min-height: 112px !important;
            display: flex !important;
            flex-direction: column !important;
            justify-content: space-between !important;
            padding: 12px 13px !important;
          }

          .dashboard-page .map-live-zone-chip-top > span {
            font-size: 11px !important;
          }

          .dashboard-page .map-live-zone-chip-top > strong {
            font-size: 16px !important;
          }

          .dashboard-page .map-live-zone-chip-bottom {
            margin-top: auto !important;
            padding-top: 18px !important;
            font-size: 10px !important;
          }

          .dashboard-page .map-live-zone-chip-bottom em {
            font-size: 10px !important;
          }

          .dashboard-page .ai-operational-impact-grid {
            display: grid !important;
            grid-template-columns: 1fr !important;
            gap: 10px !important;
          }

          .dashboard-page .ai-operational-impact-card {
            min-height: 72px !important;
            height: 72px !important;
            padding: 12px 16px !important;
            display: grid !important;
            grid-template-columns: minmax(0, 1fr) auto !important;
            align-items: center !important;
            gap: 16px !important;
          }

          .dashboard-page .ai-operational-impact-card span {
            font-size: 11px !important;
            line-height: 1.2 !important;
            letter-spacing: .7px !important;
          }

          .dashboard-page .ai-operational-impact-card strong {
            margin-top: 0 !important;
            justify-self: end !important;
            white-space: nowrap !important;
            font-size: 22px !important;
            line-height: 1 !important;
          }

          .dashboard-page .ai-operational-impact-card small {
            display: none !important;
          }
        }

        @media (max-width: 900px) {
          .dashboard-page .ai-operational-impact-card small {
            display: none !important;
          }

          .dashboard-page .ai-operational-impact-grid {
            grid-template-columns: 1fr !important;
          }

          .dashboard-page .ai-operational-impact-card {
            display: grid !important;
            grid-template-columns: minmax(0, 1fr) auto !important;
            align-items: center !important;
            gap: 12px !important;
          }

          .dashboard-page .ai-operational-impact-card strong {
            margin-top: 0 !important;
            white-space: nowrap !important;
          }
        }
        /* FINAL LIVE ZONE STATUS CLEAN COMPACT LAYOUT */
        @media (min-width: 901px) {
          .dashboard-page .dashboard-map-grid {
            align-items: start !important;
          }

          .dashboard-page .dashboard-map-grid > .map-preview {
            height: auto !important;
            min-height: 0 !important;
            display: block !important;
          }

          .dashboard-page .map-coverage-detail {
            display: block !important;
            min-height: 0 !important;
          }

          .dashboard-page .map-live-zone-status {
            display: block !important;
            flex: none !important;
            min-height: 0 !important;
            height: auto !important;
            margin-top: 12px !important;
            padding-top: 12px !important;
          }

          .dashboard-page .map-live-zone-status-header {
            margin-bottom: 10px !important;
          }

          .dashboard-page .map-live-zone-grid {
            display: grid !important;
            grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
            grid-template-rows: repeat(2, auto) !important;
            gap: 9px !important;
            min-height: 0 !important;
            height: auto !important;
          }

          .dashboard-page .map-live-zone-chip {
            height: 72px !important;
            min-height: 72px !important;
            padding: 11px 12px !important;
            display: flex !important;
            flex-direction: column !important;
            justify-content: space-between !important;
          }

          .dashboard-page .map-live-zone-chip-top > span {
            font-size: 11px !important;
          }

          .dashboard-page .map-live-zone-chip-top > strong {
            font-size: 15px !important;
          }

          .dashboard-page .map-live-zone-chip-bottom {
            margin-top: 6px !important;
            padding-top: 0 !important;
            font-size: 9px !important;
          }

          .dashboard-page .map-live-zone-chip-bottom em {
            font-size: 9px !important;
          }

          .dashboard-page .map-live-zone-status::after {
            display: none !important;
            content: none !important;
          }
        }

        @media (max-width: 900px) {
          .dashboard-page .map-live-zone-status::after {
            display: none !important;
            content: none !important;
          }
        }


        /* FINAL LIVE ZONE STATUS EXPANDED MONITORING PANEL */
        @media (min-width: 901px) {
          .dashboard-page .map-live-zone-status {
            min-height: 360px !important;
            display: flex !important;
            flex-direction: column !important;
            box-sizing: border-box !important;
          }

          .dashboard-page .map-live-zone-status-header {
            margin-bottom: 14px !important;
          }

          .dashboard-page .map-live-zone-status-header > div > span {
            font-size: 16px !important;
            font-weight: 900 !important;
            letter-spacing: 1.2px !important;
          }

          .dashboard-page .map-live-zone-status-header > div > strong {
            font-size: 15px !important;
            margin-top: 4px !important;
          }

          .dashboard-page .map-live-zone-status-header > span {
            font-size: 11px !important;
            font-weight: 800 !important;
          }

          .dashboard-page .map-live-zone-grid {
            grid-template-rows: repeat(2, minmax(92px, auto)) !important;
            gap: 10px !important;
          }

          .dashboard-page .map-live-zone-chip {
            height: 92px !important;
            min-height: 92px !important;
            padding: 14px !important;
          }

          .dashboard-page .map-live-zone-chip-top > span {
            font-size: 13px !important;
            font-weight: 800 !important;
          }

          .dashboard-page .map-live-zone-chip-top > strong {
            font-size: 19px !important;
            font-weight: 900 !important;
          }

          .dashboard-page .map-live-zone-chip-bottom {
            font-size: 11px !important;
            font-weight: 600 !important;
          }

          .dashboard-page .map-live-zone-chip-bottom em {
            font-size: 11px !important;
            font-weight: 900 !important;
          }

          .dashboard-page .map-live-zone-monitoring-summary {
            margin-top: 14px !important;
            padding-top: 14px !important;
            border-top: 1px solid rgba(148, 163, 184, .24) !important;
            display: block !important;
            width: 100% !important;
          }

          .dashboard-page .map-live-zone-summary-heading {
            display: flex !important;
            align-items: center !important;
            justify-content: space-between !important;
            gap: 12px !important;
            width: 100% !important;
            margin-bottom: 10px !important;
          }

          .dashboard-page .map-live-zone-summary-heading span {
            font-size: 11px !important;
            font-weight: 900 !important;
            letter-spacing: 1px !important;
          }

          .dashboard-page .map-live-zone-summary-heading small {
            font-size: 10px !important;
            font-weight: 700 !important;
          }

          .dashboard-page .map-live-zone-summary-stats {
            display: grid !important;
            grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
            gap: 9px !important;
            width: 100% !important;
          }

          .dashboard-page .map-live-zone-summary-stat {
            min-width: 0 !important;
            min-height: 64px !important;
            padding: 10px 12px !important;
            border: 1px solid rgba(96, 165, 250, .18) !important;
            border-radius: 9px !important;
            background: rgba(255, 255, 255, .72) !important;
            display: flex !important;
            flex-direction: column !important;
            justify-content: center !important;
            gap: 4px !important;
          }

          .dashboard-page .map-live-zone-summary-stat strong {
            font-size: 19px !important;
            line-height: 1 !important;
            font-weight: 900 !important;
          }

          .dashboard-page .map-live-zone-summary-stat span {
            font-size: 9px !important;
            line-height: 1.2 !important;
            font-weight: 850 !important;
            letter-spacing: .65px !important;
            white-space: nowrap !important;
          }

          .dashboard-page .map-live-zone-summary-stat.total strong,
          .dashboard-page .map-live-zone-summary-stat.total span {
            color: #0f172a !important;
          }

          .dashboard-page .map-live-zone-summary-stat.high strong,
          .dashboard-page .map-live-zone-summary-stat.high span {
            color: #ef4444 !important;
          }

          .dashboard-page .map-live-zone-summary-stat.medium strong,
          .dashboard-page .map-live-zone-summary-stat.medium span {
            color: #f97316 !important;
          }

          .dashboard-page .map-live-zone-summary-stat.low strong,
          .dashboard-page .map-live-zone-summary-stat.low span {
            color: #16a34a !important;
          }

          body.dark-theme .dashboard-page .map-live-zone-summary-stat,
          body.dark-mode .dashboard-page .map-live-zone-summary-stat,
          html.dark-theme .dashboard-page .map-live-zone-summary-stat {
            background: rgba(15, 23, 42, .68) !important;
            border-color: rgba(96, 165, 250, .25) !important;
          }

          body.dark-theme .dashboard-page .map-live-zone-summary-stat.total strong,
          body.dark-mode .dashboard-page .map-live-zone-summary-stat.total strong,
          html.dark-theme .dashboard-page .map-live-zone-summary-stat.total strong {
            color: #f8fafc !important;
          }

          body.dark-theme .dashboard-page .map-live-zone-summary-stat.total span,
          body.dark-mode .dashboard-page .map-live-zone-summary-stat.total span,
          html.dark-theme .dashboard-page .map-live-zone-summary-stat.total span {
            color: #94a3b8 !important;
          }

        @media (max-width: 900px) {
          .dashboard-page .map-live-zone-summary-stats {
            grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
          }
        }



/* =========================================================
           FINAL AI PANEL THEME PARITY — STATE-BASED
           Uses the dashboard's detected theme directly so the AI
           Intelligence panel cannot fall back to Light Theme colors.
           ========================================================= */
        .dashboard-page .ai-panel.theme-dark .risk-item {
          border-color: rgba(71, 105, 155, .32) !important;
          background: #0f172a !important;
          color: #f8fafc !important;
          box-shadow: inset 0 0 0 1px rgba(96, 165, 250, .035) !important;
        }

        .dashboard-page .ai-panel.theme-dark .risk-item strong,
        .dashboard-page .ai-panel.theme-dark .ai-risk-intelligence-header h3,
        .dashboard-page .ai-panel.theme-dark .ai-operational-impact-header strong,
        .dashboard-page .ai-panel.theme-dark .ai-operational-impact-card strong,
        .dashboard-page .ai-panel.theme-dark .ai-reason-item strong {
          color: #f8fafc !important;
        }

        .dashboard-page .ai-panel.theme-dark .risk-item > div > span,
        .dashboard-page .ai-panel.theme-dark .ai-zone-score-card-top > span,
        .dashboard-page .ai-panel.theme-dark .ai-reason-item span,
        .dashboard-page .ai-panel.theme-dark .ai-operational-impact-card span,
        .dashboard-page .ai-panel.theme-dark .ai-operational-impact-card small,
        .dashboard-page .ai-panel.theme-dark .ai-zone-score-card-bottom small,
        .dashboard-page .ai-panel.theme-dark .ai-zone-score-list-header small,
        .dashboard-page .ai-panel.theme-dark .ai-score-header span {
          color: #94a3b8 !important;
        }

        .dashboard-page .ai-panel.theme-dark .ai-risk-intelligence {
          border-color: rgba(167, 139, 250, .30) !important;
          background: linear-gradient(145deg, #111827 0%, #0f172a 58%, #111827 100%) !important;
          color: #f8fafc !important;
        }

        .dashboard-page .ai-panel.theme-dark .ai-risk-intelligence-header {
          border-bottom-color: rgba(167, 139, 250, .25) !important;
        }

        .dashboard-page .ai-panel.theme-dark .ai-zone-score-list {
          border-color: rgba(167, 139, 250, .22) !important;
          background: #0b1220 !important;
        }

        .dashboard-page .ai-panel.theme-dark .ai-zone-score-card,
        .dashboard-page .ai-panel.theme-dark .ai-reason-item,
        .dashboard-page .ai-panel.theme-dark .ai-operational-impact-card {
          border-color: rgba(71, 105, 155, .30) !important;
          background: #111c2e !important;
          color: #f8fafc !important;
        }

        .dashboard-page .ai-panel.theme-dark .ai-zone-score-card:hover {
          border-color: rgba(56, 189, 248, .42) !important;
          background: #17243a !important;
        }

        .dashboard-page .ai-panel.theme-dark .ai-zone-score-card.selected {
          border-color: rgba(167, 139, 250, .62) !important;
          background: linear-gradient(135deg, rgba(91, 33, 182, .22), #17243a) !important;
        }

        .dashboard-page .ai-panel.theme-dark .ai-zone-score-bar,
        .dashboard-page .ai-panel.theme-dark .ai-score-track {
          background: #1e293b !important;
        }

        .dashboard-page .ai-panel.theme-dark .ai-score-header strong {
          color: #c4b5fd !important;
        }

        .dashboard-page .ai-panel.theme-dark .ai-analysis-box {
          border-color: rgba(167, 139, 250, .28) !important;
          background: rgba(91, 33, 182, .13) !important;
        }

        .dashboard-page .ai-panel.theme-dark .ai-analysis-box p,
        .dashboard-page .ai-panel.theme-dark .ai-recommendation p {
          color: #cbd5e1 !important;
        }

        .dashboard-page .ai-panel.theme-dark .ai-operational-impact {
          border-color: rgba(167, 139, 250, .28) !important;
          background: linear-gradient(145deg, rgba(91, 33, 182, .13), rgba(15, 23, 42, .90)) !important;
        }

        .dashboard-page .ai-panel.theme-dark .ai-response-priority-row {
          border-top-color: rgba(148, 163, 184, .20) !important;
        }

        .dashboard-page .ai-panel.theme-dark .ai-response-priority-row b {
          border-color: rgba(96, 165, 250, .32) !important;
          color: #60a5fa !important;
          background: rgba(37, 99, 235, .12) !important;
        }

        .dashboard-page .ai-panel.theme-dark .ai-recommendation {
          border-color: rgba(96, 165, 250, .30) !important;
          background: rgba(30, 64, 175, .16) !important;
        }

        .dashboard-page .ai-panel.theme-dark .ai-live-map-link {
          border-color: rgba(167, 139, 250, .38) !important;
          color: #c4b5fd !important;
          background: #111827 !important;
        }

        .dashboard-page .ai-panel.theme-dark .ai-badge {
          border-color: rgba(167, 139, 250, .45) !important;
          color: #c4b5fd !important;
          background: rgba(91, 33, 182, .18) !important;
        }

        .dashboard-page .ai-panel.theme-dark .ai-zone-level.high {
          color: #fca5a5 !important;
          border-color: rgba(248, 113, 113, .38) !important;
          background: rgba(127, 29, 29, .24) !important;
        }

        /* Light theme remains explicitly clean and bright. */
        .dashboard-page .ai-panel.theme-light .risk-item {
          border-color: #dbe3ef !important;
          background: #f8fafc !important;
          color: #0f172a !important;
        }

        .dashboard-page .ai-panel.theme-light .ai-risk-intelligence {
          border-color: #ddd6fe !important;
          background: linear-gradient(145deg, #faf5ff 0%, #ffffff 100%) !important;
        }

        .dashboard-page .ai-panel.theme-light .ai-zone-score-card,
        .dashboard-page .ai-panel.theme-light .ai-reason-item,
        .dashboard-page .ai-panel.theme-light .ai-operational-impact-card {
          border-color: #e2e8f0 !important;
          background: #ffffff !important;
        }


        /* FINAL THEME PARITY: derive dashboard theme from the rendered AI panel.
           This prevents sibling sections from staying light when the body/html theme
           class is not updated by the global theme provider. */
        .dashboard-page:has(.ai-panel.theme-dark) .dashboard-command-strip {
          background: linear-gradient(145deg, rgba(15, 23, 42, .96), rgba(10, 18, 34, .96)) !important;
          border-color: rgba(71, 105, 155, .42) !important;
          box-shadow: 0 12px 28px rgba(0, 0, 0, .18) !important;
        }

        .dashboard-page:has(.ai-panel.theme-dark) .dashboard-command-context,
        .dashboard-page:has(.ai-panel.theme-dark) .dashboard-command-context strong {
          color: #f8fafc !important;
        }

        .dashboard-page:has(.ai-panel.theme-dark) .dashboard-command-context > span:last-child {
          color: #94a3b8 !important;
        }

        .dashboard-page:has(.ai-panel.theme-dark) .dashboard-command-button {
          border-color: rgba(96, 165, 250, .30) !important;
          background: rgba(15, 23, 42, .82) !important;
          color: #cbd5e1 !important;
          box-shadow: none !important;
        }

        .dashboard-page:has(.ai-panel.theme-dark) .dashboard-command-button:hover,
        .dashboard-page:has(.ai-panel.theme-dark) .dashboard-command-button:focus-visible {
          border-color: rgba(96, 165, 250, .55) !important;
          background: rgba(30, 64, 175, .18) !important;
          color: #60a5fa !important;
        }

        .dashboard-page:has(.ai-panel.theme-dark) .dashboard-command-button.primary {
          border-color: rgba(96, 165, 250, .40) !important;
          background: #2563eb !important;
          color: #ffffff !important;
        }

        /* LIVE COVERAGE cards — dark in Dark Theme, light in Light Theme. */
        .dashboard-page:has(.ai-panel.theme-dark) .map-live-zone-monitoring-summary {
          border-color: rgba(71, 105, 155, .30) !important;
          background: rgba(15, 23, 42, .38) !important;
        }

        .dashboard-page:has(.ai-panel.theme-dark) .map-live-zone-summary-heading span {
          color: #f8fafc !important;
        }

        .dashboard-page:has(.ai-panel.theme-dark) .map-live-zone-summary-heading small {
          color: #94a3b8 !important;
        }

        .dashboard-page:has(.ai-panel.theme-dark) .map-live-zone-summary-stat {
          border-color: rgba(71, 105, 155, .34) !important;
          background: rgba(15, 23, 42, .78) !important;
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, .025) !important;
        }

        .dashboard-page:has(.ai-panel.theme-dark) .map-live-zone-summary-stat.total strong {
          color: #f8fafc !important;
        }

        .dashboard-page:has(.ai-panel.theme-dark) .map-live-zone-summary-stat.total span {
          color: #94a3b8 !important;
        }

        .dashboard-page:has(.ai-panel.theme-dark) .map-live-zone-summary-stat.high strong,
        .dashboard-page:has(.ai-panel.theme-dark) .map-live-zone-summary-stat.high span {
          color: #f87171 !important;
        }

        .dashboard-page:has(.ai-panel.theme-dark) .map-live-zone-summary-stat.medium strong,
        .dashboard-page:has(.ai-panel.theme-dark) .map-live-zone-summary-stat.medium span {
          color: #fb923c !important;
        }

        .dashboard-page:has(.ai-panel.theme-dark) .map-live-zone-summary-stat.low strong,
        .dashboard-page:has(.ai-panel.theme-dark) .map-live-zone-summary-stat.low span {
          color: #4ade80 !important;
        }

        /* Keep Light Theme exactly light even if another global selector is present. */
        .dashboard-page:has(.ai-panel.theme-light) .map-live-zone-summary-stat {
          background: #ffffff !important;
          border-color: #dbe5f0 !important;
        }


        /* =========================================================
           FINAL — AI PANEL FULL-HEIGHT + READABLE DESKTOP UI
           The previous override was shrinking the right panel and
           creating the large empty area below it.
           ========================================================= */
        @media (min-width: 901px) {
          .dashboard-page .dashboard-map-grid {
            align-items: stretch !important;
            grid-auto-rows: auto !important;
          }

          .dashboard-page .dashboard-map-grid > .map-preview,
          .dashboard-page .dashboard-map-grid > .ai-panel {
            align-self: stretch !important;
            height: auto !important;
            min-height: 0 !important;
            box-sizing: border-box !important;
          }

          .dashboard-page .dashboard-map-grid > .ai-panel {
            display: flex !important;
            flex-direction: column !important;
            justify-self: stretch !important;
          }

          .dashboard-page .ai-panel .panel-header {
            margin-bottom: 12px !important;
          }

          .dashboard-page .ai-panel .panel-header .panel-label {
            font-size: 11px !important;
            letter-spacing: 1.15px !important;
          }

          .dashboard-page .ai-panel .panel-header h2 {
            font-size: 24px !important;
            line-height: 1.08 !important;
            font-weight: 900 !important;
          }

          .dashboard-page .ai-panel .risk-summary {
            gap: 9px !important;
            margin-bottom: 12px !important;
          }

          .dashboard-page .ai-panel .risk-item {
            min-height: 58px !important;
            padding: 10px 12px !important;
          }

          .dashboard-page .ai-panel .risk-item strong {
            font-size: 17px !important;
            line-height: 1 !important;
          }

          .dashboard-page .ai-panel .risk-item > div > span {
            margin-top: 5px !important;
            font-size: 9px !important;
          }

          .dashboard-page .ai-panel .ai-risk-intelligence {
            flex: 1 1 auto !important;
            min-height: 0 !important;
            height: auto !important;
            display: flex !important;
            flex-direction: column !important;
            padding: 14px !important;
          }

          .dashboard-page .ai-panel .ai-risk-intelligence-header h3 {
            font-size: 17px !important;
          }

          .dashboard-page .ai-panel .ai-section-kicker {
            font-size: 10px !important;
          }

          .dashboard-page .ai-panel .ai-operational-impact {
            flex: 1 1 auto !important;
            min-height: 0 !important;
            height: auto !important;
            justify-content: flex-start !important;
            gap: 12px !important;
            padding: 16px !important;
          }

          .dashboard-page .ai-panel .ai-operational-impact-header span,
          .dashboard-page .ai-panel .ai-response-priority-row > span {
            font-size: 10px !important;
          }

          .dashboard-page .ai-panel .ai-operational-impact-header strong {
            font-size: 17px !important;
          }

          .dashboard-page .ai-panel .ai-operational-impact-card {
            min-height: 78px !important;
            padding: 14px 16px !important;
          }

          .dashboard-page .ai-panel .ai-operational-impact-card span {
            font-size: 10px !important;
          }

          .dashboard-page .ai-panel .ai-operational-impact-card strong {
            font-size: 24px !important;
          }

          .dashboard-page .ai-panel .ai-operational-impact-grid {
            flex: 0 0 auto !important;
            height: auto !important;
            gap: 10px !important;
          }

          .dashboard-page .ai-panel .ai-response-priority-row {
            margin-top: auto !important;
            padding-top: 12px !important;
          }

          .dashboard-page .ai-panel .ai-response-priority-row > div b {
            font-size: 11px !important;
            padding: 10px 13px !important;
          }

          .dashboard-page .ai-panel .ai-recommendation {
            flex: 0 0 auto !important;
            margin-top: 12px !important;
            padding: 14px 16px !important;
          }

          .dashboard-page .ai-panel .ai-recommendation span {
            font-size: 10px !important;
          }

          .dashboard-page .ai-panel .ai-recommendation p {
            font-size: 12px !important;
            line-height: 1.45 !important;
          }
        }

        @media (max-width: 900px) {
          .dashboard-page .dashboard-map-grid {
            align-items: stretch !important;
          }

          .dashboard-page .dashboard-map-grid > .ai-panel {
            height: auto !important;
            min-height: 0 !important;
            align-self: stretch !important;
          }
        }


        /* =========================================================
           AI RESOURCE ALLOCATION — READABILITY / LIGHT THEME FIX
           Scoped only to the allocation intelligence panel.
           ========================================================= */
        .dashboard-page .allocation-intelligence-panel .allocation-label {
          font-size: 15px;
          font-weight: 900;
          letter-spacing: 1.1px;
        }

        .dashboard-page .allocation-intelligence-panel h2 {
          font-size: 34px;
          font-weight: 900;
          line-height: 1.18;
        }

        .dashboard-page .allocation-intelligence-panel .allocation-subtitle {
          font-size: 16px;
          font-weight: 600;
        }

        .dashboard-page .allocation-intelligence-panel .allocation-action {
          min-height: 48px;
          padding: 0 20px;
          font-size: 16px;
          font-weight: 900;
        }

        .dashboard-page .allocation-intelligence-panel .allocation-metric span {
          font-size: 15px;
          font-weight: 900;
          letter-spacing: 1px;
        }

        .dashboard-page .allocation-intelligence-panel .allocation-metric strong {
          font-size: 32px;
          font-weight: 900;
        }

        .dashboard-page .allocation-intelligence-panel .allocation-metric small {
          font-size: 15px;
          font-weight: 600;
        }

        .dashboard-page .allocation-intelligence-panel .allocation-progress-area {
          margin-top: 18px;
          padding: 15px 16px 16px;
          border: 1px solid rgba(148, 163, 184, 0.30);
          border-radius: 12px;
        }

        .dashboard-page .allocation-intelligence-panel .allocation-progress-heading {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          margin-bottom: 10px;
        }

        .dashboard-page .allocation-intelligence-panel .allocation-progress-heading > div {
          display: flex;
          align-items: baseline;
          gap: 9px;
          min-width: 0;
        }

        .dashboard-page .allocation-intelligence-panel .allocation-progress-heading > div span {
          color: #64748b;
          font-size: 13px;
          font-weight: 900;
          letter-spacing: 1px;
          white-space: nowrap;
        }

        .dashboard-page .allocation-intelligence-panel .allocation-progress-heading > div strong {
          color: #7c3aed;
          font-size: 24px;
          font-weight: 900;
          line-height: 1;
          white-space: nowrap;
        }

        .dashboard-page .allocation-intelligence-panel .allocation-progress-heading > span {
          color: #334155;
          font-size: 17px;
          font-weight: 800;
          line-height: 1.35;
          text-align: right;
          white-space: nowrap;
          font-variant-numeric: tabular-nums;
        }

        .dashboard-page .allocation-intelligence-panel .allocation-progress-track {
          position: relative;
          width: 100%;
          height: 14px;
          min-height: 14px;
          overflow: hidden;
          border-radius: 999px;
          background: #cbd5e1;
          border: 1px solid #94a3b8;
        }

        .dashboard-page .allocation-intelligence-panel .allocation-progress-fill {
          display: block;
          height: 100%;
          min-width: 0;
          border-radius: inherit;
          background: #7c3aed !important;
          box-shadow: 0 0 8px rgba(124, 58, 237, 0.35);
        }

        body.light-theme .dashboard-page .allocation-intelligence-panel .allocation-progress-area {
          border-color: #cbd5e1;
          background: #f8fafc;
        }

        body.light-theme .dashboard-page .allocation-intelligence-panel .allocation-progress-heading > div span {
          color: #475569;
        }

        body.light-theme .dashboard-page .allocation-intelligence-panel .allocation-progress-heading > div strong {
          color: #6d28d9 !important;
          font-size: 25px;
          font-weight: 900;
        }

        body.light-theme .dashboard-page .allocation-intelligence-panel .allocation-progress-heading > span {
          color: #0f172a !important;
          font-size: 17px;
          font-weight: 850;
        }

        body.light-theme .dashboard-page .allocation-intelligence-panel .allocation-progress-track {
          background: #cbd5e1 !important;
          border: 1px solid #94a3b8 !important;
        }

        body.light-theme .dashboard-page .allocation-intelligence-panel .allocation-progress-fill {
          background: #7c3aed !important;
          box-shadow: 0 0 8px rgba(124, 58, 237, 0.35) !important;
        }

        @media (max-width: 800px) {
          .dashboard-page .allocation-intelligence-panel h2 {
            font-size: 27px;
          }

          .dashboard-page .allocation-intelligence-panel .allocation-progress-heading {
            align-items: flex-start;
            flex-direction: column;
            gap: 6px;
          }

          .dashboard-page .allocation-intelligence-panel .allocation-progress-heading > span {
            text-align: left;
            white-space: normal;
          }
        }

        @media (max-width: 520px) {
          .dashboard-page .allocation-intelligence-panel h2 {
            font-size: 24px;
          }

          .dashboard-page .allocation-intelligence-panel .allocation-metric strong {
            font-size: 27px;
          }
        }

      `}</style>

      <div className="dashboard-page">

        <div className="dashboard-heading">
          <div>
            <span className="eyebrow">
              NATIONAL RESPONSE OVERVIEW
            </span>

            <h1>Command Center</h1>

            <p>
              Real-time disaster response intelligence
              across India
            </p>
          </div>

          <div className="dashboard-heading-actions">
            <div className="dashboard-sync-meta">
              <span className="system-status">
                <span className="status-pulse"></span>
                System Operational
              </span>
            </div>

            <button
              type="button"
              className={`dashboard-refresh-button ${refreshing ? "is-refreshing" : ""}`}
              onClick={() => loadDashboard({ refresh: true })}
              disabled={refreshing}
              aria-label="Refresh dashboard data"
            >
              <RefreshCcwDot size={17} strokeWidth={2.4} color={isDarkTheme ? "#f8fafc" : "#2563eb"} />
              <span>{refreshing ? "Refreshing…" : "Refresh Data"}</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="dashboard-error">
            {error}
          </div>
        )}

        {!isAnalyticsPage && (
          <>
            <div className="dashboard-kpis">

              <DashboardCard
                title="Active Disaster Zones"
                value={formatNumber(activeZones)}
                subtitle="Monitoring across India"
              />

              <DashboardCard
                title="Affected Population"
                value={formatNumber(
                  affectedPopulation
                )}
                subtitle="People currently affected"
              />

              <DashboardCard
                title="Available Resource Records"
                value={formatNumber(
                  totalResources
                )}
                subtitle="Depot-wise inventory records"
              />

              <DashboardCard
                title="Response Teams"
                value={formatNumber(
                  totalTeams
                )}
                subtitle="Emergency teams"
              />

              <DashboardCard
                title="Relief Depots"
                value={formatNumber(
                  totalDepots
                )}
                subtitle="Active operational depots"
              />

            </div>

            <div className="dashboard-command-strip">
              <div className="dashboard-command-context">
                <span className="dashboard-command-kicker">ACTIVE DECISION CONTEXT</span>
                <strong>{aiZoneName}, {aiZoneState}</strong>
                <span>
                  {aiRiskLevel} risk · {aiRiskScore}% AI score · {formatNumber(aiPopulation)} affected
                </span>
              </div>

              <div className="dashboard-command-actions">
                <button
                  type="button"
                  className="dashboard-command-button primary"
                  onClick={() => {
                    const target = document.querySelector(".demand-intelligence-panel");
                    target?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }}
                >
                  Demand Intelligence
                </button>
                <Link to="/map" className="dashboard-command-button">
                  Live Map →
                </Link>
                <Link to="/allocation" className="dashboard-command-button">
                  Allocation →
                </Link>
              </div>
            </div>

            <div className="dashboard-grid dashboard-map-grid">

              <section className="dashboard-panel map-preview">

                <div className="panel-header">

                  <div>
                    <span className="panel-label">
                      LIVE OPERATIONS
                    </span>

                    <h2>
                      India Satellite Map
                    </h2>
                  </div>

                </div>

                <div
                  className="map-preview-container"
                  style={{
                    position: "relative",
                    width: "100%",
                    height: "420px",
                    overflow: "hidden",
                    borderRadius: "14px",
                    border: "1px solid #dbe5f2",
                    background: "#0b1220",
                  }}
                >
                  <MapContainer
                    center={[22.5, 79.0]}
                    zoom={4.35}
                    minZoom={4.35}
                    maxZoom={4.35}
                    zoomControl={false}
                    dragging={false}
                    scrollWheelZoom={false}
                    doubleClickZoom={false}
                    touchZoom={false}
                    boxZoom={false}
                    keyboard={false}
                    attributionControl={true}
                    maxBounds={[
                      [7.0, 68.0],
                      [37.0, 97.5],
                    ]}
                    maxBoundsViscosity={1.0}
                    style={{
                      width: "100%",
                      height: "100%",
                      cursor: "default",
                    }}
                  >
                    <TileLayer
                      url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
                      attribution="Tiles © Esri"
                    />

                    {mapZones.map((zone, index) => {
                      const color = mapRiskColors[zone.severity];

                      return (
                        <CircleMarker
                          key={index}
                          center={[zone.lat, zone.lng]}
                          radius={7}
                          pathOptions={{
                            color: "#ffffff",
                            fillColor: color,
                            fillOpacity: 1,
                            weight: 3,
                          }}
                        />
                      );
                    })}
                  </MapContainer>

                  <div
                    style={{
                      position: "absolute",
                      right: "18px",
                      bottom: "18px",
                      zIndex: 1000,
                      minWidth: "125px",
                      padding: "12px 14px",
                      borderRadius: "10px",
                      background: "rgba(15, 23, 42, 0.90)",
                      border: "1px solid rgba(255,255,255,0.22)",
                      boxShadow: "0 8px 24px rgba(0,0,0,0.25)",
                      color: "#ffffff",
                      backdropFilter: "blur(6px)",
                    }}
                  >
                    <div
                      style={{
                        fontSize: "13px",
                        fontWeight: 800,
                        letterSpacing: "0.08em",
                        marginBottom: "9px",
                        color: "#cbd5e1",
                      }}
                    >
                      ZONE RISK
                    </div>

                    <div style={{ display: "grid", gap: "7px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12px", fontWeight: 700 }}>
                        <span style={{ width: "9px", height: "9px", borderRadius: "50%", background: "#ef4444", display: "inline-block", boxShadow: "0 0 0 3px rgba(239,68,68,0.18)" }} />
                        HIGH
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12px", fontWeight: 700 }}>
                        <span style={{ width: "9px", height: "9px", borderRadius: "50%", background: "#f97316", display: "inline-block", boxShadow: "0 0 0 3px rgba(249,115,22,0.18)" }} />
                        MEDIUM
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12px", fontWeight: 700 }}>
                        <span style={{ width: "9px", height: "9px", borderRadius: "50%", background: "#22c55e", display: "inline-block", boxShadow: "0 0 0 3px rgba(34,197,94,0.18)" }} />
                        LOW
                      </div>
                    </div>
                  </div>
                </div>

                <div className="map-operations-strip">

                  <div className="map-operations-header">

                    <div>
                      <span className="map-operations-label">
                        LIVE MAP INTELLIGENCE
                      </span>

                      <strong>
                        India Disaster Coverage
                      </strong>
                    </div>

                    <span className="map-operations-status">
                      <i />
                      LIVE
                    </span>

                  </div>

                  <div className="map-operations-metrics">

                    <div className="map-operation-metric">
                      <span>ACTIVE ZONES</span>

                      <strong>
                        {formatNumber(mapActiveZones)}
                      </strong>

                      <small>
                        Currently monitored
                      </small>
                    </div>

                    <div className="map-operation-metric">
                      <span>HIGH RISK</span>

                      <strong className="map-high-value">
                        {formatNumber(mapHighRisk)}
                      </strong>

                      <small>
                        Immediate attention
                      </small>
                    </div>

                    <div className="map-operation-metric">
                      <span>MEDIUM RISK</span>

                      <strong className="map-medium-value">
                        {formatNumber(mapMediumRisk)}
                      </strong>

                      <small>
                        Under monitoring
                      </small>
                    </div>

                    <div className="map-operation-metric">
                      <span>LOW RISK</span>

                      <strong className="map-low-value">
                        {formatNumber(mapLowRisk)}
                      </strong>

                      <small>
                        Stable zones
                      </small>
                    </div>

                  </div>

                  <div className="map-operations-footer">

                    <span>
                      ZONE MARKERS
                    </span>

                    <div className="map-zone-legend">

                      <span>
                        <i className="map-legend-dot high" />
                        HIGH
                      </span>

                      <span>
                        <i className="map-legend-dot medium" />
                        MEDIUM
                      </span>

                      <span>
                        <i className="map-legend-dot low" />
                        LOW
                      </span>

                    </div>

                    <span className="map-sync-status">
                      Operational coverage · India
                    </span>

                  </div>

                </div>

                <div className="map-coverage-detail">

                  <div className="map-coverage-detail-header">
                    <div>
                      <span>OPERATIONAL COVERAGE</span>
                      <strong>Live Zone Risk Summary</strong>
                    </div>

                    <span className="map-coverage-count">
                      {mapZones.length} zones tracked
                    </span>
                  </div>

                  <div className="map-coverage-body">

                    <div className="map-coverage-bars">

                      <div className="map-coverage-bar-row">
                        <div>
                          <span>
                            <i className="map-coverage-dot high" />
                            HIGH RISK
                          </span>
                          <strong>{mapHighRiskPct}%</strong>
                        </div>

                        <div className="map-coverage-track">
                          <span
                            className="high"
                            style={{ width: `${mapHighRiskPct}%` }}
                          />
                        </div>
                      </div>

                      <div className="map-coverage-bar-row">
                        <div>
                          <span>
                            <i className="map-coverage-dot medium" />
                            MEDIUM RISK
                          </span>
                          <strong>{mapMediumRiskPct}%</strong>
                        </div>

                        <div className="map-coverage-track">
                          <span
                            className="medium"
                            style={{ width: `${mapMediumRiskPct}%` }}
                          />
                        </div>
                      </div>

                      <div className="map-coverage-bar-row">
                        <div>
                          <span>
                            <i className="map-coverage-dot low" />
                            LOW RISK
                          </span>
                          <strong>{mapLowRiskPct}%</strong>
                        </div>

                        <div className="map-coverage-track">
                          <span
                            className="low"
                            style={{ width: `${mapLowRiskPct}%` }}
                          />
                        </div>
                      </div>

                    </div>

                    <div className="map-selected-zone-card">

                      <span>SELECTED AI ZONE</span>

                      <strong>
                        {aiZoneName}, {aiZoneState}
                      </strong>

                      <div className="map-selected-zone-meta">
                        <em className={aiRiskLevel.toLowerCase()}>
                          {aiRiskLevel} RISK
                        </em>

                        <b>{aiRiskScore}% AI SCORE</b>
                      </div>

                    </div>

                  </div>

                  <div className="map-coverage-footer">
                    <span>
                      Select a zone from AI Risk Intelligence to update the
                      decision-support context.
                    </span>

                    <span className="map-coverage-live">
                      <i />
                      LIVE BACKEND DATA
                    </span>
                  </div>

                  <div className="map-live-zone-status">

                    <div className="map-live-zone-status-header">
                      <div>
                        <span>LIVE ZONE STATUS</span>
                        <strong>Active Zone Risk Signals</strong>
                      </div>

                      <span>
                        {mapLiveZoneSummary.length} priority signals
                      </span>
                    </div>

                    <div className="map-live-zone-grid">
                      {mapLiveZoneSummary.map((zone) => {
                        const level = getZoneRiskLevel(zone);
                        const riskClass = getRiskClassName(level);
                        const score = getZoneScore(zone);

                        return (
                          <button
                            key={getAiZoneKey(zone)}
                            type="button"
                            className={`map-live-zone-chip ${riskClass}`}
                            onClick={() => {
                              setSelectedAiZoneKey(getAiZoneKey(zone));
                            }}
                            title={`Select ${getZoneDisplayName(zone)} for AI decision support`}
                          >
                            <span className="map-live-zone-chip-top">
                              <span>
                                <i />
                                {getZoneDisplayName(zone)}
                              </span>

                              <strong>{score}%</strong>
                            </span>

                            <span className="map-live-zone-chip-bottom">
                              {getZoneDisplayState(zone)}
                              <em>{level}</em>
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="map-live-zone-monitoring-summary">
                      <div className="map-live-zone-summary-heading">
                        <span>LIVE COVERAGE</span>
                        <small>India-wide operational monitoring</small>
                      </div>

                      <div className="map-live-zone-summary-stats">
                        <div className="map-live-zone-summary-stat total">
                          <strong>{mapLiveZoneSummary.length}</strong>
                          <span>ACTIVE ZONES</span>
                        </div>
                        <div className="map-live-zone-summary-stat high">
                          <strong>{mapLiveZoneSummary.filter((zone) => getZoneRiskLevel(zone) === "HIGH").length}</strong>
                          <span>HIGH RISK</span>
                        </div>
                        <div className="map-live-zone-summary-stat medium">
                          <strong>{mapLiveZoneSummary.filter((zone) => getZoneRiskLevel(zone) === "MEDIUM").length}</strong>
                          <span>MEDIUM RISK</span>
                        </div>
                        <div className="map-live-zone-summary-stat low">
                          <strong>{mapLiveZoneSummary.filter((zone) => getZoneRiskLevel(zone) === "LOW").length}</strong>
                          <span>LOW RISK</span>
                        </div>
                      </div>
                    </div>

                  </div>

                </div>

              </section>

              <section className={`dashboard-panel ai-panel ${isDarkTheme ? "theme-dark" : "theme-light"}`}>

                <div className="panel-header">

                  <div>
                    <span className="panel-label">
                      AI INTELLIGENCE
                    </span>

                    <h2>
                      India Risk Overview
                    </h2>
                  </div>

                  <span className="ai-badge">
                    AI
                  </span>

                </div>

                <div className="risk-summary">

                  <div className="risk-item">
                    <span className="risk-dot high"></span>
                    <div>
                      <strong>{highRisk}</strong>
                      <span>High Risk</span>
                    </div>
                  </div>

                  <div className="risk-item">
                    <span className="risk-dot medium"></span>
                    <div>
                      <strong>{mediumRisk}</strong>
                      <span>Medium Risk</span>
                    </div>
                  </div>

                  <div className="risk-item">
                    <span className="risk-dot low"></span>
                    <div>
                      <strong>{lowRisk}</strong>
                      <span>Low Risk</span>
                    </div>
                  </div>

                </div>

                <div className="ai-risk-intelligence">

                  <div className="ai-risk-intelligence-header">
                    <div>
                      <span className="ai-section-kicker">AI RISK INTELLIGENCE</span>
                      <h3>
                        {aiZoneName}, {aiZoneState}
                      </h3>
                      <span className={`ai-zone-level ${aiRiskLevel.toLowerCase()}`}>
                        {aiRiskLevel} RISK
                      </span>
                    </div>

                    <Link to="/map" className="ai-live-map-link">
                      Live Map →
                    </Link>
                  </div>

                  <div className="ai-zone-score-list">
                    <div className="ai-zone-score-list-header">
                      <span>ALL ACTIVE ZONE SCORES</span>
                      <small>Click a zone to view its AI analysis</small>
                    </div>

                    <div className="ai-zone-score-grid">
                      {activeAiZones.map((zone) => {
                        const zoneKey = getAiZoneKey(zone);
                        const zoneScore = Math.min(
                          100,
                          Math.max(
                            0,
                            Math.round(Number(zone?.severity_score ?? 0) * 10)
                          )
                        );

                        const zoneLevel = String(
                          zone?.severity || "LOW"
                        ).toUpperCase();

                        const isSelected = zoneKey === selectedAiZoneKey;

                        return (
                          <button
                            type="button"
                            key={zoneKey}
                            className={`ai-zone-score-card ${isSelected ? "selected" : ""
                              }`}
                            onClick={() => {
                              setSelectedAiZoneKey(zoneKey);
                            }}
                            aria-pressed={isSelected}
                          >
                            <div className="ai-zone-score-card-top">
                              <span>
                                {zone?.name || "Unnamed Zone"}
                              </span>

                              <strong className={`ai-zone-score-value ${zoneLevel.toLowerCase()}`}>
                                {zoneScore}%
                              </strong>
                            </div>

                            <div className="ai-zone-score-bar">
                              <span
                                className={zoneLevel.toLowerCase()}
                                style={{ width: `${zoneScore}%` }}
                              />
                            </div>

                            <div className="ai-zone-score-card-bottom">
                              <small>
                                {zone?.state || "Unknown State"}
                              </small>

                              <em className={zoneLevel.toLowerCase()}>
                                {zoneLevel}
                              </em>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="ai-score-block">
                    <div className="ai-score-header">
                      <span>AI RISK SCORE</span>
                      <strong>{aiRiskScore}%</strong>
                    </div>

                    <div className="ai-score-track" aria-label={`AI risk score ${aiRiskScore}%`}>
                      <span
                        className="ai-score-fill"
                        style={{ width: `${aiRiskScore}%` }}
                      ></span>
                    </div>
                  </div>

                  <div className="ai-risk-reasons">
                    <div className="ai-reasons-title">
                      WHY IS THIS ZONE RISKY?
                    </div>

                    <div className="ai-reason-grid">
                      <div className="ai-reason-item">
                        <span>Population</span>
                        <strong>{formatNumber(aiPopulation)}</strong>
                      </div>

                      <div className="ai-reason-item">
                        <span>Severity</span>
                        <strong className="high-value">{aiRiskLevel}</strong>
                      </div>

                      <div className="ai-reason-item">
                        <span>Historical Risk</span>
                        <strong className={aiHistoricalRisk.toLowerCase() + "-value"}>
                          {aiHistoricalRisk}
                        </strong>
                      </div>

                      <div className="ai-reason-item">
                        <span>Resource Shortage</span>
                        <strong className={aiResourceShortage === "YES" ? "yes-value" : "no-value"}>
                          {aiResourceShortage}
                        </strong>
                      </div>
                    </div>
                  </div>

                  <div className="ai-analysis-box">
                    <div className="ai-analysis-label">AI ANALYSIS</div>
                    <p>{aiRiskExplanation}</p>
                  </div>

                  <div className="ai-operational-impact">
                    <div className="ai-operational-impact-header">
                      <div>
                        <span>OPERATIONAL IMPACT</span>
                        <strong>Response Readiness Assessment</strong>
                      </div>
                      <em className={aiRiskLevel.toLowerCase()}>
                        {aiRiskLevel} PRIORITY
                      </em>
                    </div>

                    <div className="ai-operational-impact-grid">
                      <div className="ai-operational-impact-card">
                        <span>POPULATION EXPOSURE</span>
                        <strong>{formatNumber(aiPopulation)}</strong>
                      </div>

                      <div className="ai-operational-impact-card">
                        <span>RESOURCE READINESS</span>
                        <strong className={aiResourceShortage === "YES" ? "alert" : "ready"}>
                          {aiResourceShortage === "YES" ? "SHORTAGE" : "READY"}
                        </strong>
                      </div>

                      <div className="ai-operational-impact-card">
                        <span>RESPONSE PRIORITY</span>
                        <strong>{aiRiskLevel === "HIGH" ? "IMMEDIATE" : "MONITOR"}</strong>
                      </div>
                    </div>

                    <div className="ai-key-impact-areas">
                      <span className="ai-key-impact-title">KEY IMPACT AREAS</span>

                      <div className="ai-key-impact-list">
                        <div className="ai-key-impact-item population">
                          <div className="ai-key-impact-icon">
                            <Users size={17} strokeWidth={2.2} />
                          </div>

                          <div className="ai-key-impact-content">
                            <strong>High Population Density</strong>
                          </div>
                        </div>

                        <div className="ai-key-impact-item resources">
                          <div className="ai-key-impact-icon">
                            <Package size={17} strokeWidth={2.2} />
                          </div>

                          <div className="ai-key-impact-content">
                            <strong>Resource Constraints</strong>
                          </div>
                        </div>

                        <div className="ai-key-impact-item infrastructure">
                          <div className="ai-key-impact-icon">
                            <Building2 size={17} strokeWidth={2.2} />
                          </div>

                          <div className="ai-key-impact-content">
                            <strong>Infrastructure Risk</strong>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="ai-response-priority-row">
                      <span>RESPONSE FOCUS</span>
                      <div>
                        <b>Medical Support</b>
                        <b>Shelter Capacity</b>
                        <b>Rescue Readiness</b>
                      </div>
                    </div>
                  </div>

                </div>

                <div className="ai-recommendation">
                  <span>AI RECOMMENDATION</span>
                  <p>
                    Prioritize medical and shelter resources for high-risk zones.
                  </p>
                </div>

              </section>

            </div>

          </>
        )}

        {isAnalyticsPage && (
          <>
            <section className="dashboard-panel demand-intelligence-panel">
              <div className="demand-intelligence-header">
                <div>
                  <span className="panel-label">AI DEMAND FORECAST</span>
                  <h2>Demand Intelligence</h2>
                  <p>Live resource demand forecast for the selected disaster zone</p>
                </div>

                <span className="demand-intelligence-live">
                  {demandPredictionLoading ? "UPDATING" : demandPrediction ? "LIVE" : "WAITING"}
                </span>
              </div>

              <div className="demand-intelligence-zone-selector">
                <div className="demand-zone-selector-copy">
                  <span>SELECT ZONE</span>
                  <strong>Choose a zone to view its demand forecast and vulnerability impact</strong>
                </div>

                <select
                  value={selectedAiZoneKey || ""}
                  onChange={(event) => setSelectedAiZoneKey(event.target.value || null)}
                  className="demand-zone-selector"
                  aria-label="Select zone for demand intelligence"
                  disabled={activeAiZones.length === 0}
                >
                  {activeAiZones.length === 0 ? (
                    <option value="">No active zones available</option>
                  ) : (
                    activeAiZones.map((zone) => (
                      <option key={getAiZoneKey(zone)} value={getAiZoneKey(zone)}>
                        {zone?.name || "Unnamed Zone"} — {zone?.state || "Unknown State"}
                      </option>
                    ))
                  )}
                </select>
              </div>

              {activeAiZones.length === 0 ? (
                <div className="demand-zone-empty">No active zones available for demand forecasting.</div>
              ) : (
                <>
                  <div className="demand-selected-zone-context">
                    <strong>{aiZoneName}, {aiZoneState}</strong>
                    <span>{String(aiRiskLevel).toUpperCase()} RISK</span>
                  </div>

                  <div className="demand-zone-metrics demand-selected-zone-metrics">
                    <div>
                      <span>FOOD PACKETS</span>
                      <strong>
                        {demandPrediction
                          ? formatNumber(selectedDemand.food_needed)
                          : demandPredictionLoading ? "Loading…" : "—"}
                      </strong>
                    </div>
                    <div>
                      <span>WATER (LITERS)</span>
                      <strong>
                        {demandPrediction
                          ? formatNumber(selectedDemand.water_needed)
                          : demandPredictionLoading ? "Loading…" : "—"}
                      </strong>
                    </div>
                    <div>
                      <span>MEDICAL KITS</span>
                      <strong>
                        {demandPrediction
                          ? formatNumber(selectedDemand.medical_needed)
                          : demandPredictionLoading ? "Loading…" : "—"}
                      </strong>
                    </div>
                    <div>
                      <span>SHELTER CAPACITY</span>
                      <strong>
                        {demandPrediction
                          ? formatNumber(selectedDemand.shelter_needed)
                          : demandPredictionLoading ? "Loading…" : "—"}
                      </strong>
                    </div>
                  </div>

                  <div
                    className="demand-selected-zone-range"
                    style={{
                      marginTop: "12px",
                      padding: "12px",
                      border: isDarkTheme
                        ? "1px solid #1e293b"
                        : "1px solid #e2e8f0",
                      borderRadius: "10px",
                      background: isDarkTheme ? "rgba(15, 23, 42, 0.55)" : "#f8fafc",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "10px",
                        marginBottom: "9px",
                      }}
                    >
                      <span
                        style={{
                          color: isDarkTheme ? "#94a3b8" : "#64748b",
                          fontSize: "11px",
                          fontWeight: 800,
                          letterSpacing: "0.8px",
                        }}
                      >
                        95% PREDICTION RANGE
                      </span>
                      <span
                        style={{
                          color: isDarkTheme ? "#60a5fa" : "#2563eb",
                          fontSize: "11px",
                          fontWeight: 800,
                        }}
                      >
                        {predictionConfidence != null
                          ? `${predictionConfidence}% CONFIDENCE`
                          : "CONFIDENCE —"}
                      </span>
                    </div>

                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
                        gap: "8px",
                      }}
                    >
                      {[
                        ["Food", selectedPredictionInterval.food],
                        ["Water", selectedPredictionInterval.water],
                        ["Medical", selectedPredictionInterval.medical],
                        ["Shelter", selectedPredictionInterval.shelter],
                      ].map(([label, range]) => (
                        <div
                          key={label}
                          style={{
                            minWidth: 0,
                            padding: "8px",
                            borderRadius: "8px",
                            background: isDarkTheme ? "rgba(2, 6, 23, 0.45)" : "#ffffff",
                          }}
                        >
                          <span
                            style={{
                              display: "block",
                              color: "#64748b",
                              fontSize: "10px",
                              fontWeight: 800,
                              letterSpacing: "0.5px",
                            }}
                          >
                            {label}
                          </span>
                          <strong
                            style={{
                              display: "block",
                              marginTop: "4px",
                              color: isDarkTheme ? "#e2e8f0" : "#1e293b",
                              fontSize: "12px",
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {range
                              ? `${formatNumber(range.lower)} – ${formatNumber(range.upper)}`
                              : "—"}
                          </strong>
                        </div>
                      ))}
                    </div>
                  </div>

                </>
              )}
            </section>


            <section className="dashboard-panel demand-recalibration-panel">
              <div className="panel-header demand-recalibration-header">
                <div>
                  <span className="panel-label">LIVE DEMAND ENGINE</span>
                  <h2>Live Demand Recalibration</h2>
                </div>
                <span className={`demand-recalibration-live ${String(recalculationStatus).toLowerCase()}`}>
                  {demandPredictionLoading ? "RECALCULATING" : recalculationStatus === "UPDATED" ? "UPDATED" : recalculationStatus === "SCENARIOS_READY" ? "SCENARIO READY" : recalculationStatus === "INITIALIZED" ? "READY" : "WAITING"}
                </span>
              </div>

              <div className="demand-recalibration-assessment">
                <div>
                  <span>LATEST ASSESSMENT</span>
                  <strong>{aiZoneName}, {aiZoneState}</strong>
                  <small>{aiRiskLevel} risk · {demandPrediction ? "Live demand forecast available" : "Waiting for forecast"}</small>
                </div>
                <div className="demand-recalibration-assessment-meta">
                  <span>TRIGGER</span>
                  <strong>{selectedRecalibrationScenario ? "Scenario change" : recalculationStatus === "UPDATED" ? "New assessment" : "Latest assessment"}</strong>
                </div>
              </div>

              <div className="demand-recalibration-comparison">
                <div className="demand-recalibration-demand-block previous">
                  <div className="demand-recalibration-block-header">
                    <div>
                      <span
                        style={{
                          color: isDarkTheme ? "#e2e8f0" : "#334155",
                          fontSize: "15px",
                          fontWeight: 900,
                          letterSpacing: "0.9px",
                          opacity: 1,
                        }}
                      >
                        PREVIOUS DEMAND
                      </span>
                      <small
                        style={{
                          color: isDarkTheme ? "#cbd5e1" : "#475569",
                          fontSize: "13px",
                          fontWeight: 650,
                          opacity: 1,
                        }}
                      >
                        Before recalculation
                      </small>
                    </div>
                  </div>
                  <div className="demand-recalibration-values">
                    <div><span>FOOD</span><strong>{previousDemand ? formatNumber(previousDemand.food_needed) : "—"}</strong></div>
                    <div><span>WATER</span><strong>{previousDemand ? formatNumber(previousDemand.water_needed) : "—"}</strong></div>
                    <div><span>MEDICAL</span><strong>{previousDemand ? formatNumber(previousDemand.medical_needed) : "—"}</strong></div>
                    <div><span>SHELTER</span><strong>{previousDemand ? formatNumber(previousDemand.shelter_needed) : "—"}</strong></div>
                  </div>
                </div>

                <div className="demand-recalibration-arrow" aria-hidden="true">→</div>

                <div className="demand-recalibration-demand-block updated">
                  <div className="demand-recalibration-block-header">
                    <div>
                      <span
                        style={{
                          color: isDarkTheme ? "#38bdf8" : "#0284c7",
                          fontSize: "15px",
                          fontWeight: 900,
                          letterSpacing: "0.9px",
                          opacity: 1,
                        }}
                      >
                        UPDATED DEMAND
                      </span>
                      <small
                        style={{
                          color: isDarkTheme ? "#cbd5e1" : "#475569",
                          fontSize: "13px",
                          fontWeight: 650,
                          opacity: 1,
                        }}
                      >
                        After recalculation
                      </small>
                    </div>
                  </div>
                  <div className="demand-recalibration-values">
                    <div><span>FOOD</span><strong>{updatedDemand ? formatNumber(updatedDemand.food_needed) : "—"}</strong></div>
                    <div><span>WATER</span><strong>{updatedDemand ? formatNumber(updatedDemand.water_needed) : "—"}</strong></div>
                    <div><span>MEDICAL</span><strong>{updatedDemand ? formatNumber(updatedDemand.medical_needed) : "—"}</strong></div>
                    <div><span>SHELTER</span><strong>{updatedDemand ? formatNumber(updatedDemand.shelter_needed) : "—"}</strong></div>
                  </div>
                </div>
              </div>

              <div className="demand-recalibration-status">
                <div><span>RECALCULATION STATUS</span><strong>{demandPredictionLoading ? "Demand recalculation in progress…" : recalculationStatus === "UPDATED" ? "Demand successfully updated" : recalculationStatus === "SCENARIOS_READY" ? "Scenario results ready for live-demand update" : recalculationStatus === "INITIALIZED" ? "Latest assessment loaded" : "Waiting for recalculation"}</strong></div>
                <div><span>EVIDENCE</span><strong>{recalculationReason}</strong></div>
              </div>

              <div className="demand-recalibration-last-updated">
                <span>LAST UPDATED</span>
                <strong>{demandRecalculatedAt ? demandRecalculatedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "Waiting"}</strong>
              </div>

              <button type="button" className="demand-recalibration-action" disabled={demandPredictionLoading || !(aiZone?.id ?? aiZone?.zone_id)} onClick={async () => {
                const zoneId = aiZone?.id ?? aiZone?.zone_id;
                if (!zoneId) return;
                try {
                  setDemandPredictionLoading(true);
                  setRecalculationStatus("RECALCULATING");
                  setRecalculationReason("Refreshing the latest assessment from the prediction service");
                  const currentDemand = normalizeDemand(demandPrediction);
                  const response = await fetch(`http://127.0.0.1:8000/predict/demand/${zoneId}`, { method: "POST", headers: { Accept: "application/json" } });
                  if (!response.ok) throw new Error(`Demand recalculation failed: ${response.status}`);
                  const data = await response.json();
                  setPreviousDemand(currentDemand);
                  setUpdatedDemand(normalizeDemand(data));
                  setDemandPrediction(data);
                  setSelectedRecalibrationScenario(null);
                  setRecalculationStatus("UPDATED");
                  setRecalculationReason("Latest assessment refreshed from prediction service");
                  setDemandRecalculatedAt(new Date());
                } catch (error) {
                  console.error("Demand recalculation error:", error);
                  setRecalculationStatus("FAILED");
                  setRecalculationReason(error?.message || "Demand recalculation failed");
                } finally {
                  setDemandPredictionLoading(false);
                }
              }}>
                Recalculate Latest Assessment →
              </button>
            </section>

            <section className="dashboard-panel vulnerability-impact-panel">
              <div className="panel-header">
                <div>
                  <span className="panel-label">VULNERABILITY IMPACT</span>
                  <h2>Vulnerability Impact</h2>
                  <p>
                    Vulnerability factors and their effect on resource demand for the selected zone
                  </p>
                </div>

                <span className="demand-intelligence-live">
                  {demandPrediction ? "ACTIVE" : "WAITING"}
                </span>
              </div>

              <div className="vulnerability-flow">
                <div className="vulnerability-flow-node">
                  <strong>Vulnerability Factors</strong>
                  <small>Population sensitivity indicators</small>
                </div>

                <div className="vulnerability-flow-arrow">→</div>

                <div className="vulnerability-flow-node">
                  <strong>Vulnerability Score</strong>
                  <small>
                    {demandPrediction?.vulnerability_score != null
                      ? Number(demandPrediction.vulnerability_score).toFixed(4)
                      : "—"}
                  </small>
                </div>

                <div className="vulnerability-flow-arrow">→</div>

                <div className="vulnerability-flow-node">
                  <strong>Demand Adjustment</strong>
                  <small>
                    {vulnerabilityAdjustmentPercent != null
                      ? `+${Number(vulnerabilityAdjustmentPercent).toFixed(2)}%`
                      : "—"}
                  </small>
                </div>

                <div className="vulnerability-flow-arrow">→</div>

                <div className="vulnerability-flow-node">
                  <strong>Adjusted Demand</strong>
                  <small>Final AI resource requirement</small>
                </div>
              </div>

              <div className="vulnerability-factor-grid">
                <div className="vulnerability-factor-card">
                  <span>CHILDREN</span>
                  <strong>
                    {vulnerabilityFactors.children_percent != null
                      ? `${Number(vulnerabilityFactors.children_percent).toFixed(1)}%`
                      : "—"}
                  </strong>
                </div>

                <div className="vulnerability-factor-card">
                  <span>ELDERLY</span>
                  <strong>
                    {vulnerabilityFactors.elderly_percent != null
                      ? `${Number(vulnerabilityFactors.elderly_percent).toFixed(1)}%`
                      : "—"}
                  </strong>
                </div>

                <div className="vulnerability-factor-card">
                  <span>MEDICALLY DEPENDENT</span>
                  <strong>
                    {vulnerabilityFactors.medical_dependency_percent != null
                      ? `${Number(vulnerabilityFactors.medical_dependency_percent).toFixed(1)}%`
                      : "—"}
                  </strong>
                </div>

                <div className="vulnerability-factor-card">
                  <span>DISABLED</span>
                  <strong>
                    {vulnerabilityFactors.disabled_percent != null
                      ? `${Number(vulnerabilityFactors.disabled_percent).toFixed(1)}%`
                      : "—"}
                  </strong>
                </div>
              </div>

              <div className="vulnerability-demand-grid">
                <div className="vulnerability-demand-column">
                  <div className="vulnerability-demand-heading">
                    <span>BASE DEMAND</span>
                  </div>

                  <div className="vulnerability-demand-row">
                    <span>Food</span>
                    <strong>{formatNumber(baseDemand.food_needed)}</strong>
                  </div>
                  <div className="vulnerability-demand-row">
                    <span>Water</span>
                    <strong>{formatNumber(baseDemand.water_needed)}</strong>
                  </div>
                  <div className="vulnerability-demand-row">
                    <span>Medical</span>
                    <strong>{formatNumber(baseDemand.medical_needed)}</strong>
                  </div>
                  <div className="vulnerability-demand-row">
                    <span>Shelter</span>
                    <strong>{formatNumber(baseDemand.shelter_needed)}</strong>
                  </div>
                </div>

                <div className="vulnerability-adjustment-center">
                  <span>DEMAND ADJUSTMENT</span>
                  <strong>
                    {vulnerabilityAdjustmentPercent != null
                      ? `+${Number(vulnerabilityAdjustmentPercent).toFixed(2)}%`
                      : "—"}
                  </strong>
                  <small>Vulnerability-weighted increase</small>
                </div>

                <div className="vulnerability-demand-column adjusted">
                  <div className="vulnerability-demand-heading">
                    <span>VULNERABILITY-ADJUSTED DEMAND</span>
                  </div>

                  <div className="vulnerability-demand-row">
                    <span>Food</span>
                    <strong>{formatNumber(adjustedDemand.food_needed)}</strong>
                  </div>
                  <div className="vulnerability-demand-row">
                    <span>Water</span>
                    <strong>{formatNumber(adjustedDemand.water_needed)}</strong>
                  </div>
                  <div className="vulnerability-demand-row">
                    <span>Medical</span>
                    <strong>{formatNumber(adjustedDemand.medical_needed)}</strong>
                  </div>
                  <div className="vulnerability-demand-row">
                    <span>Shelter</span>
                    <strong>{formatNumber(adjustedDemand.shelter_needed)}</strong>
                  </div>
                </div>
              </div>

              <div className="vulnerability-impact-footer">
                <div>
                  <span>VULNERABILITY SCORE</span>
                  <strong>
                    {demandPrediction?.vulnerability_score != null
                      ? Number(demandPrediction.vulnerability_score).toFixed(4)
                      : "—"}
                  </strong>
                </div>

                <div>
                  <span>AFFECTED POPULATION</span>
                  <strong>
                    {formatNumber(demandPrediction?.affected_population_used)}
                  </strong>
                </div>

                <div>
                  <span>POPULATION USED</span>
                  <strong>
                    {formatNumber(demandPrediction?.population_used)}
                  </strong>
                </div>

                <div>
                  <span>PREDICTION CONFIDENCE</span>
                  <strong>
                    {predictionConfidence != null
                      ? `${predictionConfidence}%`
                      : "—"}
                  </strong>
                </div>
              </div>
            </section>

            <section className="dashboard-panel scenario-analysis-panel step7-response-scenarios-panel">
              <div className="scenario-analysis-header">
                <div className="panel-header" style={{ margin: 0 }}>
                  <div>
                    <span className="panel-label">
                      AI RESPONSE SIMULATION
                    </span>

                    <h2>
                      Response Scenarios
                    </h2>

                    <p>
                      Compare three operational response strategies for the selected zone
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  className="scenario-analysis-action"
                  disabled={
                    scenarioLoading ||
                    demandPredictionLoading ||
                    !demandPrediction ||
                    !(aiZone?.id ?? aiZone?.zone_id)
                  }
                  onClick={runScenarioAnalysis}
                >
                  {scenarioLoading
                    ? "CALCULATING SCENARIOS…"
                    : "Run Response Scenarios →"}
                </button>
              </div>

              <div className="scenario-analysis-status">
                {scenarioError ? (
                  <span className="scenario-analysis-error">
                    {scenarioError}
                  </span>
                ) : scenarioLoading ? (
                  <span>
                    Calculating Normal Response, Limited Resources and Delayed Response for{" "}
                    <strong>
                      {aiZoneName}, {aiZoneState}
                    </strong>
                    …
                  </span>
                ) : Object.keys(scenarioResults).length === 3 ? (
                  <span>
                    Three response scenarios ready for{" "}
                    <strong>
                      {aiZoneName}, {aiZoneState}
                    </strong>
                    .
                  </span>
                ) : (
                  <span>
                    Select a zone, configure the response conditions and run the scenarios.
                  </span>
                )}
              </div>

              <div className="step7-scenario-controls">
                <div className="scenario-control step7-scenario-control">
                  <label htmlFor="step7-available-percent">
                    Resource Availability
                  </label>

                  <div className="scenario-control-input">
                    <input
                      id="step7-available-percent"
                      type="number"
                      min="0"
                      max="100"
                      inputMode="decimal"
                      value={scenarioInputs.availablePercent}
                      onChange={(event) => {
                        setScenarioInputs((current) => ({
                          ...current,
                          availablePercent: event.target.value,
                        }));

                        setScenarioResults({});
                        setScenarioError("");
                      }}
                    />

                    <span>%</span>
                  </div>

                  <small>
                    Used by Limited Resources
                  </small>
                </div>

                <div className="scenario-control step7-scenario-control">
                  <label htmlFor="step7-delay-days">
                    Response Delay
                  </label>

                  <div className="scenario-control-input">
                    <input
                      id="step7-delay-days"
                      type="number"
                      min="0"
                      step="1"
                      inputMode="numeric"
                      value={scenarioInputs.delayDays}
                      onChange={(event) => {
                        setScenarioInputs((current) => ({
                          ...current,
                          delayDays: event.target.value,
                        }));

                        setScenarioResults({});
                        setScenarioError("");
                      }}
                    />

                    <span>days</span>
                  </div>

                  <small>
                    Used by Delayed Response
                  </small>
                </div>

              </div>

              <div className="step7-response-scenario-grid">
                {[
                  {
                    key: "normal_response",
                    label: "Normal Response",
                    description:
                      "Current demand forecast",
                    trigger:
                      "Latest demand assessment",
                  },
                  {
                    key: "limited_resources",
                    label: "Limited Resources",
                    description:
                      `${scenarioInputs.availablePercent || "—"}% resources available`,
                    trigger:
                      "Resource availability constraint",
                  },
                  {
                    key: "delayed_response",
                    label: "Delayed Response",
                    description:
                      `${scenarioInputs.delayDays || "—"}-day response delay`,
                    trigger:
                      "Relief delay condition",
                  },
                ].map((scenario, index) => {
                  const result = scenarioResults?.[scenario.key];

                  return (
                    <article
                      className={`step7-response-scenario-card ${result ? "active" : ""
                        }`}
                      key={scenario.key}
                    >
                      <div className="step7-scenario-card-header">
                        <div>
                          <span className="step7-scenario-number">
                            {String(index + 1).padStart(2, "0")}
                          </span>

                          <div>
                            <h3>
                              {scenario.label}
                            </h3>

                            <p>
                              {scenario.description}
                            </p>
                          </div>
                        </div>

                      </div>


                      <div className="scenario-analysis-metrics step7-scenario-metrics">
                        <div className="scenario-analysis-metric">
                          <span>
                            WATER
                          </span>

                          <strong>
                            {result
                              ? formatNumber(normalizeDemand(result).water_needed)
                              : "—"}
                          </strong>
                        </div>

                        <div className="scenario-analysis-metric">
                          <span>
                            FOOD
                          </span>

                          <strong>
                            {result
                              ? formatNumber(normalizeDemand(result).food_needed)
                              : "—"}
                          </strong>
                        </div>

                        <div className="scenario-analysis-metric">
                          <span>
                            MEDICAL
                          </span>

                          <strong>
                            {result
                              ? formatNumber(normalizeDemand(result).medical_needed)
                              : "—"}
                          </strong>
                        </div>

                        <div className="scenario-analysis-metric">
                          <span>
                            SHELTER
                          </span>

                          <strong>
                            {result
                              ? formatNumber(normalizeDemand(result).shelter_needed)
                              : "—"}
                          </strong>
                        </div>
                      </div>

                      <div className="step7-scenario-footer">
                        <span>
                          {result
                            ? "Result ready"
                            : "Run scenarios to calculate result"}
                        </span>

                        {result && (
                          <button
                            type="button"
                            className="scenario-recalibrate-button"
                            disabled={
                              scenarioLoading ||
                              !demandPrediction
                            }
                            onClick={() =>
                              applyScenarioToLiveDemand(
                                scenario.key,
                                scenario.label
                              )
                            }
                          >
                            {selectedRecalibrationScenario === scenario.key &&
                              recalculationStatus === "UPDATED"
                              ? "Applied to Live Demand ✓"
                              : "Apply to Live Demand →"}
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>

            <section className="dashboard-panel zone-resource-forecast-panel">
              <div className="panel-header zone-resource-forecast-header">
                <div>
                  <span className="panel-label">AI RESOURCE FORECAST</span>
                  <h2>Zone-wise Resource Forecast</h2>
                </div>

                <span className="zone-resource-forecast-status">
                  {zoneForecastLoading
                    ? "UPDATING"
                    : Object.keys(zoneForecasts).length > 0
                      ? "LIVE"
                      : "WAITING"}
                </span>
              </div>

              {activeAiZones.length === 0 ? (
                <div className="zone-resource-forecast-loading">
                  No active zones available for resource forecasting.
                </div>
              ) : zoneForecastLoading && Object.keys(zoneForecasts).length === 0 ? (
                <div className="zone-resource-forecast-loading">
                  Loading live zone forecasts…
                </div>
              ) : (
                <div className="zone-resource-forecast-table-wrap">
                  <table className="zone-resource-forecast-table">
                    <thead>
                      <tr>
                        <th scope="col">ZONE</th>
                        <th scope="col">FOOD</th>
                        <th scope="col">WATER</th>
                        <th scope="col">MEDICAL</th>
                        <th scope="col">SHELTER</th>
                        <th scope="col">CONFIDENCE</th>
                        <th scope="col">95% PREDICTION RANGE</th>
                      </tr>
                    </thead>

                    <tbody>
                      {activeAiZones.map((zone) => {
                        const zoneId = String(zone?.id ?? zone?.zone_id ?? "");
                        const forecast = zoneForecasts[zoneId];
                        const demand = forecast?.demand;
                        const predictionInterval = forecast?.predictionInterval;
                        const hasPredictionRange = Boolean(
                          predictionInterval?.food ||
                          predictionInterval?.water ||
                          predictionInterval?.medical ||
                          predictionInterval?.shelter
                        );
                        const hasPositiveForecast =
                          demand &&
                          [
                            demand.food_needed,
                            demand.water_needed,
                            demand.medical_needed,
                            demand.shelter_needed,
                          ].some((value) => Number(value) > 0);

                        return (
                          <tr
                            key={getAiZoneKey(zone)}
                            className={!hasPositiveForecast ? "forecast-unavailable-row" : ""}
                          >
                            <td>
                              <div className="zone-resource-forecast-zone">
                                <strong>
                                  {getZoneDisplayName(zone)}
                                </strong>
                                <span>
                                  {getZoneDisplayState(zone)}
                                </span>
                              </div>
                            </td>

                            <td className="zone-resource-forecast-number">
                              {demand && Number(demand.food_needed) > 0
                                ? formatNumber(demand.food_needed)
                                : "—"}
                            </td>

                            <td className="zone-resource-forecast-number">
                              {demand && Number(demand.water_needed) > 0
                                ? formatNumber(demand.water_needed)
                                : "—"}
                            </td>

                            <td className="zone-resource-forecast-number">
                              {demand && Number(demand.medical_needed) > 0
                                ? formatNumber(demand.medical_needed)
                                : "—"}
                            </td>

                            <td className="zone-resource-forecast-number">
                              {demand && Number(demand.shelter_needed) > 0
                                ? formatNumber(demand.shelter_needed)
                                : "—"}
                            </td>

                            <td>
                              <span className="zone-resource-forecast-confidence">
                                {hasPositiveForecast && forecast?.confidence != null
                                  ? `${forecast.confidence}%`
                                  : "—"}
                              </span>
                            </td>

                            <td>
                              {hasPredictionRange ? (
                                <div
                                  className="zone-resource-forecast-range"
                                >
                                  {predictionInterval.food && (
                                    <span>
                                      <strong style={{ color: isDarkTheme ? "#f59e0b" : "#b45309" }}>Food</strong>{" "}
                                      {formatNumber(predictionInterval.food.lower)} – {formatNumber(predictionInterval.food.upper)}
                                    </span>
                                  )}
                                  {predictionInterval.water && (
                                    <span>
                                      <strong style={{ color: isDarkTheme ? "#38bdf8" : "#0369a1" }}>Water</strong>{" "}
                                      {formatNumber(predictionInterval.water.lower)} – {formatNumber(predictionInterval.water.upper)}
                                    </span>
                                  )}
                                  {predictionInterval.medical && (
                                    <span>
                                      <strong style={{ color: isDarkTheme ? "#34d399" : "#047857" }}>Medical</strong>{" "}
                                      {formatNumber(predictionInterval.medical.lower)} – {formatNumber(predictionInterval.medical.upper)}
                                    </span>
                                  )}
                                  {predictionInterval.shelter && (
                                    <span>
                                      <strong style={{ color: isDarkTheme ? "#a78bfa" : "#6d28d9" }}>Shelter</strong>{" "}
                                      {formatNumber(predictionInterval.shelter.lower)} – {formatNumber(predictionInterval.shelter.upper)}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                "—"
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {zoneForecastError && (
                <div className="zone-resource-forecast-error">
                  {zoneForecastError}
                </div>
              )}

            </section>

            <section className="dashboard-panel allocation-intelligence-panel">
              <div className="panel-header allocation-intelligence-header">
                <div>
                  <span className="panel-label allocation-label">
                    AI RESOURCE ALLOCATION
                  </span>
                  <h2>Resource Allocation Intelligence</h2>
                  <p className="allocation-subtitle">
                    Live resource availability, demand coverage and allocation status
                  </p>
                </div>

                <Link
                  to="/allocation"
                  className="allocation-action"
                >
                  Open Allocation →
                </Link>
              </div>

              <div className="allocation-metrics">
                <div className="allocation-metric available">
                  <div className="allocation-metric-icon" aria-hidden="true">📦</div>
                  <div className="allocation-metric-content">
                    <span>AVAILABLE</span>
                    <strong>{formatNumber(allocationAvailable)}</strong>
                    <small>Ready for deployment</small>
                  </div>
                </div>

                <div className="allocation-metric required">
                  <div className="allocation-metric-icon" aria-hidden="true">📋</div>
                  <div className="allocation-metric-content">
                    <span>REQUIRED</span>
                    <strong>{formatNumber(allocationRequired)}</strong>
                    <small>Current estimated demand</small>
                  </div>
                </div>

                <div className="allocation-metric allocated">
                  <div className="allocation-metric-icon" aria-hidden="true">🚚</div>
                  <div className="allocation-metric-content">
                    <span>ALLOCATED</span>
                    <strong>{formatNumber(allocationAllocated)}</strong>
                    <small>Already assigned</small>
                  </div>
                </div>

                <div className="allocation-metric remaining">
                  <div className="allocation-metric-icon" aria-hidden="true">◔</div>
                  <div className="allocation-metric-content">
                    <span>REMAINING</span>
                    <strong>{formatNumber(allocationRemaining)}</strong>
                    <small>Demand still uncovered</small>
                  </div>
                </div>
              </div>

              <div className="allocation-progress-area">
                <div className="allocation-progress-heading">
                  <div>
                    <span>ALLOCATION COVERAGE</span>
                    <strong>{allocationProgress}%</strong>
                  </div>
                  <span>
                    {formatNumber(allocationAllocated)} / {formatNumber(allocationRequired)} allocated
                  </span>
                </div>

                <div
                  className="allocation-progress-track"
                  role="progressbar"
                  aria-valuemin="0"
                  aria-valuemax="100"
                  aria-valuenow={allocationProgress}
                  aria-label={`Resource allocation coverage ${allocationProgress}%`}
                >
                  <span
                    className="allocation-progress-fill"
                    style={{ width: `${allocationProgress}%` }}
                  />
                </div>
              </div>
            </section>

            <section className="dashboard-panel disaster-distribution-panel">
              <div className="disaster-distribution-header">
                <div>
                  <span className="panel-label">
                    DISASTER ANALYTICS
                  </span>

                  <h2>
                    Disaster Distribution
                  </h2>

                  <p className="disaster-distribution-subtitle">
                    Active disaster zones by type
                  </p>
                </div>

                <div className="disaster-total">
                  <span>ACTIVE EVENTS</span>
                  <strong>
                    {formatNumber(
                      disasterDistribution.reduce(
                        (total, item) => total + item.count,
                        0
                      )
                    )}
                  </strong>
                </div>
              </div>

              <div className="disaster-distribution-list">
                {disasterDistribution.map((item, index) => {
                  const percentage =
                    disasterDistributionMax > 0
                      ? Math.round(
                        (item.count / disasterDistributionMax) * 100
                      )
                      : 0;

                  const isHighest =
                    item.count === disasterDistributionMax &&
                    item.count > 0;

                  return (
                    <div
                      className={`disaster-distribution-row ${isHighest ? "highest" : ""
                        }`}
                      key={item.type}
                      style={{
                        "--bar-width": `${percentage}%`,
                        "--animation-delay": `${index * 120}ms`,
                      }}
                    >
                      <div className="disaster-distribution-label">
                        <div className="disaster-type-info">
                          <span className="disaster-type-dot" />

                          <strong>
                            {item.type}
                          </strong>

                          {isHighest && (
                            <span className="disaster-highest-badge">
                              HIGHEST
                            </span>
                          )}
                        </div>

                        <span className="disaster-count">
                          {formatNumber(item.count)}
                        </span>
                      </div>

                      <div className="disaster-distribution-track">
                        <span className="disaster-distribution-fill" />
                      </div>
                    </div>
                  );
                })}
              </div>

            </section>

            {/* =====================================================
            STEP 10 — AI RECOMMENDATIONS
            ===================================================== */}

            <section className="dashboard-panel ai-recommendations-panel">

              <div className="ai-recommendations-header">

                <div className="ai-recommendations-title-group">

                  <div
                    className="ai-recommendations-icon"
                    style={{
                      color: isDarkTheme ? "#ffffff" : "#4c1d95",
                      background: isDarkTheme ? "rgba(139, 92, 246, 0.18)" : "#ede9fe",
                      border: isDarkTheme
                        ? "1px solid rgba(167, 139, 250, 0.35)"
                        : "1px solid #c4b5fd",
                      fontWeight: 900,
                      opacity: 1,
                    }}
                  >
                    AI
                  </div>

                  <div>
                    <span className="panel-label">
                      AI DECISION SUPPORT
                    </span>

                    <h2>
                      AI Recommendations
                    </h2>

                    <p>
                      Recommended actions based on current risk intelligence
                    </p>
                  </div>

                </div>

                <div className="ai-recommendations-status">
                  <span className="ai-status-dot" />
                  {aiRecommendationStatus}
                </div>

              </div>

              <div className="ai-recommendations-context">

                <span
                  style={{
                    color: isDarkTheme ? "#93c5fd" : "#475569",
                    fontWeight: 850,
                    opacity: 1,
                  }}
                >
                  SELECTED ZONE
                </span>

                <strong
                  style={{
                    color: isDarkTheme ? "#f8fafc" : "#1e293b",
                    fontWeight: 800,
                    opacity: 1,
                    visibility: "visible",
                  }}
                >
                  {aiZoneName}, {aiZoneState}
                </strong>

                <span
                  className="ai-context-risk"
                  style={{
                    opacity: 1,
                    visibility: "visible",
                  }}
                >
                  {aiRiskLevel} RISK
                </span>

              </div>

              <div className="ai-recommendations-actions">
                <span>
                  {enabledRecommendationCount}/{aiRecommendations.length} ACTIONS ENABLED
                </span>

                <span className="ai-recommendations-hint">
                  Click an action to enable or disable it
                </span>
              </div>

              <div className="ai-recommendations-list">

                {aiRecommendations.map(
                  (recommendation, index) => {
                    const isEnabled =
                      !disabledRecommendations.includes(recommendation);

                    return (
                      <button
                        type="button"
                        className={`ai-recommendation-item ${isEnabled ? "enabled" : "disabled"}`}
                        key={`${recommendation}-${index}`}
                        onClick={() => toggleRecommendation(recommendation)}
                        aria-pressed={isEnabled}
                        style={{
                          "--recommendation-delay": `${index * 120}ms`,
                        }}
                      >
                        <span className="ai-recommendation-check">
                          {isEnabled ? "✓" : "○"}
                        </span>

                        <span className="ai-recommendation-text">
                          {recommendation}
                        </span>

                        <span className="ai-recommendation-state">
                          {isEnabled ? "ENABLED" : "DISABLED"}
                        </span>

                        <span className="ai-recommendation-arrow">
                          →
                        </span>
                      </button>
                    );
                  }
                )}

              </div>

            </section>

          </>
        )}

        {!isAnalyticsPage && (
          <>
            <div className="dashboard-grid bottom-grid">

              <section className="dashboard-panel priority-panel">

                <div className="panel-header">

                  <div>
                    <span className="panel-label">
                      IMMEDIATE ATTENTION
                    </span>

                    <h2>
                      Top Priority Zones
                    </h2>
                  </div>

                  <Link
                    to="/zones"
                    className="panel-action"
                  >
                    View Zones →
                  </Link>

                </div>

                <div className="priority-list">

                  {priorityZones.map(
                    (zone, index) => (

                      <div
                        className="priority-row"
                        key={index}
                      >

                        <div>

                          <strong>
                            {zone.state} – {zone.name}
                          </strong>

                          <span>
                            {zone.disaster_type}
                          </span>

                        </div>

                        <span
                          className={`risk-badge ${getRiskClass(
                            zone.severity
                          )}`}
                        >
                          {zone.severity.toUpperCase()}
                        </span>

                      </div>

                    )
                  )}

                </div>

              </section>

              <section className="dashboard-panel alerts-panel recent-alerts-panel">

                <div className="panel-header recent-alerts-header">

                  <div>
                    <span className="panel-label">
                      REAL-TIME MONITORING
                    </span>

                    <h2>
                      Recent Alerts
                    </h2>
                  </div>

                  <Link
                    to="/feed"
                    className="panel-action"
                  >
                    Live Feed →
                  </Link>

                </div>

                <div className="recent-alert-list">
                  {recentAlerts.map((alert) => {
                    const alertPath = alert.zoneName
                      ? "/zones"
                      : "/feed";

                    return (
                      <Link
                        key={alert.id}
                        to={alertPath}
                        className={`recent-alert-row ${alert.severity}`}
                      >
                        <span className="recent-alert-dot" />

                        <div className="recent-alert-content">
                          <div className="recent-alert-topline">
                            <span className={`recent-alert-level ${alert.severity}`}>
                              {alert.severity.toUpperCase()}
                            </span>
                            <span className="recent-alert-time">
                              {alert.time}
                            </span>
                          </div>

                          <strong>
                            {alert.title}
                          </strong>

                          <span>
                            {alert.location}
                          </span>
                        </div>

                        <span className="recent-alert-arrow">
                          →
                        </span>
                      </Link>
                    );
                  })}
                </div>

              </section>

            </div>

            <div className="dashboard-grid operations-grid">

              <section className="dashboard-panel resource-panel">

                <div className="panel-header">

                  <div>
                    <span className="panel-label">
                      RESOURCE OPERATIONS
                    </span>

                    <h2>
                      Resource Utilization
                    </h2>
                  </div>

                  <Link
                    to="/resources"
                    className="panel-action"
                  >
                    View Resources →
                  </Link>

                </div>

                <div className="resource-summary">

                  <div className="resource-summary-card">

                    <span>
                      AVAILABLE
                    </span>

                    <strong>
                      {formatNumber(
                        totalAvailable
                      )}
                    </strong>

                  </div>

                  <div className="resource-summary-card">

                    <span>
                      DEPLOYED
                    </span>

                    <strong>
                      {formatNumber(
                        totalDeployed
                      )}
                    </strong>

                  </div>

                  <div className="resource-summary-card">

                    <span>
                      UTILIZATION
                    </span>

                    <strong>
                      {resourceUtilization}%
                    </strong>

                  </div>

                </div>

                <div className="resource-list">

                  {uniqueDashboardResources.length === 0 ? (

                    <div className="empty-state">
                      No resource data available.
                    </div>

                  ) : (

                    uniqueDashboardResources.map(
                      (resource) => {

                        const available =
                          Number(
                            resource.available || 0
                          );

                        const deployed =
                          Number(
                            resource.deployed || 0
                          );

                        const total =
                          available + deployed;

                        const percentage =
                          total > 0
                            ? Math.round(
                              (deployed / total) * 100
                            )
                            : 0;

                        return (

                          <div
                            className="resource-row"
                            key={resource.key}
                          >

                            <div className="resource-info">

                              <strong>
                                {resource.name}
                              </strong>

                              <span>
                                {formatNumber(
                                  available
                                )}{" "}
                                available
                                {" • "}
                                {formatNumber(
                                  deployed
                                )}{" "}
                                deployed
                              </span>

                            </div>

                            <div
                              style={{
                                width: "100%",
                                display: "flex",
                                alignItems: "center",
                                gap: "10px",
                                marginTop: "8px",
                              }}
                            >

                              <div
                                style={{
                                  flex: 1,
                                  width: "100%",
                                  height: "8px",
                                  minHeight: "8px",
                                  borderRadius: "999px",
                                  overflow: "hidden",
                                  background: `linear-gradient(90deg, #2563eb 0%, #2563eb ${percentage}%, #e2e8f0 ${percentage}%, #e2e8f0 100%)`,
                                }}
                              />

                              <span
                                style={{
                                  width: "32px",
                                  flexShrink: 0,
                                  textAlign: "right",
                                  color: "#334155",
                                  fontSize: "14px",
                                  fontWeight: 700,
                                }}
                              >
                                {percentage}%
                              </span>

                            </div>

                          </div>

                        );
                      }
                    )

                  )}

                </div>

              </section>

              <section className="dashboard-panel team-panel team-deployment-modern">
                <div className="team-deployment-header">
                  <div>
                    <span className="panel-label">EMERGENCY OPERATIONS</span>
                    <h2>Team Deployment</h2>
                    <p>Live deployment status and operational readiness</p>
                  </div>

                  <Link to="/teams" className="team-deployment-action">
                    Manage Teams →
                  </Link>
                </div>

                <div className="team-deployment-overview">
                  <div className="team-readiness-card">
                    <div className="team-readiness-top">
                      <div>
                        <span className="team-card-label">RESPONSE FORCE</span>
                        <div className="team-force-number">
                          <strong>{formatNumber(teamTotalNumber)}</strong>
                          <span>active teams</span>
                        </div>
                        <p>{formatNumber(teamMembers)} personnel available</p>
                      </div>

                      <div
                        className="team-readiness-ring"
                        style={{
                          "--team-readiness": `${readinessPct}%`,
                        }}
                        aria-label={`Team deployment readiness ${readinessPct}%`}
                      >
                        <div>
                          <strong>{readinessPct}%</strong>
                          <span>READY</span>
                        </div>
                      </div>
                    </div>

                    <div className="team-readiness-status">
                      <div>
                        <span>DEPLOYMENT READINESS</span>
                        <strong>
                          {readinessPct >= 80
                            ? "Operational"
                            : readinessPct >= 50
                              ? "Moderate"
                              : "Needs Attention"}
                        </strong>
                      </div>

                      <span className="team-operational-count">
                        {formatNumber(operationalTeams)} operational
                      </span>
                    </div>

                    <div className="team-readiness-track">
                      <span style={{ width: `${readinessPct}%` }} />
                    </div>
                  </div>

                  <div className="team-status-panel">
                    <div className="team-status-heading">
                      <span>TEAM DEPLOYMENT STATUS</span>
                      <strong>{formatNumber(teamTotalNumber)} total</strong>
                    </div>

                    <div className="team-status-stack">
                      {[
                        {
                          key: "deployed",
                          label: "Deployed",
                          value: teamDeployed,
                          percent: deployedPct,
                          color: "#22c55e",
                        },
                        {
                          key: "transit",
                          label: "Transit",
                          value: teamTransit,
                          percent: transitPct,
                          color: "#f97316",
                        },
                        {
                          key: "standby",
                          label: "Standby",
                          value: teamStandby,
                          percent: standbyPct,
                          color: "#8b5cf6",
                        },
                        {
                          key: "offline",
                          label: "Offline",
                          value: teamOffline,
                          percent: offlinePct,
                          color: "#ef4444",
                        },
                      ].map((item) => (
                        <div className="team-status-row" key={item.key}>
                          <div className="team-status-name">
                            <span
                              className="team-status-dot"
                              style={{ background: item.color }}
                            />
                            <strong>{item.label}</strong>
                          </div>

                          <div className="team-status-bar">
                            <span
                              style={{
                                width: `${Math.min(100, Math.max(0, item.percent))}%`,
                                background: item.color,
                              }}
                            />
                          </div>

                          <strong className="team-status-value">
                            {formatNumber(item.value)}
                          </strong>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="team-deployment-summary">
                  <div className="team-summary-card">
                    <span>CURRENT OPERATIONS</span>
                    <strong>{formatNumber(operationalTeams)}</strong>
                    <small>deployed + in transit</small>
                  </div>

                  <div className="team-summary-card">
                    <span>STANDBY FORCE</span>
                    <strong>{formatNumber(teamStandby)}</strong>
                    <small>teams ready for activation</small>
                  </div>

                  <div className="team-summary-card">
                    <span>ASSIGNMENT COVERAGE</span>
                    <strong>{assignmentPct}%</strong>
                    <small>
                      {formatNumber(teamAssigned)} assigned of {formatNumber(teamTotalNumber)}
                    </small>
                  </div>

                  <div
                    className={`team-summary-card ${teamUnassigned > 0 ? "attention" : "ready"
                      }`}
                  >
                    <span>
                      {teamUnassigned > 0
                        ? "DEPLOYMENT ATTENTION"
                        : "DEPLOYMENT READY"}
                    </span>
                    <strong>{formatNumber(teamUnassigned)}</strong>
                    <small>
                      {teamUnassigned > 0
                        ? "teams waiting for assignment"
                        : "teams waiting for assignment"}
                    </small>
                  </div>
                </div>
              </section>

            </div>

          </>
        )}

      </div>
    </>
  );
}
export default Dashboard;