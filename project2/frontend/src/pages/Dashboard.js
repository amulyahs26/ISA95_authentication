
import React, { useEffect, useState } from "react";
import { fetchReports } from "../services/api";
import "./styles/Dashboard.css";

// Helper to fetch user orders from backend
async function fetchUserOrders() {
  try {
    const res = await fetch("http://localhost:4100/api/erp/orders", { credentials: 'include' });
    const data = await res.json();
    if (data.success) {
      return data.orders.map(o => o.ProductionScheduleID);
    }
    return [];
  } catch {
    return [];
  }
}

function Dashboard() {
  const [reports, setReports] = useState([]);


  const loadReports = async () => {
    try {
      // Get user order IDs
      const userOrderIds = await fetchUserOrders();
      if (userOrderIds.length === 0) {
        setReports([]);
        return;
      }
      // Fetch all reports
      const data = await fetchReports("mongo");
      // Only include reports for user's orders
      const filtered = (Array.isArray(data) ? data : [data]).filter(r =>
        userOrderIds.includes(r.OrderID || r.ProductionScheduleID)
      );
      // Get latest per order
      const latestPerOrder = Object.values(
        filtered.reduce((acc, r) => {
          const orderId = r.OrderID || r.ProductionScheduleID;
          if (!acc[orderId] || new Date(r.timestamp) > new Date(acc[orderId].timestamp)) {
            acc[orderId] = r;
          }
          return acc;
        }, {})
      );
      // Sort by timestamp descending
      latestPerOrder.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
      setReports(latestPerOrder);
    } catch (err) {
      console.error("Error fetching reports:", err);
    }
  };

  useEffect(() => {
    loadReports();
    const interval = setInterval(loadReports, 5000); // Refresh every 5 seconds
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="dashboard-container">
      <h2>Dashboard - Latest Production Reports</h2>
      {reports.length === 0 ? (
        <p>No reports found.</p>
      ) : (
        <table className="dashboard-table">
          <thead>
            <tr>
              <th>OrderID</th>
              <th>ShopFloor</th>
              <th>Produced</th>
              <th>Defective</th>
              <th>Equipment</th>
              <th>Timestamp</th>
            </tr>
          </thead>
          <tbody>
            {reports.map((r, idx) => (
              <tr key={idx}>
                <td>{r.OrderID || r.ProductionScheduleID}</td>
                <td>{r.ShopFloorID || (r.EquipmentUsed ? "Multiple" : "N/A")}</td>
                <td>{r.Produced ?? r.Quantity?.Produced ?? 0}</td>
                <td>{r.Defective ?? r.Quantity?.Defective ?? 0}</td>
                <td>
                  {Array.isArray(r.EquipmentUsed)
                    ? r.EquipmentUsed.join(", ")
                    : r.Equipment || "N/A"}
                </td>
                <td>{r.timestamp ? new Date(r.timestamp).toLocaleString() : "N/A"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

export default Dashboard;
