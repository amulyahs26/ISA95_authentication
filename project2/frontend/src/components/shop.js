import React, { useEffect, useState } from "react";
import { fetchReports, fetchShopfloorStatus } from "../services/api";
import "./styles/Shopfloor.css";

function Shopfloor() {
  const [reports, setReports] = useState([]);
  const [status, setStatus] = useState({});
  const [capacities, setCapacities] = useState({});
  const [remainingCapacity, setRemainingCapacity] = useState({});
  const [dateRange, setDateRange] = useState({ start: "", end: "" });
  const [justSubmitted, setJustSubmitted] = useState({});
  const [comments, setComments] = useState({}); // 🆕 hold MES comments per floor

  const shopfloors = ["shopfloor1", "shopfloor2", "shopfloor3", "shopfloor4", "shopfloor5"];
  const shopfloorPorts = {
    shopfloor1: 5101,
    shopfloor2: 5102,
    shopfloor3: 5103,
    shopfloor4: 5104,
    shopfloor5: 5105,
  };

  const isActive = (lastActive, timeoutSec = 5) => {
    if (!lastActive) return false;
    return (new Date() - new Date(lastActive)) / 1000 <= timeoutSec;
  };

  // ===== Fetch remaining from MES =====
  const fetchRemainingFromMES = async (floor) => {
    try {
      const res = await fetch(`http://localhost:${shopfloorPorts[floor]}/getCapacity`);
      const data = await res.json();
      setRemainingCapacity((prev) => ({
        ...prev,
        [floor]: data.remaining ?? capacities[floor],
      }));
    } catch (err) {
      console.error(`Failed to fetch remaining capacity for ${floor}:`, err);
    }
  };

  // ===== 🆕 Fetch comments from MES =====
  const fetchCommentsFromMES = async (floor) => {
    try {
      // Replace with your actual endpoint to fetch MES comments
      const res = await fetch(`http://localhost:4000/shopfloor/${floor}/comments`);
      if (!res.ok) return; // no comments
      const data = await res.json();
      setComments((prev) => ({ ...prev, [floor]: data }));
    } catch (err) {
      console.error(`Failed to fetch comments for ${floor}:`, err);
    }
  };

  // ===== Load Reports & Status =====
  const loadReports = async () => {
    try {
      const data = await fetchReports("mongo");

      // Get latest report per shopfloor
      const latestReports = Object.values(
        data.reduce((acc, r) => {
          const floor = r.ShopFloorID?.toLowerCase();
          if (!acc[floor] || new Date(r.timestamp) > new Date(acc[floor].timestamp)) {
            acc[floor] = r;
          }
          return acc;
        }, {})
      );

      setReports(latestReports);

      // Heartbeat status
      const heartbeat = await fetchShopfloorStatus();
      const updatedStatus = {};
      shopfloors.forEach((sf) => {
        const floorData = heartbeat[sf];
        updatedStatus[sf] = floorData ? isActive(floorData.lastActive) : false;
      });
      setStatus(updatedStatus);

      // Always fetch remaining & comments from MES for each floor
      shopfloors.forEach((sf) => {
        fetchRemainingFromMES(sf);
        fetchCommentsFromMES(sf); // 🆕
      });
    } catch (err) {
      console.error("Error fetching reports or status:", err);
    }
  };

  // ===== Fetch capacity initially =====
  const fetchCapacity = async (floor) => {
    try {
      const res = await fetch(`http://localhost:${shopfloorPorts[floor]}/getCapacity`);
      const data = await res.json();
      setCapacities((prev) => ({ ...prev, [floor]: data.capacity }));
      setRemainingCapacity((prev) => ({
        ...prev,
        [floor]: data.remaining ?? data.capacity,
      }));
    } catch (err) {
      console.error(`Failed to fetch capacity for ${floor}:`, err);
    }
  };

  // ===== Load saved date range =====
  useEffect(() => {
    const savedStart = localStorage.getItem("capacityStartDate");
    const savedEnd = localStorage.getItem("capacityEndDate");
    if (savedStart && savedEnd) {
      setDateRange({ start: savedStart, end: savedEnd });
    }
  }, []);

  // ===== Fetch initial capacities =====
  useEffect(() => {
    shopfloors.forEach(fetchCapacity);
  }, []);

  // ===== Reload reports every 1s =====
  useEffect(() => {
    loadReports();
    const interval = setInterval(loadReports, 1000);
    return () => clearInterval(interval);
  }, []);

  // ===== Auto-refresh remaining & comments from MES every 3s =====
  useEffect(() => {
    const interval = setInterval(() => {
      shopfloors.forEach((sf) => {
        fetchRemainingFromMES(sf);
        fetchCommentsFromMES(sf); // 🆕
      });
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  // ===== Handle capacity change =====
  const handleCapacityChange = (sf, value) => {
    setCapacities((prev) => ({ ...prev, [sf]: Number(value) }));
  };

  // ===== Handle Date Range Change =====
  const handleDateChange = (field, value) => {
    const updated = { ...dateRange, [field]: value };
    setDateRange(updated);
    if (field === "start") localStorage.setItem("capacityStartDate", value);
    if (field === "end") localStorage.setItem("capacityEndDate", value);
  };

  // ===== Submit capacity for a single shopfloor =====
  const handleSubmitSingleCapacity = async (sf) => {
    if (!dateRange.start || !dateRange.end) {
      alert("Please select start and end dates for the capacity.");
      return;
    }

    try {
      const capacity = capacities[sf] || 0;
      const response = await fetch(
        `http://localhost:${shopfloorPorts[sf]}/updateCapacity`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            capacity,
            startDate: dateRange.start,
            endDate: dateRange.end,
          }),
        }
      );
      const res = await response.json();
      if (res.success) {
        await fetchRemainingFromMES(sf);
        setJustSubmitted((prev) => ({ ...prev, [sf]: true }));
        alert(`${sf.toUpperCase()} capacity updated successfully!`);
      } else {
        alert(`${sf.toUpperCase()} capacity update failed!`);
      }
    } catch (err) {
      console.error(err);
      alert(`Failed to submit capacity for ${sf}`);
    }
  };

  // ===== Submit all capacities =====
  const handleSubmitAllCapacities = async () => {
    if (!dateRange.start || !dateRange.end) {
      alert("Please select start and end dates for the capacity.");
      return;
    }

    try {
      const promises = shopfloors.map(async (sf) => {
        const capacity = capacities[sf] || 0;
        const response = await fetch(
          `http://localhost:${shopfloorPorts[sf]}/updateCapacity`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              capacity,
              startDate: dateRange.start,
              endDate: dateRange.end,
            }),
          }
        );
        await fetchRemainingFromMES(sf);
        return response.json();
      });

      const results = await Promise.all(promises);
      const failed = results.filter((res) => !res.success);
      if (failed.length === 0) {
        setJustSubmitted(shopfloors.reduce((acc, sf) => ({ ...acc, [sf]: true }), {}));
        alert(`All capacities updated successfully for ${dateRange.start} → ${dateRange.end}!`);
      } else {
        alert(`${failed.length} shopfloors failed to update capacity.`);
      }
    } catch (err) {
      console.error(err);
      alert("Failed to submit capacities. Check backend.");
    }
  };

  return (
    <div className="shopfloor-container">
      <h2>Shopfloor Dashboard</h2>

      <div className="date-range-section">
        <label>Start Date:</label>
        <input
          type="date"
          value={dateRange.start}
          onChange={(e) => handleDateChange("start", e.target.value)}
        />
        <label>End Date:</label>
        <input
          type="date"
          value={dateRange.end}
          onChange={(e) => handleDateChange("end", e.target.value)}
        />
      </div>

      <div className="shopfloor-cards">
        {shopfloors.map((floor) => {
          const report = reports.find((r) => r.ShopFloorID?.toLowerCase() === floor);
          const active = status[floor];

          return (
            <div key={floor} className="shopfloor-card">
              <h3>{floor.toUpperCase()}</h3>
              <p className={`status ${active ? "active" : "inactive"}`}>
                {active ? "Active" : "Inactive"}
              </p>

              <div className="capacity-section">
                <label>Weekly/Monthly Capacity:</label>
                <input
                  type="number"
                  min="0"
                  value={capacities[floor] ?? ""}
                  onChange={(e) => handleCapacityChange(floor, e.target.value)}
                  placeholder="Enter capacity"
                  className="capacity-input"
                />
                <p className="remaining-capacity">
                  Remaining Capacity: {remainingCapacity[floor] ?? "N/A"}
                </p>
                <button
                  onClick={() => handleSubmitSingleCapacity(floor)}
                  className="submit-single-btn"
                >
                  Submit {floor.toUpperCase()} Capacity
                </button>
              </div>

              {report ? (
                <table className="shopfloor-table">
                  <thead>
                    <tr>
                      <th>Order ID</th>
                      <th>Produced</th>
                      <th>Defective</th>
                      <th>Equipment</th>
                      <th>Timestamp</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>{report.OrderID || report.ProductionScheduleID}</td>
                      <td>{report.Produced}</td>
                      <td>{report.Defective}</td>
                      <td>
                        {Array.isArray(report.EquipmentUsed)
                          ? report.EquipmentUsed.join(", ")
                          : report.Equipment || report.EquipmentUsed}
                      </td>
                      <td>{new Date(report.timestamp).toLocaleString()}</td>
                    </tr>
                  </tbody>
                </table>
              ) : (
                <p>No report yet.</p>
              )}

              {/* 🆕 Comments section */}
              <div className="comments-section">
                <h4>Comments / Instructions from MES</h4>
                {comments[floor] && comments[floor].length > 0 ? (
                  <ul>
                    {comments[floor].map((c, idx) => (
                      <li key={idx}>
                        <strong>{c.orderId || "Unknown"}:</strong> {c.comment}{" "}
                        <span style={{ fontSize: "0.8em", color: "#555" }}>
                          ({new Date(c.timestamp).toLocaleString()})
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>No comments received yet.</p>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <button onClick={handleSubmitAllCapacities} className="submit-all-btn">
        Submit All Capacities
      </button>

      {dateRange.start && dateRange.end && (
        <p style={{ textAlign: "center", marginTop: "10px", fontWeight: "bold" }}>
          Capacities set for: {dateRange.start} → {dateRange.end}
        </p>
      )}
    </div>
  );
}

export default Shopfloor;
