import AIResourceRecommendation from "../../components/Map/AIResourceRecommendation";
import { useEffect, useMemo, useState } from "react";
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  LayersControl,
  Tooltip,
  useMap,
} from "react-leaflet";
import { getZones } from "../../services/zoneService";
import "./MapView.css";

const { BaseLayer } = LayersControl;

/* =========================================================
   MAP DEFAULT VIEWS
========================================================= */

const INDIA_CENTER = [22.5, 80];
const INDIA_ZOOM = 4.5;

const WORLD_CENTER = [20, 0];
const WORLD_ZOOM = 2;

/* =========================================================
   THEME DETECTION
========================================================= */

function detectDarkTheme() {
  const html = document.documentElement;
  const body = document.body;

  const htmlClass = html.className || "";
  const bodyClass = body?.className || "";

  const htmlTheme = html.getAttribute("data-theme");
  const bodyTheme = body?.getAttribute("data-theme");

  return (
    htmlClass.includes("dark") ||
    bodyClass.includes("dark") ||
    htmlTheme === "dark" ||
    bodyTheme === "dark" ||
    html.getAttribute("data-mode") === "dark" ||
    body?.getAttribute("data-mode") === "dark"
  );
}

/* =========================================================
   MAP CONTROLLER
========================================================= */

function MapController({
  zones,
  fitSignal,
  resetSignal,
}) {
  const map = useMap();

  useEffect(() => {
    if (fitSignal === 0 || !zones || zones.length === 0) {
      return;
    }

    const bounds = zones.map((zone) => [
      zone.latitude,
      zone.longitude,
    ]);

    map.fitBounds(bounds, {
      padding: [45, 45],
      maxZoom: 7,
      animate: true,
      duration: 0.8,
    });
  }, [fitSignal, zones, map]);

  useEffect(() => {
    if (resetSignal === 0) {
      return;
    }

    map.setView(WORLD_CENTER, WORLD_ZOOM, {
      animate: true,
    });
  }, [resetSignal, map]);

  return null;
}

/* =========================================================
   MAP SIZE CONTROLLER
========================================================= */

function MapSizeController({ selectedZone }) {
  const map = useMap();

  useEffect(() => {
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 250);

    return () => clearTimeout(timer);
  }, [selectedZone, map]);

  return null;
}

/* =========================================================
   MAP VIEW
========================================================= */

