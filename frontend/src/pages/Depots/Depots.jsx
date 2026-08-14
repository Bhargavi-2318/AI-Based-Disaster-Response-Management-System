import { useEffect, useState } from "react";
import { getDepots } from "../../services/api";
import {
  Building2,
  MapPin,
  Phone,
  Package,
  CheckCircle,
} from "lucide-react";
import "./Depots.css";

export default function Depots() {
  const [depots, setDepots] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDepots();
  }, []);

  const loadDepots = async () => {
    try {
      const data = await getDepots();
      setDepots(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Depots API error:", error);
      setDepots([]);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="depots-loading">
        Loading Depots...
      </div>
    );
  }

  const activeDepots = depots.filter(
    (depot) => depot.is_active
  ).length;

  return (
    <div className="depots-page">
      <div className="depots-header">
        <div>
          <h1>Resource Depots</h1>
          <p>
            Manage and monitor disaster relief supply depots
            across India
          </p>
        </div>

        <div className="depot-summary">
          <Building2 size={20} />
          <span>
            {activeDepots} Active Depots
          </span>
        </div>
      </div>

      {depots.length === 0 ? (
        <div className="empty-depots">
          <Building2 size={48} />
          <h2>No Depots Available</h2>
          <p>
            There are currently no resource depots in the
            system.
          </p>
        </div>
      ) : (
        <div className="depots-grid">
          {depots.map((depot) => (
            <div
              className={`depot-card ${depot.is_active
                  ? "depot-active"
                  : "depot-inactive"
                }`}
              key={depot.id}
            >
              <div className="depot-card-header">
                <div className="depot-icon">
                  <Building2 size={30} />
                </div>

                <div className="depot-title">
                  <h2>{depot.name}</h2>

                  <div className="depot-location">
                    <MapPin size={16} />
                    <span>
                      {depot.city}, {depot.state}
                    </span>
                  </div>
                </div>
              </div>

              <div className="depot-info">
                <div className="info-row">
                  <span className="info-label">
                    Capacity
                  </span>

                  <span className="info-value">
                    <Package size={17} />
                    {(depot.capacity_units || 0).toLocaleString()}
                    {" "}Units
                  </span>
                </div>

                <div className="info-row">
                  <span className="info-label">
                    Contact Person
                  </span>

                  <span className="info-value">
                    {depot.contact_name || "-"}
                  </span>
                </div>

                <div className="info-row">
                  <span className="info-label">
                    Phone Number
                  </span>

                  <span className="info-value">
                    <Phone size={17} />
                    {depot.contact_phone || "-"}
                  </span>
                </div>

                <div className="info-row">
                  <span className="info-label">
                    Coordinates
                  </span>

                  <span className="coordinates">
                    {typeof depot.latitude === "number"
                      ? depot.latitude.toFixed(4)
                      : "-"}
                    ,{" "}
                    {typeof depot.longitude === "number"
                      ? depot.longitude.toFixed(4)
                      : "-"}
                  </span>
                </div>
              </div>

              <div className="depot-footer">
                <span
                  className={`status-badge ${depot.is_active
                      ? "status-active"
                      : "status-inactive"
                    }`}
                >
                  <CheckCircle size={16} />
                  {depot.is_active
                    ? "Active"
                    : "Inactive"}
                </span>

                <span className="depot-id">
                  Depot ID: {depot.id}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}