import { useEffect, useState } from "react";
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
          (a, b) => a.id - b.id
        )
      );
    } catch (err) {
      console.error(
        "Resources API error:",
        err
      );

      setError(
        "Failed to fetch resources."
      );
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

      const total = Number(
        formData.quantity_total
      );

      const available = Number(
        formData.quantity_available
      );

      const deployed = Number(
        formData.quantity_deployed
      );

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
      console.error(
        "Create resource error:",
        err
      );

      setError(
        "Failed to create resource."
      );
    } finally {
      setSaving(false);
    }
  };

  const getResourceStatus = (resource) => {
    const total = Number(
      resource.quantity_total || 0
    );

    const available = Number(
      resource.quantity_available || 0
    );

    if (total <= 0) {
      return "Unavailable";
    }

    const ratio = available / total;

    const threshold = Number(
      resource.critical_threshold ?? 0.2
    );

    if (ratio <= threshold) {
      return "Critical";
    }

    if (ratio <= threshold + 0.1) {
      return "Low";
    }

    return "Available";
  };

  const totalResources = resources.length;

  const totalQuantity = resources.reduce(
    (sum, resource) =>
      sum +
      Number(resource.quantity_total || 0),
    0
  );

  const availableQuantity = resources.reduce(
    (sum, resource) =>
      sum +
      Number(
        resource.quantity_available || 0
      ),
    0
  );

  const deployedQuantity = resources.reduce(
    (sum, resource) =>
      sum +
      Number(
        resource.quantity_deployed || 0
      ),
    0
  );

  const formatNumber = (value) => {
    return Number(value || 0).toLocaleString(
      "en-IN"
    );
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
          onClick={() =>
            setShowForm(!showForm)
          }
        >
          {showForm
            ? "Cancel"
            : "+ Add Resource"}
        </button>

      </div>

      {error && (
        <div className="resource-error">
          {error}
        </div>
      )}

      <div className="resource-summary">

        <div className="resource-summary-card">
          <span>
            TOTAL RESOURCES
          </span>

          <strong>
            {formatNumber(totalResources)}
          </strong>

          <small>
            Resource types tracked
          </small>
        </div>

        <div className="resource-summary-card">
          <span>
            TOTAL STOCK
          </span>

          <strong>
            {formatNumber(totalQuantity)}
          </strong>

          <small>
            Combined inventory
          </small>
        </div>

        <div className="resource-summary-card">
          <span>
            AVAILABLE
          </span>

          <strong>
            {formatNumber(availableQuantity)}
          </strong>

          <small>
            Ready for deployment
          </small>
        </div>

        <div className="resource-summary-card">
          <span>
            DEPLOYED
          </span>

          <strong>
            {formatNumber(deployedQuantity)}
          </strong>

          <small>
            Currently deployed
          </small>
        </div>

      </div>

      {showForm && (
        <form
          className="resource-form"
          onSubmit={handleSubmit}
        >

          <div className="form-title">
            <span>
              NEW RESOURCE
            </span>

            <h2>
              Add Resource
            </h2>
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

      <div className="table-container">

        <table className="resources-table">

          <thead>
            <tr>
              <th>ID</th>
              <th>Resource</th>
              <th>Category</th>
              <th>Unit</th>
              <th>Total</th>
              <th>Available</th>
              <th>Deployed</th>
              <th>Threshold</th>
              <th>Status</th>
              <th>Depot</th>
            </tr>
          </thead>

          <tbody>

            {resources.length === 0 ? (

              <tr>
                <td colSpan="10">
                  No resources found.
                </td>
              </tr>

            ) : (

              resources.map((resource) => {

                const status =
                  getResourceStatus(
                    resource
                  );

                return (
                  <tr key={resource.id}>

                    <td>
                      #{resource.id}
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
                        resource.quantity_total
                      )}
                    </td>

                    <td className="available-value">
                      {formatNumber(
                        resource.quantity_available
                      )}
                    </td>

                    <td>
                      {formatNumber(
                        resource.quantity_deployed
                      )}
                    </td>

                    <td>
                      {Number(
                        resource.critical_threshold ??
                        0
                      ).toFixed(2)}
                    </td>

                    <td>
                      <span
                        className={`resource-status ${status
                          .toLowerCase()
                          .replace(
                            " ",
                            "-"
                          )}`}
                      >
                        {status}
                      </span>
                    </td>

                    <td>
                      {resource.depot_id ??
                        "-"}
                    </td>

                  </tr>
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