function MapView() {
  const [zones, setZones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [searchTerm, setSearchTerm] = useState("");
  const [severityFilter, setSeverityFilter] = useState("all");

  const [fitSignal, setFitSignal] = useState(0);
  const [resetSignal, setResetSignal] = useState(0);

  const [selectedZone, setSelectedZone] = useState(null);

  /* =======================================================
     THEME STATE
  ======================================================= */

  const [isDarkTheme, setIsDarkTheme] = useState(
    detectDarkTheme()
  );

  /* =======================================================
     WATCH FOR THEME CHANGES
  ======================================================= */

  useEffect(() => {
    const updateTheme = () => {
      setIsDarkTheme(detectDarkTheme());
    };

    updateTheme();

    const observer = new MutationObserver(() => {
      updateTheme();
    });

    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: [
        "class",
        "data-theme",
        "data-mode",
      ],
    });

    if (document.body) {
      observer.observe(document.body, {
        attributes: true,
        attributeFilter: [
          "class",
          "data-theme",
          "data-mode",
        ],
      });
    }

    return () => {
      observer.disconnect();
    };
  }, []);

  /* =======================================================
     LOAD ZONES
  ======================================================= */

  useEffect(() => {
    loadZones();
  }, []);

  const loadZones = async () => {
    try {
      setLoading(true);
      setError("");

      const data = await getZones();

      setZones(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Map zones API error:", error);

      setZones([]);

      setError("Failed to load disaster zones.");
    } finally {
      setLoading(false);
    }
  };

  /* =======================================================
     VALID ZONES
  ======================================================= */

  const validZones = useMemo(() => {
    return zones.filter(
      (zone) =>
        typeof zone.latitude === "number" &&
        typeof zone.longitude === "number"
    );
  }, [zones]);

  /* =======================================================
     FILTERED ZONES
  ======================================================= */

  const filteredZones = useMemo(() => {
    const search = searchTerm.trim().toLowerCase();

    return validZones.filter((zone) => {
      const severity = String(
        zone.severity || ""
      ).toLowerCase();

      const matchesSeverity =
        severityFilter === "all" ||
        severity === severityFilter;

      const disasterType = String(
        zone.disaster_type ||
        zone.disasterType ||
        ""
      ).toLowerCase();

      const matchesSearch =
        !search ||
        String(zone.name || "")
          .toLowerCase()
          .includes(search) ||
        String(zone.state || "")
          .toLowerCase()
          .includes(search) ||
        String(zone.district || "")
          .toLowerCase()
          .includes(search) ||
        disasterType.includes(search) ||
        String(zone.id || "")
          .toLowerCase()
          .includes(search);

      return (
        matchesSeverity &&
        matchesSearch
      );
    });
  }, [
    validZones,
    searchTerm,
    severityFilter,
  ]);

  /* =======================================================
     SEVERITY COLORS
  ======================================================= */

  const getSeverityColor = (severity) => {
    const value = String(
      severity || ""
    ).toLowerCase();

    if (value === "critical") {
      return "#dc2626";
    }

    if (value === "high") {
      return "#f97316";
    }

    if (value === "medium") {
      return "#eab308";
    }

    if (value === "low") {
      return "#22c55e";
    }

    return "#64748b";
  };

  /* =======================================================
     MARKER SIZE
  ======================================================= */

  const getMarkerRadius = (severity) => {
    const value = String(
      severity || ""
    ).toLowerCase();

    if (value === "critical") {
      return 15;
    }

    if (value === "high") {
      return 13;
    }

    if (value === "medium") {
      return 11;
    }

    return 9;
  };

  /* =======================================================
     SEVERITY COUNT
  ======================================================= */

  const getSeverityCount = (severity) => {
    return validZones.filter(
      (zone) =>
        String(zone.severity || "")
          .toLowerCase() === severity
    ).length;
  };

  const criticalCount =
    getSeverityCount("critical");

  const highCount =
    getSeverityCount("high");

  const mediumCount =
    getSeverityCount("medium");

  const lowCount =
    getSeverityCount("low");

  const highRiskCount =
    criticalCount + highCount;

  /* =======================================================
     POPULATION
  ======================================================= */

  const affectedPopulation =
    validZones.reduce(
      (total, zone) =>
        total +
        Number(
          zone.population_affected || 0
        ),
      0
    );

  const totalPopulation =
    validZones.reduce(
      (total, zone) =>
        total +
        Number(
          zone.population_total || 0
        ),
      0
    );

  /* =======================================================
     POPULATION IMPACT
  ======================================================= */

  const getPopulationImpact = (zone) => {
    const affected = Number(
      zone?.population_affected || 0
    );

    const total = Number(
      zone?.population_total || 0
    );

    if (total <= 0) {
      return 0;
    }

    return Math.min(
      (affected / total) * 100,
      100
    );
  };

  /* =======================================================
     RESPONSE PRIORITY
  ======================================================= */

  const getResponsePriority = (zone) => {
    const severity = String(
      zone?.severity || ""
    ).toLowerCase();

    if (severity === "critical") {
      return {
        label: "IMMEDIATE",
        className: "priority-critical",
        description:
          "Immediate emergency response required.",
      };
    }

    if (severity === "high") {
      return {
        label: "URGENT",
        className: "priority-high",
        description:
          "Rapid resource deployment recommended.",
      };
    }

    if (severity === "medium") {
      return {
        label: "PRIORITY",
        className: "priority-medium",
        description:
          "Active monitoring and planned response required.",
      };
    }

    return {
      label: "MONITOR",
      className: "priority-low",
      description:
        "Continue monitoring and maintain readiness.",
    };
  };

  /* =======================================================
     RESET FILTERS
  ======================================================= */

  const resetFilters = () => {
    setSearchTerm("");
    setSeverityFilter("all");

    setTimeout(() => {
      setFitSignal(
        (value) => value + 1
      );
    }, 50);
  };

  /* =======================================================
     FIT ZONES
  ======================================================= */

  const fitAllZones = () => {
    if (filteredZones.length === 0) {
      return;
    }

    setFitSignal(
      (value) => value + 1
    );
  };

  /* =======================================================
     WORLD VIEW
  ======================================================= */

  const resetWorldView = () => {
    setSelectedZone(null);

    setResetSignal(
      (value) => value + 1
    );
  };

  /* =======================================================
     CLOSE INTELLIGENCE PANEL
  ======================================================= */

  const closeIntelligencePanel = () => {
    setSelectedZone(null);
  };

  /* =======================================================
     LOADING
  ======================================================= */

  if (loading) {
    return (
      <div className="map-page">
        <div className="map-loading">
          Loading disaster map...
        </div>
      </div>
    );
  }

  const selectedPriority =
    selectedZone
      ? getResponsePriority(selectedZone)
      : null;

  const selectedPopulationImpact =
    selectedZone
      ? getPopulationImpact(selectedZone)
      : 0;

  const selectedColor =
    selectedZone
      ? getSeverityColor(
        selectedZone.severity
      )
      : "#64748b";

  /* =======================================================
     MAP TILE URL
  ======================================================= */

  const streetMapUrl =
    "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png";

  return (
    <div className="map-page">

      {/* =================================================
          HEADER
      ================================================= */}

      <div className="map-header">

        <div>
          <span className="eyebrow">
            NATIONAL GEOSPATIAL OPERATIONS
          </span>

          <h1>
            Live Disaster Map
          </h1>

          <p>
            Real-time geographical intelligence
            for disaster-affected zones across India
            and worldwide
          </p>
        </div>

        <div className="map-header-actions">

          <button
            className="map-refresh-btn"
            onClick={loadZones}
          >
            Refresh Map
          </button>

        </div>

      </div>

      {/* =================================================
          ERROR
      ================================================= */}

      {error && (
        <div className="map-error">
          {error}
        </div>
      )}

      {/* =================================================
          STATISTICS
      ================================================= */}

      <div className="map-stats">

        <div className="map-stat-card">

          <span className="map-stat-label">
            MAPPED ZONES
          </span>

          <span className="map-stat-value">
            {validZones.length}
          </span>

          <span className="map-stat-subtitle">
            Active command-center zones
          </span>

        </div>

        <div className="map-stat-card">

          <span className="map-stat-label">
            POPULATION AFFECTED
          </span>

          <span className="map-stat-value">
            {affectedPopulation.toLocaleString()}
          </span>

          <span className="map-stat-subtitle">
            Currently affected population
          </span>

        </div>

        <div className="map-stat-card">

          <span className="map-stat-label">
            HIGH RISK
          </span>

          <span className="map-stat-value high-risk-value">
            {highRiskCount}
          </span>

          <span className="map-stat-subtitle">
            Critical + high severity
          </span>

        </div>

        <div className="map-stat-card">

          <span className="map-stat-label">
            LOW RISK
          </span>

          <span className="map-stat-value low-risk-value">
            {lowCount}
          </span>

          <span className="map-stat-subtitle">
            Low severity zones
          </span>

        </div>

      </div>

      {/* =================================================
          SEARCH + FILTER
      ================================================= */}

      <div className="map-controls">

        <div className="map-search-wrapper">

          <input
            type="text"
            className="map-search-input"
            placeholder="Search zone, state, district or disaster..."
            value={searchTerm}
            onChange={(event) =>
              setSearchTerm(
                event.target.value
              )
            }
          />

        </div>

        <div className="severity-filters">

          <button
            className={
              severityFilter === "all"
                ? "severity-filter active"
                : "severity-filter"
            }
            onClick={() =>
              setSeverityFilter("all")
            }
          >
            All
          </button>

          <button
            className={
              severityFilter === "critical"
                ? "severity-filter critical active"
                : "severity-filter critical"
            }
            onClick={() =>
              setSeverityFilter("critical")
            }
          >
            Critical
          </button>

          <button
            className={
              severityFilter === "high"
                ? "severity-filter high active"
                : "severity-filter high"
            }
            onClick={() =>
              setSeverityFilter("high")
            }
          >
            High
          </button>

          <button
            className={
              severityFilter === "medium"
                ? "severity-filter medium active"
                : "severity-filter medium"
            }
            onClick={() =>
              setSeverityFilter("medium")
            }
          >
            Medium
          </button>

          <button
            className={
              severityFilter === "low"
                ? "severity-filter low active"
                : "severity-filter low"
            }
            onClick={() =>
              setSeverityFilter("low")
            }
          >
            Low
          </button>

          {(searchTerm ||
            severityFilter !== "all") && (

              <button
                className="reset-filter-btn"
                onClick={resetFilters}
              >
                Reset
              </button>

            )}

        </div>

      </div>

      {/* =================================================
          MAP CARD
      ================================================= */}

      <div className="map-card">

        <div className="map-card-header">

          <div>

            <span className="panel-label">
              LIVE GEOSPATIAL DATA
            </span>

            <h2>
              Global Disaster Zone Locations
            </h2>

            <p>
              Drag freely, zoom worldwide, or switch
              between street and satellite imagery
            </p>

          </div>

          <div className="map-status">

            <span className="status-dot"></span>

            Live Data

          </div>

        </div>

        {/* =================================================
            MAP TOOLBAR
        ================================================= */}

        <div className="map-toolbar">

          <div className="map-toolbar-left">

            <span className="map-toolbar-title">
              MAP CONTROLS
            </span>

            <span className="map-toolbar-info">
              {filteredZones.length} visible zones
            </span>

          </div>

          <div className="map-toolbar-actions">

            <button
              className="map-tool-btn"
              onClick={fitAllZones}
              disabled={
                filteredZones.length === 0
              }
            >
              Fit Visible Zones
            </button>

            <button
              className="map-tool-btn"
              onClick={resetWorldView}
            >
              World View
            </button>

          </div>

        </div>

        {/* =================================================
            MAP + INTELLIGENCE PANEL
        ================================================= */}

        <div
          className={
            selectedZone
              ? "map-workspace panel-open"
              : "map-workspace"
          }
        >

          {/* =================================================
              MAP
          ================================================= */}

          <div className="map-container-wrapper">

            <MapContainer
              key="disaster-map"
              center={INDIA_CENTER}
              zoom={INDIA_ZOOM}
              minZoom={2}
              maxZoom={18}

              dragging={true}
              touchZoom={true}
              scrollWheelZoom={true}
              doubleClickZoom={true}
              boxZoom={true}
              keyboard={true}
              zoomControl={true}

              worldCopyJump={true}

              className="disaster-map"
            >

              <MapController
                zones={filteredZones}
                fitSignal={fitSignal}
                resetSignal={resetSignal}
              />

              <MapSizeController
                selectedZone={selectedZone}
              />

              {/* =========================================
                  BASE MAPS
              ========================================= */}

              <LayersControl
                position="topright"
              >

                {/* =======================================
                    THEME-AWARE STREET MAP
                ======================================= */}

                <BaseLayer
                  checked
                  name="Clean Street"
                >

                  <TileLayer
                    key="light-street"
                    attribution="&copy; OpenStreetMap contributors &copy; CARTO"
                    url={streetMapUrl}
                  />

                </BaseLayer>

                {/* =======================================
                    SATELLITE
                ======================================= */}

                <BaseLayer
                  name="Satellite View"
                >

                  <TileLayer
                    attribution="Tiles &copy; Esri"
                    url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
                  />

                </BaseLayer>

              </LayersControl>

              {/* =========================================
                  MARKERS
              ========================================= */}

              {filteredZones.map((zone) => {

                const color =
                  getSeverityColor(
                    zone.severity
                  );

                const radius =
                  getMarkerRadius(
                    zone.severity
                  );

                const locationName =
                  zone.district ||
                  zone.state ||
                  "Unknown";

                const isSelected =
                  selectedZone?.id === zone.id;

                return (
                  <CircleMarker
                    key={zone.id}
                    center={[
                      zone.latitude,
                      zone.longitude,
                    ]}
                    radius={
                      isSelected
                        ? radius + 4
                        : radius
                    }
                    pathOptions={{
                      color: isSelected
                        ? (
                          isDarkTheme
                            ? "#ffffff"
                            : "#0f172a"
                        )
                        : (
                          isDarkTheme
                            ? "#0f172a"
                            : "#ffffff"
                        ),
                      fillColor: color,
                      fillOpacity: 0.95,
                      weight: isSelected
                        ? 4
                        : 2,
                    }}
                    eventHandlers={{
                      click: () => {
                        setSelectedZone(zone);
                      },
                    }}
                  >

                    <Tooltip
                      direction="top"
                      offset={[0, -8]}
                      opacity={0.95}
                      className="zone-map-label"
                    >

                      <span>
                        {zone.name ||
                          `Zone ${zone.id}`}
                        {" • "}
                        {locationName}
                      </span>

                    </Tooltip>

                  </CircleMarker>
                );
              })}

            </MapContainer>

          </div>

          {/* =================================================
              ZONE INTELLIGENCE PANEL
          ================================================= */}

          {selectedZone && (

            <aside className="zone-intelligence-panel">

              <div className="intelligence-header">

                <div>

                  <span className="intelligence-eyebrow">
                    ZONE INTELLIGENCE
                  </span>

                  <h2>
                    {selectedZone.name ||
                      "Disaster Zone"}
                  </h2>

                  <p>
                    {selectedZone.district ||
                      "Unknown District"}
                    {selectedZone.state
                      ? `, ${selectedZone.state}`
                      : ""}
                  </p>

                </div>

                <button
                  className="intelligence-close-btn"
                  onClick={
                    closeIntelligencePanel
                  }
                  title="Close intelligence panel"
                >
                  ×
                </button>

              </div>

              {/* Severity */}

              <div
                className="intelligence-severity"
                style={{
                  borderColor: selectedColor,
                  backgroundColor: `${selectedColor}12`,
                }}
              >

                <div>

                  <span className="intelligence-small-label">
                    CURRENT SEVERITY
                  </span>

                  <strong
                    style={{
                      color: selectedColor,
                    }}
                  >
                    {String(
                      selectedZone.severity ||
                      "UNKNOWN"
                    ).toUpperCase()}
                  </strong>

                </div>

                <div className="severity-score-box">

                  <span>
                    RISK SCORE
                  </span>

                  <strong>
                    {Number(
                      selectedZone.severity_score ||
                      0
                    ).toFixed(1)}
                  </strong>

                </div>

              </div>

              {/* Core Information */}

              <div className="intelligence-section">

                <span className="intelligence-section-title">
                  INCIDENT INFORMATION
                </span>

                <div className="intelligence-grid">

                  <div className="intelligence-item">

                    <span>
                      Disaster Type
                    </span>

                    <strong>
                      {selectedZone.disaster_type ||
                        selectedZone.disasterType ||
                        "-"}
                    </strong>

                  </div>

                  <div className="intelligence-item">

                    <span>
                      Zone ID
                    </span>

                    <strong>
                      {selectedZone.id}
                    </strong>

                  </div>

                  <div className="intelligence-item">

                    <span>
                      State
                    </span>

                    <strong>
                      {selectedZone.state ||
                        "-"}
                    </strong>

                  </div>

                  <div className="intelligence-item">

                    <span>
                      District
                    </span>

                    <strong>
                      {selectedZone.district ||
                        "-"}
                    </strong>

                  </div>

                </div>

              </div>

              {/* Population */}

              <div className="intelligence-section">

                <span className="intelligence-section-title">
                  POPULATION IMPACT
                </span>

                <div className="population-main">

                  <div>

                    <span>
                      Affected Population
                    </span>

                    <strong>
                      {Number(
                        selectedZone.population_affected ||
                        0
                      ).toLocaleString()}
                    </strong>

                  </div>

                  <div>

                    <span>
                      Total Population
                    </span>

                    <strong>
                      {Number(
                        selectedZone.population_total ||
                        0
                      ).toLocaleString()}
                    </strong>

                  </div>

                </div>

                <div className="impact-bar-container">

                  <div className="impact-bar-header">

                    <span>
                      Population Impact
                    </span>

                    <strong>
                      {selectedPopulationImpact.toFixed(
                        1
                      )}
                      %
                    </strong>

                  </div>

                  <div className="impact-bar">

                    <div
                      className="impact-bar-fill"
                      style={{
                        width: `${selectedPopulationImpact}%`,
                        backgroundColor:
                          selectedColor,
                      }}
                    ></div>

                  </div>

                </div>

              </div>

              {/* AI Priority */}

              <div className="intelligence-section">

                <span className="intelligence-section-title">
                  AI RESPONSE PRIORITY
                </span>

                <div
                  className={`response-priority ${selectedPriority.className}`}
                >

                  <div className="priority-indicator">
                    <span></span>
                  </div>

                  <div>

                    <strong>
                      {selectedPriority.label}
                    </strong>

                    <p>
                      {
                        selectedPriority.description
                      }
                    </p>

                  </div>

                </div>

              </div>

              {/* AI RESOURCE RECOMMENDATION */}

              <div className="intelligence-section ai-resource-section">

                <AIResourceRecommendation
                  zone={selectedZone}
                />

              </div>

              {/* Coordinates */}

              <div className="intelligence-section">

                <span className="intelligence-section-title">
                  GEOGRAPHICAL POSITION
                </span>

                <div className="coordinates-box">

                  <div>

                    <span>
                      LATITUDE
                    </span>

                    <strong>
                      {Number(
                        selectedZone.latitude
                      ).toFixed(6)}
                    </strong>

                  </div>

                  <div>

                    <span>
                      LONGITUDE
                    </span>

                    <strong>
                      {Number(
                        selectedZone.longitude
                      ).toFixed(6)}
                    </strong>

                  </div>

                </div>

              </div>

              {/* Close */}

              <button
                className="close-intelligence-btn"
                onClick={
                  closeIntelligencePanel
                }
              >
                Close Zone Intelligence
              </button>

            </aside>

          )}

        </div>

        {/* =================================================
            MAP FOOTER
        ================================================= */}

        <div className="map-footer">

          <div className="map-legend">

            <span className="legend-title">
              Severity
            </span>

            <span className="legend-item">

              <span className="legend-dot critical"></span>

              Critical

            </span>

            <span className="legend-item">

              <span className="legend-dot high"></span>

              High

            </span>

            <span className="legend-item">

              <span className="legend-dot medium"></span>

              Medium

            </span>

            <span className="legend-item">

              <span className="legend-dot low"></span>

              Low

            </span>

          </div>

          <div className="map-result-count">

            Showing{" "}

            <strong>
              {filteredZones.length}
            </strong>

            {" "}of{" "}

            <strong>
              {validZones.length}
            </strong>

            {" "}zones

          </div>

        </div>

      </div>

      {/* =================================================
          POPULATION SUMMARY
      ================================================= */}

      <div className="map-summary-panel">

        <div>

          <span className="panel-label">
            POPULATION INTELLIGENCE
          </span>

          <h2>
            Zone Coverage Summary
          </h2>

          <p>
            Total population represented by
            the current command-center zones:
            {" "}

            <strong>
              {totalPopulation.toLocaleString()}
            </strong>

          </p>

        </div>

        <div className="summary-risk-grid">

          <div className="summary-risk-card critical-summary">

            <strong>
              {criticalCount}
            </strong>

            <span>
              Critical
            </span>

          </div>

          <div className="summary-risk-card high-summary">

            <strong>
              {highCount}
            </strong>

            <span>
              High
            </span>

          </div>

          <div className="summary-risk-card medium-summary">

            <strong>
              {mediumCount}
            </strong>

            <span>
              Medium
            </span>

          </div>

          <div className="summary-risk-card low-summary">

            <strong>
              {lowCount}
            </strong>

            <span>
              Low
            </span>

          </div>

        </div>

      </div>

      {/* =================================================
          EMPTY RESULT
      ================================================= */}

      {filteredZones.length === 0 && (

        <div className="map-empty">

          <h3>
            No matching disaster zones
          </h3>

          <p>
            Try changing the search text
            or severity filter.
          </p>

          <button
            className="map-refresh-btn"
            onClick={resetFilters}
          >
            Reset Filters
          </button>

        </div>

      )}

    </div>
  );
}

export default MapView;