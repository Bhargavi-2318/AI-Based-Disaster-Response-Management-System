import { useEffect, useState } from "react";
import {
  Radio,
  RefreshCw,
  Globe,
  Activity,
  AlertTriangle,
  Waves,
} from "lucide-react";

import { getLiveFeed } from "../../services/api";
import "./LiveFeed.css";

const ALERT_COLORS = {
  Red: {
    color: "#ef4444",
    bg: "rgba(239,68,68,0.12)",
    border: "rgba(239,68,68,0.3)",
  },
  Orange: {
    color: "#f97316",
    bg: "rgba(249,115,22,0.12)",
    border: "rgba(249,115,22,0.3)",
  },
  Green: {
    color: "#10b981",
    bg: "rgba(16,185,129,0.12)",
    border: "rgba(16,185,129,0.3)",
  },
};

function normalizeEvent(event, source) {
  const properties = event?.properties || {};
  const geometry = event?.geometry?.coordinates || [];

  return {
    ...event,

    source,

    title:
      event?.title ||
      event?.name ||
      event?.place ||
      properties?.title ||
      properties?.place ||
      "Unknown Event",

    place:
      event?.place ||
      properties?.place ||
      "",

    magnitude:
      event?.magnitude ??
      properties?.magnitude ??
      properties?.mag ??
      null,

    latitude:
      event?.latitude ??
      properties?.latitude ??
      geometry?.[1] ??
      null,

    longitude:
      event?.longitude ??
      properties?.longitude ??
      geometry?.[0] ??
      null,

    eventtype:
      event?.eventtype ||
      event?.event_type ||
      properties?.eventtype ||
      properties?.event_type ||
      properties?.type ||
      "",

    fromdate:
      event?.fromdate ||
      event?.date ||
      event?.time ||
      properties?.fromdate ||
      properties?.date ||
      properties?.time ||
      "",

    alertlevel:
      event?.alertlevel ||
      event?.alert_level ||
      properties?.alertlevel ||
      properties?.alert_level ||
      "Green",

    country:
      event?.country ||
      properties?.country ||
      "",
  };
}

function EventCard({ event }) {
  const alertKey =
    String(event.alertlevel || "Green");

  const alertStyle =
    ALERT_COLORS[alertKey] ||
    ALERT_COLORS.Green;

  const html = document.documentElement;
  const body = document.body;

  const isDarkTheme =
    (html.className || "").includes("dark") ||
    (body?.className || "").includes("dark") ||
    html.getAttribute("data-theme") === "dark" ||
    body?.getAttribute("data-theme") === "dark" ||
    html.getAttribute("data-mode") === "dark" ||
    body?.getAttribute("data-mode") === "dark";

  const cardBackground = isDarkTheme
    ? "#111827"
    : "#ffffff";

  const cardBorder = isDarkTheme
    ? alertStyle.border
    : "#dbe4ee";

  const titleColor = isDarkTheme
    ? "#f1f5f9"
    : "#0f172a";

  const detailColor = isDarkTheme
    ? "#94a3b8"
    : "#64748b";

  const typeBackground = isDarkTheme
    ? "#1e293b"
    : "#f1f5f9";

  const typeColor = isDarkTheme
    ? "#94a3b8"
    : "#475569";

  const source = event.source || "USGS";

  const isGdacs =
    source.toUpperCase() === "GDACS";

  return (
    <div
      style={{
        background: cardBackground,
        border: `1px solid ${cardBorder}`,
        borderLeft: `4px solid ${alertStyle.color}`,
        borderRadius: "12px",
        padding: "18px",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          gap: "15px",
        }}
      >
        <div style={{ flex: 1 }}>
          {/* Tags */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              flexWrap: "wrap",
              marginBottom: "8px",
            }}
          >
            <span
              style={{
                padding: "4px 9px",
                borderRadius: "5px",
                background: isGdacs
                  ? "rgba(59,130,246,0.15)"
                  : "rgba(139,92,246,0.15)",
                color: isGdacs
                  ? "#3b82f6"
                  : "#a78bfa",
                fontSize: "11px",
                fontWeight: "700",
              }}
            >
              {source}
            </span>

            {event.eventtype && (
              <span
                style={{
                  padding: "4px 9px",
                  borderRadius: "5px",
                  background: typeBackground,
                  color: typeColor,
                  fontSize: "11px",
                  textTransform: "capitalize",
                }}
              >
                {event.eventtype}
              </span>
            )}

            {event.magnitude !== null &&
              event.magnitude !== undefined && (
                <span
                  style={{
                    color: "#f59e0b",
                    fontSize: "12px",
                    fontWeight: "700",
                  }}
                >
                  M {event.magnitude}
                </span>
              )}
          </div>

          {/* Title */}
          <div
            style={{
              color: titleColor,
              fontSize: "15px",
              fontWeight: "600",
              marginBottom: "8px",
            }}
          >
            {event.title}
          </div>

          {/* Details */}
          <div
            style={{
              display: "flex",
              gap: "15px",
              flexWrap: "wrap",
              color: detailColor,
              fontSize: "12px",
            }}
          >
            {event.country && (
              <span
                style={{
                  display: "flex",
                  alignItems: "center",
                }}
              >
                <Globe
                  size={12}
                  style={{
                    marginRight: "5px",
                  }}
                />

                {event.country}
              </span>
            )}

            {event.place &&
              event.place !== event.title && (
                <span>
                  {event.place}
                </span>
              )}

            {event.fromdate && (
              <span>
                {event.fromdate}
              </span>
            )}

            {event.latitude !== null &&
              event.longitude !== null && (
                <span>
                  {Number(event.latitude).toFixed(3)},{" "}
                  {Number(event.longitude).toFixed(3)}
                </span>
              )}
          </div>
        </div>

        {/* Alert */}
        <div
          style={{
            padding: "5px 10px",
            borderRadius: "20px",
            background: alertStyle.bg,
            color: alertStyle.color,
            fontSize: "11px",
            fontWeight: "700",
            height: "fit-content",
            whiteSpace: "nowrap",
          }}
        >
          {event.alertlevel || "Green"}
        </div>
      </div>
    </div>
  );
}

