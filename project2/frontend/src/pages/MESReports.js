import React, { useEffect, useState } from "react";
import "./styles/MES.css";

function MESReports() {
  const [reports, setReports] = useState([]);
  const [source, setSource] = useState("mongo");
  const [latestOnly, setLatestOnly] = useState(false);
  const [comments, setComments] = useState({});
  const [combinedReports, setCombinedReports] = useState([]);
  const [combinedOnly, setCombinedOnly] = useState(false);
  const [dateStart, setDateStart] = useState("");
  const [dateEnd, setDateEnd] = useState("");
  const [statusFilter, setStatusFilter] = useState("all"); // all | completed | inprogress
  const [selectedRows, setSelectedRows] = useState({}); // { rowKey: true }

  // Get userId from localStorage (set in App.js)
  const userId = (() => {
    try {
      const user = JSON.parse(localStorage.getItem("user"));
      return user?.userId || null;
    } catch {
      return null;
    }
  })();

  // Map ShopFloorID to its port
  const shopfloorPorts = {
    shopfloor1: 5101,
    shopfloor2: 5102,
    shopfloor3: 5103,
    shopfloor4: 5104,
    shopfloor5: 5105,
  };

  // Fetch reports from backend (always 4000)
  const fetchReports = async () => {
    try {
      const endpoint = latestOnly
        ? `http://localhost:4000/reports/latest?source=${source}`
        : `http://localhost:4000/reports?source=${source}`;
      const res = await fetch(endpoint);
      const data = await res.json();
      const allReports = (Array.isArray(data) ? data : [data]).filter(
        (r) => r && r.type === "report"
      );

      // Combine reports by shopfloor + order, keeping InProgress data
      const latestMap = {};
      allReports.forEach((r) => {
        const shopfloorId = r.ShopFloorID || "Unknown";
        const orderId = r.ProductionScheduleID || r.OrderID || "unknown";
        const key = `${shopfloorId}-${orderId}`;

        if (!latestMap[key]) {
          latestMap[key] = r;
        } else {
          const prev = latestMap[key];
          latestMap[key] = {
            ...prev,
            ...r,
            Quantity: {
              Produced:
                r.Quantity?.Produced ?? prev.Quantity?.Produced ?? r.Produced ?? prev.Produced,
              Defective:
                r.Quantity?.Defective ?? prev.Quantity?.Defective ?? r.Defective ?? prev.Defective,
            },
            EquipmentUsed: r.EquipmentUsed ?? prev.EquipmentUsed ?? r.Equipment ?? prev.Equipment,
          };
        }
      });

      // Sort reports by timestamp descending (newest first)
      let sortedReports = Object.values(latestMap).sort((a, b) => {
        const ta = new Date(a.timestamp || 0).getTime();
        const tb = new Date(b.timestamp || 0).getTime();
        return tb - ta;
      });

      // Apply date filter if set
      if (dateStart || dateEnd) {
        const startMs = dateStart ? new Date(dateStart).setHours(0,0,0,0) : null;
        const endMs = dateEnd ? new Date(dateEnd).setHours(23,59,59,999) : null;
        sortedReports = sortedReports.filter((r) => {
          const t = r.timestamp ? new Date(r.timestamp).getTime() : 0;
          if (startMs !== null && t < startMs) return false;
          if (endMs !== null && t > endMs) return false;
          return true;
        });
      }
      setReports(sortedReports);
    } catch (err) {
      console.error("Error fetching reports:", err);
      setReports([]);
    }
  };

  // Fetch combined reports for this user only
  const fetchCombinedReports = async () => {
    if (!userId) return setCombinedReports([]);
    try {
      const res = await fetch(`http://localhost:4000/combined-reports/user/${userId}`);
      let data = await res.json();
      let arr = Array.isArray(data) ? data : [];
      // Apply date filter if set
      if (dateStart || dateEnd) {
        const startMs = dateStart ? new Date(dateStart).setHours(0,0,0,0) : null;
        const endMs = dateEnd ? new Date(dateEnd).setHours(23,59,59,999) : null;
        arr = arr.filter((r) => {
          const t = r.timestamp ? new Date(r.timestamp).getTime() : 0;
          if (startMs !== null && t < startMs) return false;
          if (endMs !== null && t > endMs) return false;
          return true;
        });
      }
      // Sort newest first so latest combined orders appear on top
      arr = arr.sort((a, b) => {
        const ta = new Date(a.timestamp || 0).getTime();
        const tb = new Date(b.timestamp || 0).getTime();
        return tb - ta;
      });
      setCombinedReports(arr);
    } catch {
      setCombinedReports([]);
    }
  };

  const handleDecision = async (shopfloorId, orderId, decision) => {
    const port = shopfloorPorts[shopfloorId];
    try {
      // Update Shopfloor
      await fetch(`http://localhost:${port}/updateMESStatus`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, status: decision }),
      });

      // Update MES backend for persistence
      await fetch(`http://localhost:4000/updateMESStatus`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shopfloorId, orderId, status: decision }),
      });

      // Update frontend state immediately
      setReports((prev) =>
        prev.map((r) =>
          r.ShopFloorID === shopfloorId && (r.ProductionScheduleID || r.OrderID) === orderId
            ? { ...r, MESStatus: decision }
            : r
        )
      );
    } catch (err) {
      console.error("Error updating MESStatus:", err);
    }
  };

  const handleCommentChange = (rowKey, text) => {
    setComments((prev) => ({ ...prev, [rowKey]: text }));
  };

  const sendComment = async (shopfloorId, orderId, rowKey) => {
    const comment = comments[rowKey] || "";
    if (!comment.trim()) {
      alert("Please enter a comment before sending.");
      return;
    }
    const port = shopfloorPorts[shopfloorId];
    if (!port) {
      alert(`Unknown shopfloor: ${shopfloorId}`);
      return;
    }
    try {
      const res = await fetch(`http://localhost:${port}/comment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, comment }),
      });
      if (res.ok) {
        alert(`Comment sent to ${shopfloorId} for Order ${orderId}`);
        setComments((prev) => ({ ...prev, [rowKey]: "" }));
      } else alert("Failed to send comment");
    } catch (err) {
      console.error("Error sending comment:", err);
      alert("Error sending comment");
    }
  };

  useEffect(() => {
    fetchReports();
    fetchCombinedReports();
    const interval = setInterval(() => {
      fetchReports();
      fetchCombinedReports();
    }, 2000);
    return () => clearInterval(interval);
  }, [source, latestOnly, dateStart, dateEnd]);

  return (
    <div className="mes-reports-container">
      <h1>MES Reports</h1>

      <div
        className="controls"
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 12,
          alignItems: "center",
          background: "#f8fafc",
          padding: "12px 16px",
          borderRadius: 10,
          boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
          marginBottom: 12,
        }}
      >
        <label style={{ fontWeight: 600, color: "#334155" }}>Data Source:</label>
        <select
          value={source}
          onChange={(e) => setSource(e.target.value)}
          style={{
            padding: "8px 10px",
            borderRadius: 8,
            border: "1px solid #d1d5db",
            background: "#fff",
            color: "#111827",
          }}
        >
          <option value="mongo">MongoDB</option>
          <option value="cosmos">CosmosDB</option>
        </select>

        <label
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            background: "#eef2ff",
            padding: "6px 10px",
            borderRadius: 9999,
            border: "1px solid #e5e7eb",
          }}
        >
          <input
            type="checkbox"
            checked={latestOnly}
            onChange={(e) => setLatestOnly(e.target.checked)}
          />
          <span style={{ fontWeight: 600, color: "#334155" }}>Latest Only</span>
        </label>

        <label
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            background: "#ecfeff",
            padding: "6px 10px",
            borderRadius: 9999,
            border: "1px solid #e5e7eb",
          }}
        >
          <input
            type="checkbox"
            checked={combinedOnly}
            onChange={(e) => setCombinedOnly(e.target.checked)}
          />
          <span style={{ fontWeight: 600, color: "#334155" }}>Combined Only</span>
        </label>

        <div style={{ display: "inline-flex", gap: 8, alignItems: "center", marginLeft: 12 }}>
          <label style={{ fontWeight: 600, color: "#334155" }}>Start:</label>
          <input
            type="date"
            value={dateStart}
            onChange={(e) => setDateStart(e.target.value)}
            style={{
              padding: "8px 10px",
              borderRadius: 8,
              border: "1px solid #d1d5db",
              background: "#fff",
              color: "#111827",
            }}
          />
          <label style={{ fontWeight: 600, color: "#334155" }}>End:</label>
          <input
            type="date"
            value={dateEnd}
            onChange={(e) => setDateEnd(e.target.value)}
            style={{
              padding: "8px 10px",
              borderRadius: 8,
              border: "1px solid #d1d5db",
              background: "#fff",
              color: "#111827",
            }}
          />
        </div>

        <label style={{ marginLeft: 12, fontWeight: 600, color: "#334155" }}>Status:</label>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          style={{
            padding: "8px 10px",
            borderRadius: 8,
            border: "1px solid #d1d5db",
            background: "#fff",
            color: "#111827",
          }}
        >
          <option value="all">All</option>
          <option value="completed">Completed</option>
          <option value="inprogress">In Progress</option>
        </select>

        <button 
          onClick={fetchReports}
          style={{
            backgroundColor: "#2563eb",
            color: "white",
            padding: "8px 16px",
            border: "none",
            borderRadius: "6px",
            cursor: "pointer",
            fontWeight: 600,
            fontSize: "14px",
            transition: "all 0.2s",
            boxShadow: "0 2px 4px rgba(37, 99, 235, 0.2)"
          }}
          onMouseOver={(e) => e.target.style.backgroundColor = "#1d4ed8"}
          onMouseOut={(e) => e.target.style.backgroundColor = "#2563eb"}
        >
          🔄 Refresh
        </button>
      </div>

      <div className="table-wrapper">
        <table className="erp-table">
          <thead>
            <tr>
              <th>Shopfloor ID</th>
              <th>Order ID</th>
              <th>Status</th>
              <th>MES Status</th>
              <th>Produced</th>
              <th>Defective</th>
              <th>Equipment</th>
              <th>Timestamp</th>
              <th>Comment</th>
              <th>Decision</th>
            </tr>
          </thead>
          <tbody>
            {/* Merge combined and shopfloor reports, sort by timestamp newest first */}
            {(() => {
              // Build combined report rows
              const combinedRows = combinedReports.map((r, i) => ({
                type: "combined",
                timestamp: r.timestamp,
                data: r,
                key: `combined-${r.ProductionScheduleID || r.OrderID || i}`,
              }));

              // Build shopfloor report rows (with status filter)
              const shopfloorRows = combinedOnly
                ? []
                : reports
                    .filter((r) => {
                      const st = (r.Status || "In Progress").toLowerCase();
                      if (statusFilter === "completed") return st === "completed";
                      if (statusFilter === "inprogress") return st !== "completed";
                      return true;
                    })
                    .map((r, i) => ({
                      type: "shopfloor",
                      timestamp: r.timestamp,
                      data: r,
                      key: `shopfloor-${r.ShopFloorID}-${r.ProductionScheduleID || r.OrderID || i}`,
                    }));

              // Group by OrderID, then sort groups by latest timestamp
              const grouped = {};
              
              // Add combined reports to groups
              combinedRows.forEach(row => {
                const orderId = row.data.ProductionScheduleID || row.data.OrderID;
                if (!grouped[orderId]) grouped[orderId] = { combined: null, shopfloors: [], latestTime: 0 };
                grouped[orderId].combined = row;
                const t = new Date(row.timestamp || 0).getTime();
                if (t > grouped[orderId].latestTime) grouped[orderId].latestTime = t;
              });
              
              // Add shopfloor reports to groups
              shopfloorRows.forEach(row => {
                const orderId = row.data.ProductionScheduleID || row.data.OrderID;
                if (!grouped[orderId]) grouped[orderId] = { combined: null, shopfloors: [], latestTime: 0 };
                grouped[orderId].shopfloors.push(row);
                const t = new Date(row.timestamp || 0).getTime();
                if (t > grouped[orderId].latestTime) grouped[orderId].latestTime = t;
              });
              
              // Sort groups by latestTime descending (newest order first)
              const sortedGroups = Object.entries(grouped).sort((a, b) => b[1].latestTime - a[1].latestTime);
              
              // Build final row list: for each group, show combined first (if exists), then shopfloors sorted by timestamp desc
              const allRows = [];
              sortedGroups.forEach(([orderId, group]) => {
                if (group.combined) allRows.push(group.combined);
                const sortedShopfloors = group.shopfloors.sort((a, b) => {
                  const ta = new Date(a.timestamp || 0).getTime();
                  const tb = new Date(b.timestamp || 0).getTime();
                  return tb - ta;
                });
                allRows.push(...sortedShopfloors);
              });

              return allRows.map((row) => {
                if (row.type === "combined") {
                  const r = row.data;
                  return (
                    <tr
                      key={row.key}
                      style={{ background: "#e6ffe6", fontWeight: 600 }}
                    >
                      <td>
                        {Array.isArray(r.EquipmentUsed) && r.EquipmentUsed.length > 0
                          ? r.EquipmentUsed.map((_, idx) => `shopfloor${idx + 1}`).join(", ")
                          : "-"}
                      </td>
                      <td>{r.ProductionScheduleID || r.OrderID}</td>
                      <td>
                        <span className="status completed">Combined</span>
                      </td>
                      <td>Success</td>
                      <td>{r.Quantity?.Produced ?? ""}</td>
                      <td>{r.Quantity?.Defective ?? ""}</td>
                      <td>
                        {Array.isArray(r.EquipmentUsed)
                          ? r.EquipmentUsed.join(", ")
                          : r.EquipmentUsed ?? ""}
                      </td>
                      <td>{r.timestamp ? new Date(r.timestamp).toLocaleString() : ""}</td>
                      <td colSpan={2} style={{ color: "#228B22" }}>
                        MES Combined Report
                      </td>
                    </tr>
                  );
                } else {
                  // Shopfloor report row
                  const r = row.data;
                  const i = 0; // not used for key anymore
                  const orderId = r.ProductionScheduleID || r.OrderID || `order-${i}`;
                  const shopfloorId = r.ShopFloorID || "Unknown";
                  if (!shopfloorId || shopfloorId === "Unknown") return null;

                  const rowKey = `${shopfloorId}-${orderId}`;
                  const isCompleted = r.Status === "Completed";
                  const decidedAccepted = r.MESStatus === "Accepted";
                  const decidedRejected = r.MESStatus === "Rejected";

                  return (
                    <tr key={rowKey}>
                      <td>
                        {statusFilter !== "completed" && !isCompleted && (
                          <input
                            type="checkbox"
                            checked={!!selectedRows[rowKey]}
                            onChange={(e) =>
                              setSelectedRows((prev) => ({ ...prev, [rowKey]: e.target.checked }))
                            }
                            title="Select to delete"
                          />
                        )}
                        {shopfloorId}
                      </td>
                      <td>{orderId}</td>
                      <td>
                        <span className={`status ${r.Status?.toLowerCase() || "pending"}`}>
                          {r.Status || "In Progress"}
                        </span>
                      </td>
                      <td>{r.MESStatus || "Pending"}</td>
                      <td>{r.Quantity?.Produced ?? r.Produced ?? ""}</td>
                      <td>{r.Quantity?.Defective ?? r.Defective ?? ""}</td>
                      <td>
                        {Array.isArray(r.EquipmentUsed)
                          ? r.EquipmentUsed.join(", ")
                          : r.EquipmentUsed ?? ""}
                      </td>
                      <td>{r.timestamp ? new Date(r.timestamp).toLocaleString() : ""}</td>
                      <td>
                        <input
                          type="text"
                          placeholder="Write comment"
                          value={comments[rowKey] || ""}
                          onChange={(e) => handleCommentChange(rowKey, e.target.value)}
                          style={{ width: "150px" }}
                        />
                        <button
                          onClick={() => sendComment(shopfloorId, orderId, rowKey)}
                          style={{
                            backgroundColor: "#3498db",
                            color: "white",
                            padding: "4px 8px",
                            border: "none",
                            borderRadius: "4px",
                            marginLeft: "5px",
                            cursor: "pointer",
                          }}
                        >
                          Send
                        </button>
                      </td>
                      <td>
                        <button
                          onClick={() => handleDecision(shopfloorId, orderId, "Accepted")}
                          style={{
                            backgroundColor: "green",
                            color: "white",
                            padding: "4px 8px",
                            border: "none",
                            borderRadius: "4px",
                            marginRight: "5px",
                            cursor: !isCompleted || decidedRejected ? "not-allowed" : "pointer",
                            opacity: !isCompleted || decidedRejected ? 0.5 : 1,
                          }}
                          disabled={!isCompleted || decidedRejected}
                          title={decidedRejected ? "Already Rejected" : ""}
                        >
                          Accept
                        </button>
                        <button
                          onClick={() => handleDecision(shopfloorId, orderId, "Rejected")}
                          style={{
                            backgroundColor: "red",
                            color: "white",
                            padding: "4px 8px",
                            border: "none",
                            borderRadius: "4px",
                            cursor: !isCompleted || decidedAccepted ? "not-allowed" : "pointer",
                            opacity: !isCompleted || decidedAccepted ? 0.5 : 1,
                          }}
                          disabled={!isCompleted || decidedAccepted}
                          title={decidedAccepted ? "Already Accepted" : ""}
                        >
                          Reject
                        </button>
                      </td>
                    </tr>
                  );
                }
              });
            })()}
          </tbody>
        </table>
      </div>
      {!combinedOnly && (
        <div style={{ marginTop: 16, display: "flex", gap: 12, alignItems: "center" }}>
          <button
            onClick={async () => {
              const payload = Object.keys(selectedRows)
                .filter((k) => selectedRows[k])
                .map((k) => {
                  const [shopfloorId, orderId] = k.split("-");
                  return { shopfloorId, orderId };
                });
              if (payload.length === 0) return alert("No rows selected");
              try {
                const res = await fetch("http://localhost:4000/reports/delete", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ items: payload }),
                });
                const out = await res.json();
                if (res.ok && out.success) {
                  alert(`Deleted ${out.deletedCount} in-progress report(s)`);
                  setSelectedRows({});
                  fetchReports();
                } else {
                  alert(out.message || "Failed to delete selected reports");
                }
              } catch (err) {
                console.error(err);
                alert("Error deleting selected reports");
              }
            }}
            style={{
              background: "linear-gradient(135deg, #dc2626 0%, #b91c1c 100%)",
              color: "#fff",
              padding: "10px 20px",
              border: "none",
              borderRadius: "8px",
              cursor: "pointer",
              fontWeight: 600,
              fontSize: "14px",
              boxShadow: "0 4px 6px rgba(220, 38, 38, 0.3)",
              transition: "all 0.2s"
            }}
            onMouseOver={(e) => {
              e.target.style.transform = "translateY(-2px)";
              e.target.style.boxShadow = "0 6px 12px rgba(220, 38, 38, 0.4)";
            }}
            onMouseOut={(e) => {
              e.target.style.transform = "translateY(0)";
              e.target.style.boxShadow = "0 4px 6px rgba(220, 38, 38, 0.3)";
            }}
          >
            🗑️ Delete Selected In-Progress
          </button>
          {Object.keys(selectedRows).filter(k => selectedRows[k]).length > 0 && (
            <span style={{ 
              color: "#dc2626", 
              fontWeight: 600,
              fontSize: "14px",
              padding: "6px 12px",
              backgroundColor: "#fee2e2",
              borderRadius: "6px"
            }}>
              {Object.keys(selectedRows).filter(k => selectedRows[k]).length} selected
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export default MESReports;
