import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  HeartPulse,
  Package,
  ShieldCheck,
  Users,
} from "lucide-react";
import "./DashboardCard.css";

const CARD_CONFIG = {
  "ACTIVE DISASTER ZONES": {
    icon: AlertTriangle,
    risk: "high",
  },
  "AFFECTED POPULATION": {
    icon: Users,
    risk: "medium",
  },
  "AVAILABLE RESOURCES": {
    icon: Package,
    risk: "low",
  },
  "RESPONSE TEAMS": {
    icon: ShieldCheck,
    risk: "neutral",
  },
  "RELIEF DEPOTS": {
    icon: Building2,
    risk: "neutral",
  },
};

function parseNumericValue(value) {
  if (typeof value === "number") {
    return {
      number: value,
      prefix: "",
      suffix: "",
      decimals: 0,
    };
  }

  const text = String(value ?? "");
  const match = text.match(/^([^0-9-]*)(-?\d[\d,]*(?:\.\d+)?)(.*)$/);

  if (!match) {
    return null;
  }

  const rawNumber = match[2].replace(/,/g, "");
  const number = Number(rawNumber);

  if (!Number.isFinite(number)) {
    return null;
  }

  const decimals = rawNumber.includes(".")
    ? rawNumber.split(".")[1].length
    : 0;

  return {
    number,
    prefix: match[1],
    suffix: match[3],
    decimals,
  };
}

function formatNumber(number, decimals = 0) {
  return number.toLocaleString("en-IN", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function DashboardCard({ title, value, subtitle }) {
  const config = useMemo(() => {
    const normalizedTitle = String(title || "")
      .trim()
      .toUpperCase();

    return (
      CARD_CONFIG[normalizedTitle] || {
        icon: HeartPulse,
        risk: "neutral",
      }
    );
  }, [title]);

  const parsedValue = useMemo(() => parseNumericValue(value), [value]);

  const [displayValue, setDisplayValue] = useState(
    parsedValue ? 0 : String(value ?? "")
  );

  useEffect(() => {
    if (!parsedValue) {
      setDisplayValue(String(value ?? ""));
      return undefined;
    }

    const duration = 850;
    const startTime = performance.now();
    let frameId;

    const animate = (currentTime) => {
      const progress = Math.min((currentTime - startTime) / duration, 1);

      // Ease-out animation for a smoother command-center feel.
      const easedProgress = 1 - Math.pow(1 - progress, 3);
      const currentValue = parsedValue.number * easedProgress;

      setDisplayValue(formatNumber(currentValue, parsedValue.decimals));

      if (progress < 1) {
        frameId = requestAnimationFrame(animate);
      }
    };

    frameId = requestAnimationFrame(animate);

    return () => cancelAnimationFrame(frameId);
  }, [parsedValue, value]);

  const Icon = config.icon;

  return (
    <article
      className={`dashboard-card risk-${config.risk}`}
      aria-label={`${title}: ${value}`}
    >
      <div className="dashboard-card-header">
        <h3 className="dashboard-card-title">{title}</h3>

        <div className="dashboard-card-icon" aria-hidden="true">
          <Icon size={17} strokeWidth={2} />
        </div>
      </div>

      <div className="dashboard-card-value" aria-live="polite">
        {parsedValue
          ? `${parsedValue.prefix}${displayValue}${parsedValue.suffix}`
          : displayValue}
      </div>

      <p className="dashboard-card-subtitle">{subtitle}</p>

      <span
        className="dashboard-card-risk"
        aria-hidden="true"
      />
    </article>
  );
}

export default DashboardCard;