export default function LiveFeed() {
  const [feed, setFeed] = useState(null);

  const [loading, setLoading] =
    useState(true);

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

  const [refreshing, setRefreshing] =
    useState(false);

  const [error, setError] =
    useState("");

  const loadFeed = async () => {
    try {
      setError("");

      const data = await getLiveFeed();

      console.log(
        "Live Feed Response:",
        data
      );

      setFeed(data);
    } catch (err) {
      console.error(
        "Live feed API error:",
        err
      );

      const message =
        err?.response?.data?.detail ||
        "Unable to fetch live disaster feed.";

      setError(message);

      setFeed(null);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadFeed();
  }, []);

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

  const handleRefresh = () => {
    setRefreshing(true);
    loadFeed();
  };

  const gdacsEvents = Array.isArray(
    feed?.gdacs?.events
  )
    ? feed.gdacs.events
    : [];

  const usgsEvents = Array.isArray(
    feed?.usgs?.events
  )
    ? feed.usgs.events
    : [];

  const allEvents = [
    ...gdacsEvents.map((event) =>
      normalizeEvent(event, "GDACS")
    ),

    ...usgsEvents.map((event) =>
      normalizeEvent(event, "USGS")
    ),
  ];

  const redAlerts = allEvents.filter(
    (event) =>
      String(
        event.alertlevel || ""
      ).toLowerCase() === "red"
  ).length;

  const totalEvents =
    feed?.total_events !== undefined
      ? feed.total_events
      : allEvents.length;

  if (loading) {
    return (
      <div className="loading-screen">
        <div className="spinner" />

        <p>
          Fetching live disaster data...
        </p>
      </div>
    );
  }

  return (
    <div className="page-container">
      {/* Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "20px",
          marginBottom: "25px",
          flexWrap: "wrap",
        }}
      >
        <div>
          <h1
            style={{
              margin: 0,
              color: "#f1f5f9",
              fontSize: "30px",
              fontWeight: "700",
            }}
          >
            Live Disaster Feed
          </h1>

          <p
            style={{
              marginTop: "7px",
              color: "#64748b",
              fontSize: "13px",
            }}
          >
            Real-time disaster information
            from GDACS and USGS
          </p>
        </div>

        <button
          className="btn btn-primary"
          onClick={handleRefresh}
          disabled={refreshing}
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            background: isDarkTheme
              ? "#2563eb"
              : "#0f172a",
            border: `1px solid ${isDarkTheme
              ? "#2563eb"
              : "#0f172a"
              }`,
            color: "#ffffff",
          }}
        >
          <RefreshCw
            size={15}
            style={{
              animation: refreshing
                ? "spin 1s linear infinite"
                : "none",
            }}
          />

          {refreshing
            ? "Refreshing..."
            : "Refresh Feed"}
        </button>
      </div>

      {/* Error */}
      {error && (
        <div
          style={{
            padding: "15px",
            marginBottom: "20px",
            borderRadius: "10px",
            background:
              "rgba(239,68,68,0.1)",
            border:
              "1px solid rgba(239,68,68,0.3)",
            color: "#ef4444",
            display: "flex",
            alignItems: "center",
          }}
        >
          <AlertTriangle
            size={16}
            style={{
              marginRight: "8px",
              flexShrink: 0,
            }}
          />

          <span>{error}</span>
        </div>
      )}

      {/* Statistics */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns:
            "repeat(auto-fit, minmax(190px, 1fr))",
          gap: "15px",
          marginBottom: "25px",
        }}
      >
        {/* Total */}
        <div className="stat-card">
          <Radio
            size={22}
            color="#10b981"
          />

          <div
            style={{
              fontSize: "26px",
              fontWeight: "700",
              color: "#f1f5f9",
              marginTop: "8px",
            }}
          >
            {totalEvents}
          </div>

          <div
            style={{
              color: "#64748b",
              fontSize: "12px",
            }}
          >
            Total Events
          </div>
        </div>

        {/* GDACS */}
        <div className="stat-card">
          <Globe
            size={22}
            color="#3b82f6"
          />

          <div
            style={{
              fontSize: "26px",
              fontWeight: "700",
              color: "#f1f5f9",
              marginTop: "8px",
            }}
          >
            {gdacsEvents.length}
          </div>

          <div
            style={{
              color: "#64748b",
              fontSize: "12px",
            }}
          >
            GDACS Events
          </div>
        </div>

        {/* USGS */}
        <div className="stat-card">
          <Waves
            size={22}
            color="#8b5cf6"
          />

          <div
            style={{
              fontSize: "26px",
              fontWeight: "700",
              color: "#f1f5f9",
              marginTop: "8px",
            }}
          >
            {usgsEvents.length}
          </div>

          <div
            style={{
              color: "#64748b",
              fontSize: "12px",
            }}
          >
            USGS Earthquakes
          </div>
        </div>

        {/* Red Alerts */}
        <div className="stat-card">
          <Activity
            size={22}
            color="#ef4444"
          />

          <div
            style={{
              fontSize: "26px",
              fontWeight: "700",
              color: "#f1f5f9",
              marginTop: "8px",
            }}
          >
            {redAlerts}
          </div>

          <div
            style={{
              color: "#64748b",
              fontSize: "12px",
            }}
          >
            Red Alerts
          </div>
        </div>
      </div>

      {/* Events Container */}
      <div
        style={{
          background: isDarkTheme
            ? "#0f172a"
            : "#ffffff",
          borderRadius: "14px",
          padding: "20px",
          border: isDarkTheme
            ? "1px solid #1e293b"
            : "1px solid #dbe4ee",
        }}
      >
        {/* Events Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            marginBottom: "18px",
          }}
        >
          <Radio
            size={18}
            color="#10b981"
          />

          <h2
            style={{
              margin: 0,
              color: isDarkTheme
                ? "#f1f5f9"
                : "#0f172a",
              fontSize: "18px",
            }}
          >
            Live Events
          </h2>

          <span
            style={{
              marginLeft: "auto",
              color: "#64748b",
              fontSize: "12px",
            }}
          >
            {allEvents.length} events
          </span>
        </div>

        {/* Empty State */}
        {allEvents.length === 0 ? (
          <div
            className="empty-state"
            style={{
              padding: "50px 20px",
              textAlign: "center",
            }}
          >
            <Radio
              size={40}
              style={{
                marginBottom: "10px",
              }}
            />

            <p>
              No live events at this time
            </p>

            <p
              style={{
                fontSize: "11px",
                color: "#64748b",
              }}
            >
              Live APIs may be unavailable.
              Try refreshing.
            </p>
          </div>
        ) : (
          /* Event Cards */
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "10px",
            }}
          >
            {allEvents.map(
              (event, index) => (
                <EventCard
                  key={`${event.source}-${index}`}
                  event={event}
                />
              )
            )}
          </div>
        )}
      </div>
    </div>
  );
}