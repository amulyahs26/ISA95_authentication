import React, { useEffect, useState, useRef } from "react";
import { fetchReports, fetchShopfloorStatus, fetchLatestOrder } from "../services/api";
import "./styles/Shopfloor.css";

function Shopfloor() {
  // ===== MES Acceptance Message State =====
  const [mesAcceptedMessages, setMesAcceptedMessages] = useState({});

  // ===== Fetch MES acceptance message for a shopfloor =====
  const fetchMesAcceptedMessage = async (floor) => {
    try {
      const res = await fetch(`http://localhost:${shopfloorPorts[floor]}/mes-accepted`);
      if (!res.ok) return;
      const data = await res.json();
      console.log(`[MES-ACCEPTED][${floor}]`, data.message); // Debug log
      setMesAcceptedMessages((prev) => ({ ...prev, [floor]: data.message }));
    } catch (err) {
      // Ignore fetch errors for now
    }
  };
  // ===== Poll MES acceptance messages every 2s =====
  useEffect(() => {
    shopfloors.forEach(fetchMesAcceptedMessage);
    const interval = setInterval(() => {
      shopfloors.forEach(fetchMesAcceptedMessage);
    }, 2000);
    return () => clearInterval(interval);
  }, []);
  const [reports, setReports] = useState([]);
  const [status, setStatus] = useState({});
  const [capacities, setCapacities] = useState({});
  const [remainingCapacity, setRemainingCapacity] = useState({});
  const [dateRange, setDateRange] = useState({ start: "", end: "" });
  const [justSubmitted, setJustSubmitted] = useState({});
  const [comments, setComments] = useState({});
  const [currentOrderId, setCurrentOrderId] = useState(null);
  const [allocatedFloors, setAllocatedFloors] = useState({}); // { shopfloorX: number }
  const cardRefs = useRef({});
  const [activeFloor, setActiveFloor] = useState(null);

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
        [floor]:
          status[floor] && data.remaining !== undefined
            ? data.remaining
            : prev[floor] ?? capacities[floor] ?? data.capacity,
      }));

      setCapacities((prev) => ({
        ...prev,
        [floor]: prev[floor] ?? data.capacity,
      }));
    } catch (err) {
      console.error(`Failed to fetch remaining capacity for ${floor}:`, err);
    }
  };

  // ===== Fetch comments from MES =====
  const fetchCommentsFromMES = async (floor) => {
    try {
      const res = await fetch(`http://localhost:${shopfloorPorts[floor]}/comments`);
      if (!res.ok) return;
      const data = await res.json();
      setComments((prev) => ({ ...prev, [floor]: data }));
    } catch (err) {
      console.error(`Failed to fetch comments for ${floor}:`, err);
    }
  };
  
  // ===== Load reports & status =====
  const loadReports = async () => {
    try {
      const data = await fetchReports("mongo");

      // Determine allocation set to use for the active order
      const allocationDocs = data
        .filter((d) => d.type === "allocation")
        .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

      let desiredOrderId = currentOrderId;
      if (!desiredOrderId && allocationDocs.length > 0) {
        // If no currentOrderId yet, adopt from latest allocation
        desiredOrderId = allocationDocs[0].OrderID || allocationDocs[0].ProductionScheduleID;
        if (desiredOrderId) setCurrentOrderId(desiredOrderId);
      }

      if (desiredOrderId) {
        const allocForOrder = allocationDocs.find(
          (a) => (a.OrderID || a.ProductionScheduleID) === desiredOrderId
        );
        if (allocForOrder && allocForOrder.allocations && typeof allocForOrder.allocations === "object") {
          setAllocatedFloors(allocForOrder.allocations);
        }
      }

      // Merge backend data with existing reports to preserve fields like Produced/Defective/Equipment
      setReports((prevReports) => {
        const mergedReports = data.map((r) => {
          const floor = r.ShopFloorID?.toLowerCase();
          const orderId = r.OrderID || r.ProductionScheduleID;

          // Find previous report with same floor & order
          const old = prevReports.find(
            (pr) =>
              pr.ShopFloorID?.toLowerCase() === floor &&
              (pr.OrderID || pr.ProductionScheduleID) === orderId
          );

          if (old) {
            // Merge old values if new data missing
            return {
              ...old,
              ...r,
              Produced: r.Produced ?? old.Produced,
              Defective: r.Defective ?? old.Defective,
              EquipmentUsed: r.EquipmentUsed ?? old.EquipmentUsed,
              Equipment: r.Equipment ?? old.Equipment,
              Status: r.Status ?? old.Status,
            };
          }

          return r;
        });

        return mergedReports;
      });

      // Update shopfloor status
      const heartbeat = await fetchShopfloorStatus();
      const updatedStatus = {};
      shopfloors.forEach((sf) => {
        const floorData = heartbeat[sf];
        updatedStatus[sf] = floorData ? isActive(floorData.lastActive) : false;
      });
      setStatus(updatedStatus);

      // Fetch remaining capacity & comments
      shopfloors.forEach((sf) => {
        fetchRemainingFromMES(sf);
        fetchCommentsFromMES(sf);
      });
    } catch (err) {
      console.error("Error fetching reports or status:", err);
    }
  };
  // ===== Fetch current order id for filtering reports =====
  useEffect(() => {
    (async () => {
      try {
        const ord = await fetchLatestOrder();
        if (ord) {
          setCurrentOrderId(ord.ProductionScheduleID || ord.OrderID);
        }
      } catch (e) {
        // ignore
      }
    })();
  }, []);
  // ===== Fetch capacity initially =====
  const fetchCapacity = async (floor) => {
    try {
      const res = await fetch(`http://localhost:${shopfloorPorts[floor]}/getCapacity`);
      const data = await res.json();
      setCapacities((prev) => ({ ...prev, [floor]: prev[floor] ?? data.capacity }));
      setRemainingCapacity((prev) => ({
        ...prev,
        [floor]: prev[floor] ?? data.remaining ?? data.capacity,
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

  // ===== Auto-refresh remaining & comments every 3s =====
  useEffect(() => {
    const interval = setInterval(() => {
      shopfloors.forEach((sf) => {
        fetchRemainingFromMES(sf);
        fetchCommentsFromMES(sf);
      });
    }, 3000);
    return () => clearInterval(interval);
  }, [status, capacities]);

  // ===== Observe cards to highlight active navbar item =====
  useEffect(() => {
    const els = shopfloors.map((sf) => cardRefs.current[sf]).filter(Boolean);
    if (els.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        // Pick the most visible entry
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        const top = visible[0];
        if (top) {
          const key = Object.entries(cardRefs.current).find(([, el]) => el === top.target)?.[0];
          if (key) setActiveFloor(key);
        }
      },
      {
        root: null,
        threshold: [0.35, 0.5, 0.75],
        rootMargin: "-72px 0px -40% 0px", // account for sticky nav and header
      }
    );

    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [reports, allocatedFloors, status]);

  // ===== Handle capacity change =====
  const handleCapacityChange = (sf, value) => {
    setCapacities((prev) => ({ ...prev, [sf]: Number(value) }));
  };

  // ===== Handle date change =====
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
      const response = await fetch(`http://localhost:${shopfloorPorts[sf]}/updateCapacity`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          capacity,
          startDate: dateRange.start,
          endDate: dateRange.end,
        }),
      });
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
        const response = await fetch(`http://localhost:${shopfloorPorts[sf]}/updateCapacity`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            capacity,
            startDate: dateRange.start,
            endDate: dateRange.end,
          }),
        });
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

  // ===== Mark order as completed =====
