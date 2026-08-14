import { useEffect, useState } from "react";
import {
  getDisasters,
  getResources,
  allocateResources,
  getAllocations,
  deleteAllocation,
} from "../../services/allocationService";
import "./Allocation.css";

function Allocation() {
  const [disasters, setDisasters] = useState([]);
  const [resources, setResources] = useState([]);
  const [allocations, setAllocations] = useState([]);

  const [selectedDisaster, setSelectedDisaster] = useState(null);
  const [selectedResources, setSelectedResources] = useState([]);
  const [recommendations, setRecommendations] = useState([]);
  const [recommendationMap, setRecommendationMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [allocating, setAllocating] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);

      const disasterData = await getDisasters();
      const resourceData = await getResources();
      const allocationData = await getAllocations();

      setDisasters(
        Array.isArray(disasterData)
          ? disasterData
          : disasterData?.value || []
      );

      setResources(
        Array.isArray(resourceData)
          ? resourceData
          : resourceData?.value || []
      );

      setAllocations(
        Array.isArray(allocationData)
          ? allocationData
          : allocationData?.value || []
      );
    } catch (error) {
      console.error("Allocation data error:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleDisasterChange = (event) => {
    const disaster = disasters.find(
      (item) => item.id === Number(event.target.value)
    );

    setSelectedDisaster(disaster);
    setSelectedResources([]);

    if (!disaster) {
      setRecommendations([]);
      setRecommendationMap({});
      return;
    }

    const risk = String(disaster.severity || "").toUpperCase();

    let recommendation;

    if (risk === "LOW") {
      recommendation = {
        food: 100,
        water: 200,
        medical: 20,
        ambulance: 2,
      };
    } else if (risk === "MEDIUM") {
      recommendation = {
        food: 500,
        water: 1000,
        medical: 100,
        ambulance: 5,
      };
    } else {
      recommendation = {
        food: 1000,
        water: 2000,
        medical: 300,
        ambulance: 10,
      };
    }

    setRecommendationMap(recommendation);

    setRecommendations([
      `Food: ${recommendation.food}`,
      `Water: ${recommendation.water}`,
      `Medical: ${recommendation.medical}`,
      `Ambulance: ${recommendation.ambulance}`,
    ]);
  };

  const getRecommendedQuantity = (resource) => {
    const category = String(resource.category || "").toLowerCase();
    const type = String(resource.resource_type || "").toLowerCase();
    const name = String(resource.name || "").toLowerCase();

    if (
      category === "food" ||
      type === "food" ||
      name.includes("food")
    ) {
      return recommendationMap.food || 0;
    }

    if (
      category === "water" ||
      type === "water" ||
      name.includes("water")
    ) {
      return recommendationMap.water || 0;
    }

    if (
      category === "medical" ||
      type === "medical" ||
      name.includes("medical")
    ) {
      return recommendationMap.medical || 0;
    }

    if (
      category === "ambulance" ||
      type === "ambulance" ||
      name.includes("ambulance")
    ) {
      return recommendationMap.ambulance || 0;
    }

    return 0;
  };

  const toggleResource = (id) => {
    setSelectedResources((current) =>
      current.includes(id)
        ? current.filter((resourceId) => resourceId !== id)
        : [...current, id]
    );
  };

  const handleAllocate = async () => {
    if (!selectedDisaster) {
      alert("Select a disaster");
      return;
    }

    if (selectedResources.length === 0) {
      alert("Select at least one resource");
      return;
    }

    try {
      setAllocating(true);

      const allocationResults = [];
      const shortages = [];

      for (const resourceId of selectedResources) {
        const resource = resources.find(
          (item) => item.id === resourceId
        );

        if (!resource) {
          continue;
        }

        const available = Number(
          resource.quantity_available || 0
        );

        const recommended = getRecommendedQuantity(resource);

        if (recommended <= 0) {
          continue;
        }

        const allocatedQuantity = Math.min(
          recommended,
          available
        );

        if (allocatedQuantity <= 0) {
          shortages.push(
            `${resource.name}: 0 available`
          );
          continue;
        }

        await allocateResources({
          disaster_id: selectedDisaster.id,
          resource_id: resource.id,
          allocated_quantity: allocatedQuantity,
        });

        allocationResults.push(
          `${resource.name}: ${allocatedQuantity}`
        );

        if (available < recommended) {
          shortages.push(
            `${resource.name}: ${available} available, ${recommended} recommended`
          );
        }
      }

      await loadData();
      setSelectedResources([]);

      let message = "Resources allocated successfully.\n\n";

      if (allocationResults.length > 0) {
        message += allocationResults.join("\n");
      }

      if (shortages.length > 0) {
        message +=
          "\n\nResource shortages:\n" +
          shortages.join("\n");
      }

      alert(message);
    } catch (error) {
      console.error("Allocation error:", error);

      const detail =
        error?.response?.data?.detail ||
        error?.message ||
        "Allocation failed";

      alert(detail);
    } finally {
      setAllocating(false);
    }
  };

  const handleDeleteAllocation = async (id) => {
    const confirmed = window.confirm(
      "Delete this allocation?"
    );

    if (!confirmed) {
      return;
    }

    try {
      await deleteAllocation(id);

      alert("Allocation deleted successfully");

      await loadData();
    } catch (error) {
      console.error(
        "Delete allocation error:",
        error
      );

      alert("Failed to delete allocation");
    }
  };

  if (loading) {
    return (
      <div className="allocation-page">
        <h1>AI Resource Allocation</h1>
        <p>Loading allocation data...</p>
      </div>
    );
  }

  return (
    <div className="allocation-page">
      <h1>AI Resource Allocation</h1>

      <div className="allocation-top">
        <div className="allocation-card">
          <h2>Disaster Information</h2>

          <select
            onChange={handleDisasterChange}
            value={selectedDisaster?.id || ""}
          >
            <option value="">
              Select Disaster
            </option>

            {disasters.map((disaster) => (
              <option
                key={disaster.id}
                value={disaster.id}
              >
                {disaster.disaster_type}
              </option>
            ))}
          </select>

          {selectedDisaster && (
            <>
              <p>
                <strong>Risk:</strong>{" "}
                {selectedDisaster.severity}
              </p>

              <p>
                <strong>
                  Affected Population:
                </strong>{" "}
                {selectedDisaster.affected_population ??
                  0}
              </p>

              <p>
                <strong>Status:</strong>{" "}
                {selectedDisaster.status}
              </p>
            </>
          )}
        </div>

        <div className="allocation-card">
          <h2>AI Recommendation</h2>

          {recommendations.length === 0 ? (
            <p>Select a disaster</p>
          ) : (
            recommendations.map(
              (item, index) => (
                <p key={index}>{item}</p>
              )
            )
          )}
        </div>
      </div>

      <div className="allocation-card">
        <h2>Available Resources</h2>

        <table className="allocation-table">
          <thead>
            <tr>
              <th>Select</th>
              <th>Name</th>
              <th>Category</th>
              <th>Unit</th>
              <th>Available</th>
              <th>Total</th>
              <th>Deployed</th>
              <th>AI Recommended</th>
              <th>Will Allocate</th>
            </tr>
          </thead>

          <tbody>
            {resources.length === 0 ? (
              <tr>
                <td colSpan="9">
                  No resources available.
                </td>
              </tr>
            ) : (
              resources.map((resource) => {
                const available = Number(
                  resource.quantity_available || 0
                );

                const recommended =
                  getRecommendedQuantity(resource);

                const willAllocate = Math.min(
                  recommended,
                  available
                );

                return (
                  <tr key={resource.id}>
                    <td>
                      <input
                        type="checkbox"
                        checked={selectedResources.includes(
                          resource.id
                        )}
                        onChange={() =>
                          toggleResource(
                            resource.id
                          )
                        }
                        disabled={
                          available <= 0 ||
                          !selectedDisaster
                        }
                      />
                    </td>

                    <td>{resource.name}</td>

                    <td>
                      {resource.category}
                    </td>

                    <td>{resource.unit}</td>

                    <td>
                      {resource.quantity_available}
                    </td>

                    <td>
                      {resource.quantity_total}
                    </td>

                    <td>
                      {resource.quantity_deployed}
                    </td>

                    <td>
                      {selectedDisaster
                        ? recommended
                        : "-"}
                    </td>

                    <td>
                      {selectedDisaster
                        ? willAllocate
                        : "-"}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>

        <button
          className="allocate-btn"
          onClick={handleAllocate}
          disabled={
            selectedResources.length === 0 ||
            !selectedDisaster ||
            allocating
          }
        >
          {allocating
            ? "Allocating..."
            : "Allocate Resources"}
        </button>
      </div>

      <div className="allocation-card allocation-history">
        <h2>Allocation History</h2>

        <table className="allocation-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Disaster</th>
              <th>Resource</th>
              <th>Quantity</th>
              <th>Status</th>
              <th>Allocated At</th>
              <th>Action</th>
            </tr>
          </thead>

          <tbody>
            {allocations.length === 0 ? (
              <tr>
                <td colSpan="7">
                  No allocations found.
                </td>
              </tr>
            ) : (
              allocations
                .slice()
                .sort((a, b) => a.id - b.id)
                .map((allocation) => {
                  const disaster =
                    disasters.find(
                      (item) =>
                        item.id ===
                        allocation.disaster_id
                    );

                  const resource =
                    resources.find(
                      (item) =>
                        item.id ===
                        allocation.resource_id
                    );

                  return (
                    <tr key={allocation.id}>
                      <td>
                        {allocation.id}
                      </td>

                      <td>
                        <strong>
                          {disaster?.disaster_type ||
                            `Disaster #${allocation.disaster_id}`}
                        </strong>
                        <br />
                        <small>
                          ID:{" "}
                          {allocation.disaster_id}
                        </small>
                      </td>

                      <td>
                        <strong>
                          {resource?.name ||
                            `Resource #${allocation.resource_id}`}
                        </strong>
                        <br />
                        <small>
                          ID:{" "}
                          {allocation.resource_id}
                        </small>
                      </td>

                      <td>
                        {allocation.allocated_quantity}
                      </td>

                      <td>
                        <span
                          className={`allocation-status ${String(
                            allocation.status || ""
                          ).toLowerCase()}`}
                        >
                          {allocation.status}
                        </span>
                      </td>

                      <td>
                        {allocation.allocated_at
                          ? new Date(
                            allocation.allocated_at
                          ).toLocaleString()
                          : "-"}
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
                          Delete
                        </button>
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

export default Allocation;