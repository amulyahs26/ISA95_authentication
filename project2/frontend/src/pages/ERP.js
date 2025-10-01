import React, { useEffect, useState } from "react";
import './styles/ERP.css';


function ERPDashboard() {
  const [reports, setReports] = useState([]);
  const [orders, setOrders] = useState([]);
  const [source, setSource] = useState("mongo");
  const [latestOnly, setLatestOnly] = useState(false);

  const [order, setOrder] = useState({
    ProductionScheduleID: "",
    MaterialID: "",
    Description: "",
    Requested: "",
    Unit: "bottles",
  });
  const [orderId, setOrderId] = useState("");


  // Load user orders from backend
  useEffect(() => {
    async function fetchOrders() {
      try {
        const res = await fetch("http://localhost:4100/api/erp/orders", { credentials: 'include' });
        const data = await res.json();
        if (data.success) {
          setOrders(data.orders);
        } else {
          setOrders([]);
        }
      } catch {
        setOrders([]);
      }
    }
    fetchOrders();
  }, []);

  // Fetch unique order ID from backend when page loads
  useEffect(() => {
    async function fetchOrderId() {
      try {
        const res = await fetch("http://localhost:4100/api/erp/order-id", { credentials: 'include' });
        const data = await res.json();
        setOrderId(data.orderId);
        setOrder((prev) => ({ ...prev, ProductionScheduleID: data.orderId }));
      } catch (err) {
        setOrderId("");
      }
    }
    fetchOrderId();
  }, []);

  // Get userId from localStorage (set in App.js)
  const userId = (() => {
    try {
      const user = JSON.parse(localStorage.getItem("user"));
      return user?.userId || null;
    } catch {
      return null;
    }
  })();

  // Fetch MES combined reports for this user only
  const fetchReports = async () => {
    if (!userId) return setReports([]);
    try {
      const res = await fetch(`http://localhost:4000/combined-reports/user/${userId}`);
      const data = await res.json();
      setReports(Array.isArray(data) ? data : []);
    } catch {
      setReports([]);
    }
  };

  // Submit order
  const submitOrder = async (e) => {
    e.preventDefault();
    const payload = {
      ProductionScheduleID: orderId,
      Product: { MaterialID: order.MaterialID, Description: order.Description },
      Quantity: { Requested: parseInt(order.Requested, 10), Unit: order.Unit },
      timestamp: new Date().toISOString(),
    };

    try {
      const res = await fetch("http://localhost:4100/api/erp/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: 'include',
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (data.success) {
        alert("Order sent to MES!");
        // Refresh orders
        try {
          const res2 = await fetch("http://localhost:4100/api/erp/orders", { credentials: 'include' });
          const data2 = await res2.json();
          if (data2.success) setOrders(data2.orders);
        } catch {}
        setOrder({
          ProductionScheduleID: "",
          MaterialID: "",
          Description: "",
          Requested: "",
          Unit: "bottles",
        });
        // Fetch a new order ID for the next order
        try {
          const res2 = await fetch("http://localhost:4100/api/erp/order-id", { credentials: 'include' });
          const data2 = await res2.json();
          setOrderId(data2.orderId);
          setOrder((prev) => ({ ...prev, ProductionScheduleID: data2.orderId }));
        } catch {}
      } else {
        alert("Failed to send order");
      }
    } catch (err) {
      console.error("Error sending order:", err);
      alert("Error sending order");
    }
  };

  useEffect(() => {
    fetchReports();
    const interval = setInterval(fetchReports, 2000);
    return () => clearInterval(interval);
  }, [userId, source, latestOnly]);

  return (
    <div className="erp-container">
      <header className="erp-header">
        <h1>ERP Dashboard</h1>
      </header>

      <section className="erp-section erp-dashboard-grid">
        {/* Order Form */}
        <div className="erp-form-container">
          <h2 className="form-title">Create New Production Order</h2>
          <form className="erp-form" onSubmit={submitOrder}>
            <input type="text" placeholder="Production Schedule ID" value={orderId} readOnly style={{ backgroundColor: '#eee', cursor: 'not-allowed' }} required />
            <input type="text" placeholder="Material ID" value={order.MaterialID} onChange={(e) => setOrder({ ...order, MaterialID: e.target.value })} required />
            <input type="text" placeholder="Description" value={order.Description} onChange={(e) => setOrder({ ...order, Description: e.target.value })} required />
            <input type="number" placeholder="Requested Quantity" value={order.Requested} onChange={(e) => setOrder({ ...order, Requested: e.target.value })} required />
            <select value={order.Unit} onChange={(e) => setOrder({ ...order, Unit: e.target.value })}>
              <option value="bottles">Bottles</option>
              <option value="boxes">Boxes</option>
              <option value="units">Units</option>
            </select>
            <button type="submit" className="erp-btn">Send Order</button>
          </form>
        </div>

        {/* Orders Table */}
        <div className="erp-orders-container">
          <h2>Submitted Orders</h2>
          <div className="table-wrapper">
            <table className="erp-table">
              <thead>
                <tr>
                  <th>Order ID</th>
                  <th>Material</th>
                  <th>Description</th>
                  <th>Requested</th>
                  <th>Unit</th>
                  <th>Status</th>
                  <th>Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o, i) => (
                  <tr key={i}>
                    <td>{o.ProductionScheduleID}</td>
                    <td>{o.Product?.MaterialID}</td>
                    <td>{o.Product?.Description}</td>
                    <td>{o.Quantity?.Requested}</td>
                    <td>{o.Quantity?.Unit}</td>
                    <td>{o.Status}</td>
                    <td>{new Date(o.timestamp).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Controls */}
      <section className="erp-section controls-section">
        <div className="controls">
          <div className="control-item">
            <label>Data Source:</label>
            <select value={source} onChange={(e) => setSource(e.target.value)}>
              <option value="mongo">MongoDB</option>
              <option value="cosmos">CosmosDB</option>
            </select>
          </div>
          <div className="control-item">
            <label>
              <input type="checkbox" checked={latestOnly} onChange={(e) => setLatestOnly(e.target.checked)} /> Latest Report Only
            </label>
          </div>
          <button className="erp-btn" onClick={fetchReports}>Refresh</button>
        </div>
      </section>

      {/* MES Combined Reports */}
      <section className="erp-section">
        <h2>MES Combined Reports</h2>
        <div className="table-wrapper">
          <table className="erp-table">
            <thead>
              <tr>
                <th>Order ID</th>
                <th>Status</th>
                <th>Produced</th>
                <th>Defective</th>
                <th>Equipment</th>
                <th>Timestamp</th>
              </tr>
            </thead>
            <tbody>
              {reports.map((r, i) => (
                <tr key={i}>
                  <td>{r.ProductionScheduleID || r.OrderID}</td>
                  <td>
                    <span className={`status ${r.Status?.toLowerCase() || "pending"}`}>
                      {r.Status || "In Progress"}
                    </span>
                  </td>
                  <td>{r.Quantity?.Produced || r.Produced}</td>
                  <td>{r.Quantity?.Defective || r.Defective}</td>
                  <td>{Array.isArray(r.EquipmentUsed) ? r.EquipmentUsed.join(", ") : r.Equipment}</td>
                  <td>{r.timestamp ? new Date(r.timestamp).toLocaleString() : "N/A"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <footer className="erp-footer">
        MES-ERP Integration © 2025
      </footer>
    </div>
  );
}

export default ERPDashboard;