const handleCompleteOrder = async (sf, report) => {
  try {
    const response = await fetch(`http://localhost:${shopfloorPorts[sf]}/completeOrder`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        orderId: report.OrderID || report.ProductionScheduleID,
        ShopFloorID: sf,
        Produced: report.Produced ?? 0,
        Defective: report.Defective ?? 0,
        EquipmentUsed: report.EquipmentUsed ?? report.Equipment ?? []
      }),
    });

    const res = await response.json();
    if (!res.success) throw new Error(res.message || "Failed to complete order");

    // Update reports locally without losing existing data
    setReports(prev =>
      prev.map(r =>
        (r.OrderID || r.ProductionScheduleID) === (report.OrderID || report.ProductionScheduleID)
          ? { ...r, Status: "Completed" }
          : r
      )
    );

    alert(`Order ${report.OrderID || report.ProductionScheduleID} marked as completed for ${sf}`);
  } catch (err) {
    console.error(err);
    alert("Failed to mark order as completed");
  }
};

  return (
    <div className="shopfloor-container">
      <h2>Shopfloor Dashboard</h2>

      {/* Sticky in-page navbar for quick navigation to each shopfloor */}
      <div
        style={{
          position: "sticky",
          top: 56,
          zIndex: 10,
          background: "#ffffff",
          padding: "8px 12px",
          borderRadius: 10,
          boxShadow: "0 1px 3px rgba(0,0,0,0.08)",
          marginBottom: 12,
          display: "flex",
          flexWrap: "wrap",
          gap: 8,
          alignItems: "center",
        }}
      >
        <span style={{ fontWeight: 700, color: "#334155", marginRight: 6 }}>Navigation:</span>
        {shopfloors.map((sf) => (
          <button
            key={sf}
            onClick={() => cardRefs.current[sf]?.scrollIntoView({ behavior: "smooth", block: "start" })}
            style={{
              padding: "6px 12px",
              borderRadius: 9999,
              border: activeFloor === sf ? "1px solid #93c5fd" : "1px solid #e5e7eb",
              background:
                activeFloor === sf
                  ? "linear-gradient(135deg, #dbeafe 0%, #bfdbfe 100%)"
                  : "linear-gradient(135deg, #f8fafc 0%, #eef2ff 100%)",
              color: activeFloor === sf ? "#0f172a" : "#1f2937",
              cursor: "pointer",
              fontWeight: 600,
              boxShadow:
                activeFloor === sf
                  ? "0 2px 6px rgba(59,130,246,0.3)"
                  : "0 1px 2px rgba(0,0,0,0.04)",
            }}
            onMouseOver={(e) => (e.currentTarget.style.background = "linear-gradient(135deg, #e2e8f0 0%, #dbeafe 100%)")}
            onMouseOut={(e) => (e.currentTarget.style.background = "linear-gradient(135deg, #f8fafc 0%, #eef2ff 100%)")}
            title={`Go to ${sf.toUpperCase()}`}
          >
            {sf.toUpperCase()}
          </button>
        ))}
        <div style={{ marginLeft: "auto" }}>
          <button
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            style={{
              padding: "6px 12px",
              borderRadius: 8,
              border: "1px solid #e5e7eb",
              background: "linear-gradient(135deg, #fef3c7 0%, #fde68a 100%)",
              color: "#7c2d12",
              cursor: "pointer",
              fontWeight: 700,
              boxShadow: "0 1px 2px rgba(0,0,0,0.04)",
            }}
            onMouseOver={(e) => (e.currentTarget.style.background = "linear-gradient(135deg, #fde68a 0%, #facc15 100%)")}
            onMouseOut={(e) => (e.currentTarget.style.background = "linear-gradient(135deg, #fef3c7 0%, #fde68a 100%)")}
            title="Back to top"
          >
            Back to top
          </button>
        </div>
      </div>

      <div className="date-range-section">
        <label>Start Date:</label>
        <input type="date" value={dateRange.start} onChange={(e) => handleDateChange("start", e.target.value)} />
        <label>End Date:</label>
        <input type="date" value={dateRange.end} onChange={(e) => handleDateChange("end", e.target.value)} />
      </div>

      <div className="shopfloor-cards">
        {shopfloors.map((floor) => {
          const report = reports.find(
            (r) =>
              r.type === "report" &&
              (r.OrderID === currentOrderId || r.ProductionScheduleID === currentOrderId) &&
              r.ShopFloorID?.toLowerCase() === floor
          );
          
          // DEBUG: Log filtering for shopfloor1 and shopfloor3
          if (floor === "shopfloor1" || floor === "shopfloor3") {
            console.log(`[DEBUG ${floor}] currentOrderId:`, currentOrderId);
            console.log(`[DEBUG ${floor}] allocatedFloors[${floor}]:`, allocatedFloors?.[floor]);
            console.log(`[DEBUG ${floor}] report found:`, report ? `YES (OrderID: ${report.OrderID})` : "NO");
            const allReportsForFloor = reports.filter(r => r.ShopFloorID?.toLowerCase() === floor);
            console.log(`[DEBUG ${floor}] all reports for this floor:`, allReportsForFloor.map(r => ({ type: r.type, OrderID: r.OrderID || r.ProductionScheduleID })));
          }
          
          const active = status[floor];
          const isAllocated = Number(allocatedFloors?.[floor] || 0) > 0;

          return (
            <div
              key={floor}
              ref={(el) => (cardRefs.current[floor] = el)}
              className="shopfloor-card"
              style={{ scrollMarginTop: 80 }}
            >
              <h3>{floor.toUpperCase()}</h3>
              <p className={`status ${active ? "active" : "inactive"}`}>{active ? "Active" : "Inactive"}</p>
              {/* MES Acceptance Message */}
              {report && mesAcceptedMessages[floor] && mesAcceptedMessages[floor].includes(report.OrderID || report.ProductionScheduleID) && (
                <div
                  className="mes-accepted-message"
                  style={{
                    color: mesAcceptedMessages[floor].toLowerCase().includes('rejected') ? '#B22222' : '#228B22',
                    fontWeight: 600,
                    marginBottom: 8
                  }}
                >
                  {mesAcceptedMessages[floor].toLowerCase().includes('rejected')
                    ? `Order ${report.OrderID || report.ProductionScheduleID} is rejected by MES`
                    : `Order ${report.OrderID || report.ProductionScheduleID} is accepted by MES`}
                </div>
              )}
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
                <p className="remaining-capacity">Remaining Capacity: {remainingCapacity[floor] ?? "N/A"}</p>
                <button onClick={() => handleSubmitSingleCapacity(floor)} className="submit-single-btn">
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
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>{report.OrderID || report.ProductionScheduleID}</td>
                      <td>{report.Produced}</td>
                      <td>{report.Defective}</td>
                      <td>{Array.isArray(report.EquipmentUsed) ? report.EquipmentUsed.join(", ") : report.Equipment || report.EquipmentUsed}</td>
                      <td>{new Date(report.timestamp).toLocaleString()}</td>
                      <td>
                        <button className="complete-btn" onClick={() => handleCompleteOrder(floor, report)}>
                          Complete
                        </button>
                      </td>
                    </tr>
                  </tbody>
                </table>
              ) : isAllocated ? (
                <p>Allocated for order {currentOrderId}. Waiting for report...</p>
              ) : (
                <p>Not allocated for current order.</p>
              )}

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
