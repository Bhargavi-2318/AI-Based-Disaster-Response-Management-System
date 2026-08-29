import { useEffect, useMemo, useState } from "react";
import {
  getResources,
  createResource,
} from "../../services/resourceService";
import "./Resources.css";

function Resources() {
  const [resources, setResources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [expandedResource, setExpandedResource] = useState(null);

  const detectDarkTheme = () => {
    const html = document.documentElement;
    const body = document.body;

    const htmlClass = html.className || "";
    const bodyClass = body?.className || "";

    return (
      htmlClass.includes("dark") ||
      bodyClass.includes("dark") ||
      html.getAttribute("data-theme") === "dark" ||
      body?.getAttribute("data-theme") === "dark" ||
      html.getAttribute("data-mode") === "dark" ||
      body?.getAttribute("data-mode") === "dark"
    );
  };

  const [isDarkTheme, setIsDarkTheme] = useState(
    detectDarkTheme()
  );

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

  const [formData, setFormData] = useState({
    name: "",
    category: "",
    unit: "",
    quantity_available: "",
    quantity_total: "",
    quantity_deployed: "0",
    critical_threshold: "0.20",
    depot_id: "",
  });

  const fetchResources = async () => {
    try {
      setError("");

      const data = await getResources();

      const resourceList = Array.isArray(data)
        ? data
        : Array.isArray(data?.value)
          ? data.value
          : Array.isArray(data?.data)
            ? data.data
            : [];

      setResources(
        [...resourceList].sort(
          (a, b) => Number(a.id || 0) - Number(b.id || 0)
        )
      );
    } catch (err) {
      console.error("Resources API error:", err);
      setError("Failed to fetch resources.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchResources();
  }, []);

  const handleChange = (event) => {
    setFormData({
      ...formData,
      [event.target.name]: event.target.value,
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    try {
      setSaving(true);
      setError("");

      const total = Number(formData.quantity_total);
      const available = Number(formData.quantity_available);
      const deployed = Number(formData.quantity_deployed);

      if (available + deployed > total) {
        setError(
          "Available + deployed quantity cannot exceed total quantity."
        );
        setSaving(false);
        return;
      }

      await createResource({
        name: formData.name.trim(),
        category: formData.category.trim(),
        unit: formData.unit.trim(),
        quantity_available: available,
        quantity_total: total,
        quantity_deployed: deployed,
        critical_threshold: Number(
          formData.critical_threshold
        ),
        depot_id: formData.depot_id
          ? Number(formData.depot_id)
          : null,
      });

      setShowForm(false);

      setFormData({
        name: "",
        category: "",
        unit: "",
        quantity_available: "",
        quantity_total: "",
        quantity_deployed: "0",
        critical_threshold: "0.20",
        depot_id: "",
      });

      await fetchResources();
    } catch (err) {
      console.error("Create resource error:", err);
      setError("Failed to create resource.");
    } finally {
      setSaving(false);
    }
  };

  const getResourceStatus = (
    resource,
    useAggregatedValues = false
  ) => {
    const total = Number(
      useAggregatedValues
        ? resource.total
        : resource.quantity_total || 0
    );

    const available = Number(
      useAggregatedValues
        ? resource.available
        : resource.quantity_available || 0
    );

    if (total <= 0) {
      return "Unavailable";
    }

    const ratio = available / total;

    const threshold = Number(
      useAggregatedValues
        ? resource.threshold ?? 0.2
        : resource.critical_threshold ?? 0.2
    );

    if (ratio <= threshold) {
      return "Critical";
    }

    if (ratio <= threshold + 0.1) {
      return "Low";
    }

    return "Available";
  };

  const formatNumber = (value) => {
    return Number(value || 0).toLocaleString("en-IN");
  };

  /*
   * GROUP RESOURCES
   *
   * Example:
   *
   * Depot 1 -> Food Packets
   * Depot 2 -> Food Packets
   * Depot 3 -> Food Packets
   *
   * becomes:
   *
   * Food Packets -> one main row
   *
   * Depot information is still preserved inside `items`.
   */
  const groupedResources = useMemo(() => {
    const groups = {};

    resources.forEach((resource) => {
      const name = String(
        resource.name || "Unnamed Resource"
      ).trim();

      const category = String(
        resource.category || "-"
      ).trim();

      const unit = String(
        resource.unit || "-"
      ).trim();

      const key = `${name.toLowerCase()}__${category.toLowerCase()}__${unit.toLowerCase()}`;

      if (!groups[key]) {
        groups[key] = {
          key,
          name,
          category,
          unit,
          total: 0,
          available: 0,
          deployed: 0,
          threshold: Number(
            resource.critical_threshold ?? 0.2
          ),
          items: [],
        };
      }

      groups[key].total += Number(
        resource.quantity_total || 0
      );

      groups[key].available += Number(
        resource.quantity_available || 0
      );

      groups[key].deployed += Number(
        resource.quantity_deployed || 0
      );

      groups[key].items.push(resource);
    });

    return Object.values(groups).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
  }, [resources]);

  const totalResources = groupedResources.length;

  const totalQuantity = groupedResources.reduce(
    (sum, resource) => sum + resource.total,
    0
  );

  const availableQuantity = groupedResources.reduce(
    (sum, resource) => sum + resource.available,
    0
  );

  const deployedQuantity = groupedResources.reduce(
    (sum, resource) => sum + resource.deployed,
    0
  );

  const toggleExpanded = (key) => {
    setExpandedResource((current) =>
      current === key ? null : key
    );
  };

  const getStatusClass = (status) => {
    return `resource-status ${status
      .toLowerCase()
      .replace(" ", "-")}`;
  };

  if (loading) {
    return (
      <div className="resources-loading">
        Loading resources...
      </div>
    );
  }

  return (
    <div className="resources-page">

      {/* HEADER */}
      <div className="resources-header">
        <div>
          <span className="resources-eyebrow">
            RESOURCE MANAGEMENT
          </span>

          <h1>Resources</h1>

          <p>
            Monitor and manage emergency response
            resources
          </p>
        </div>

        <button
          className="add-btn"
          onClick={() => setShowForm(!showForm)}
          style={{
            background: isDarkTheme
              ? "#2563eb"
              : "#0f172a",
            border: `1px solid ${isDarkTheme
              ? "#2563eb"
              : "#0f172a"
              }`,
            color: "#ffffff",
            boxShadow: isDarkTheme
              ? "0 8px 20px rgba(37, 99, 235, 0.25)"
              : "0 8px 20px rgba(15, 23, 42, 0.14)",
          }}
        >
          {showForm
            ? "Cancel"
            : "+ Add Resource"}
        </button>
      </div>

      {/* ERROR */}
      {error && (
        <div className="resource-error">
          {error}
        </div>
      )}

      {/* SUMMARY */}
      <div className="resource-summary">

        <div className="resource-summary-card">
          <span>TOTAL RESOURCE TYPES</span>

          <strong>
            {formatNumber(totalResources)}
          </strong>

          <small>
            Unique resource types tracked
          </small>
        </div>

        <div className="resource-summary-card">
          <span>TOTAL STOCK</span>

          <strong>
            {formatNumber(totalQuantity)}
          </strong>

          <small>
            Combined inventory
          </small>
        </div>

        <div className="resource-summary-card">
          <span>AVAILABLE</span>

          <strong>
            {formatNumber(availableQuantity)}
          </strong>

          <small>
            Ready for deployment
          </small>
        </div>

        <div className="resource-summary-card">
          <span>DEPLOYED</span>

          <strong>
            {formatNumber(deployedQuantity)}
          </strong>

          <small>
            Currently deployed
          </small>
        </div>

      </div>

      {/* ADD RESOURCE FORM */}
      {showForm && (
        <form
          className="resource-form"
          onSubmit={handleSubmit}
        >

          <div className="form-title">
            <span>NEW RESOURCE</span>

            <h2>Add Resource</h2>
          </div>

          <div className="resource-form-grid">

            <input
              type="text"
              name="name"
              placeholder="Resource Name"
              value={formData.name}
              onChange={handleChange}
              required
            />

            <input
              type="text"
              name="category"
              placeholder="Category"
              value={formData.category}
              onChange={handleChange}
              required
            />

            <input
              type="text"
              name="unit"
              placeholder="Unit"
              value={formData.unit}
              onChange={handleChange}
              required
            />

            <input
              type="number"
              name="quantity_total"
              placeholder="Total Quantity"
              value={formData.quantity_total}
              onChange={handleChange}
              min="0"
              required
            />

            <input
              type="number"
              name="quantity_available"
              placeholder="Available Quantity"
              value={formData.quantity_available}
              onChange={handleChange}
              min="0"
              required
            />

            <input
              type="number"
              name="quantity_deployed"
              placeholder="Deployed Quantity"
              value={formData.quantity_deployed}
              onChange={handleChange}
              min="0"
              required
            />

            <input
              type="number"
              name="critical_threshold"
              placeholder="Critical Threshold"
              value={formData.critical_threshold}
              onChange={handleChange}
              min="0"
              max="1"
              step="0.01"
              required
            />

            <input
              type="number"
              name="depot_id"
              placeholder="Depot ID (optional)"
              value={formData.depot_id}
              onChange={handleChange}
              min="1"
            />

          </div>

          <button
            type="submit"
            className="save-resource-btn"
            disabled={saving}
          >
            {saving
              ? "Saving..."
              : "Save Resource"}
          </button>

        </form>
      )}

      {/* RESOURCE TABLE */}
      <div className="table-container">

        <table className="resources-table">

          <thead>
            <tr>
              <th style={{ width: "40px" }}></th>
              <th>Resource</th>
              <th>Category</th>
              <th>Unit</th>
              <th>Total</th>
              <th>Available</th>
              <th>Deployed</th>
              <th>Status</th>
            </tr>
          </thead>

          <tbody>

            {groupedResources.length === 0 ? (

              <tr>
                <td colSpan="8">
                  No resources found.
                </td>
              </tr>

            ) : (

              groupedResources.map((resource) => {

                const status =
                  getResourceStatus(
                    resource,
                    true
                  );

                const isExpanded =
                  expandedResource === resource.key;

                return (
                  <>
                    {/* MAIN GROUPED ROW */}
                    <tr
                      key={resource.key}
                      className={
                        isExpanded
                          ? "resource-group-row expanded"
                          : "resource-group-row"
                      }
                    >

                      <td>
                        <button
                          type="button"
                          onClick={() =>
                            toggleExpanded(
                              resource.key
                            )
                          }
                          aria-label={
                            isExpanded
                              ? "Hide depot details"
                              : "Show depot details"
                          }
                          style={{
                            width: "30px",
                            height: "30px",
                            borderRadius: "8px",
                            border: isDarkTheme
                              ? "1px solid #334155"
                              : "1px solid #dbe3ee",
                            background:
                              isDarkTheme
                                ? "#111827"
                                : "#f8fafc",
                            color: isDarkTheme
                              ? "#e2e8f0"
                              : "#334155",
                            cursor: "pointer",
                            fontSize: "15px",
                            fontWeight: 700,
                          }}
                        >
                          {isExpanded ? "−" : "+"}
                        </button>
                      </td>

                      <td>
                        <strong>
                          {resource.name}
                        </strong>
                      </td>

                      <td>
                        {resource.category}
                      </td>

                      <td>
                        {resource.unit}
                      </td>

                      <td>
                        {formatNumber(
                          resource.total
                        )}
                      </td>

                      <td className="available-value">
                        {formatNumber(
                          resource.available
                        )}
                      </td>

                      <td>
                        {formatNumber(
                          resource.deployed
                        )}
                      </td>

                      <td>
                        <span
                          className={getStatusClass(
                            status
                          )}
                        >
                          {status}
                        </span>
                      </td>

                    </tr>

                    {/* DEPOT BREAKDOWN */}
                    {isExpanded && (
                      <tr
                        key={`${resource.key}-details`}
                        className="resource-details-row"
                      >

                        <td colSpan="8">

                          <div
                            style={{
                              padding: "18px 20px",
                              margin: "4px 0",
                              borderRadius: "12px",
                              background:
                                isDarkTheme
                                  ? "#0f172a"
                                  : "#f8fafc",
                              border: isDarkTheme
                                ? "1px solid #263449"
                                : "1px solid #e2e8f0",
                            }}
                          >

                            <div
                              style={{
                                display: "flex",
                                justifyContent:
                                  "space-between",
                                alignItems: "center",
                                marginBottom: "14px",
                              }}
                            >

                              <div>
                                <strong
                                  style={{
                                    fontSize: "14px",
                                  }}
                                >
                                  Depot Breakdown
                                </strong>

                                <div
                                  style={{
                                    fontSize: "12px",
                                    marginTop: "4px",
                                    opacity: 0.7,
                                  }}
                                >
                                  {resource.name}{" "}
                                  across{" "}
                                  {resource.items.length}{" "}
                                  {resource.items.length ===
                                    1
                                    ? "depot"
                                    : "depots"}
                                </div>
                              </div>

                            </div>

                            <div
                              style={{
                                overflowX: "auto",
                              }}
                            >

                              <table
                                style={{
                                  width: "100%",
                                  borderCollapse:
                                    "collapse",
                                  fontSize: "13px",
                                }}
                              >

                                <thead>
                                  <tr>

                                    <th
                                      style={{
                                        textAlign:
                                          "left",
                                        padding:
                                          "10px 12px",
                                      }}
                                    >
                                      Resource ID
                                    </th>

                                    <th
                                      style={{
                                        textAlign:
                                          "left",
                                        padding:
                                          "10px 12px",
                                      }}
                                    >
                                      Depot
                                    </th>

                                    <th
                                      style={{
                                        textAlign:
                                          "right",
                                        padding:
                                          "10px 12px",
                                      }}
                                    >
                                      Total
                                    </th>

                                    <th
                                      style={{
                                        textAlign:
                                          "right",
                                        padding:
                                          "10px 12px",
                                      }}
                                    >
                                      Available
                                    </th>

                                    <th
                                      style={{
                                        textAlign:
                                          "right",
                                        padding:
                                          "10px 12px",
                                      }}
                                    >
                                      Deployed
                                    </th>

                                    <th
                                      style={{
                                        textAlign:
                                          "center",
                                        padding:
                                          "10px 12px",
                                      }}
                                    >
                                      Status
                                    </th>

                                  </tr>
                                </thead>

                                <tbody>

                                  {resource.items.map(
                                    (item) => {

                                      const depotStatus =
                                        getResourceStatus(
                                          item
                                        );

                                      return (
                                        <tr
                                          key={item.id}
                                        >

                                          <td
                                            style={{
                                              padding:
                                                "10px 12px",
                                            }}
                                          >
                                            #
                                            {item.id}
                                          </td>

                                          <td
                                            style={{
                                              padding:
                                                "10px 12px",
                                            }}
                                          >
                                            Depot{" "}
                                            {item.depot_id ??
                                              "—"}
                                          </td>

                                          <td
                                            style={{
                                              textAlign:
                                                "right",
                                              padding:
                                                "10px 12px",
                                            }}
                                          >
                                            {formatNumber(
                                              item.quantity_total
                                            )}
                                          </td>

                                          <td
                                            style={{
                                              textAlign:
                                                "right",
                                              padding:
                                                "10px 12px",
                                              fontWeight:
                                                600,
                                            }}
                                          >
                                            {formatNumber(
                                              item.quantity_available
                                            )}
                                          </td>

                                          <td
                                            style={{
                                              textAlign:
                                                "right",
                                              padding:
                                                "10px 12px",
                                            }}
                                          >
                                            {formatNumber(
                                              item.quantity_deployed
                                            )}
                                          </td>

                                          <td
                                            style={{
                                              textAlign:
                                                "center",
                                              padding:
                                                "10px 12px",
                                            }}
                                          >
                                            <span
                                              className={getStatusClass(
                                                depotStatus
                                              )}
                                            >
                                              {
                                                depotStatus
                                              }
                                            </span>
                                          </td>

                                        </tr>
                                      );
                                    }
                                  )}

                                </tbody>

                              </table>

                            </div>

                          </div>

                        </td>

                      </tr>
                    )}

                  </>
                );
              })

            )}

          </tbody>

        </table>

      </div>

    </div>
  );
}

export default Resources;