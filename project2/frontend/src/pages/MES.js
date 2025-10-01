import React, { useEffect, useState, useRef } from "react";
import { fetchLatestOrder, allocateOrder, fetchShopfloorStatus } from "../services/api";
import './styles/MES.css';

function MES() {
  const [latestOrder, setLatestOrder] = useState(null);
  const [allocations, setAllocations] = useState({});
  const [lineSelections, setLineSelections] = useState({});
  const [lastActiveTime, setLastActiveTime] = useState({});
  const [capacities, setCapacities] = useState({});
  const [remainingCapacities, setRemainingCapacities] = useState({});
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [mesAcceptedOrders, setMesAcceptedOrders] = useState([]);

  const lastOrderIdRef = useRef(null);

  const SHOPFLOORS = [
    { id: "shopfloor1", url: "http://localhost:5101" },
    { id: "shopfloor2", url: "http://localhost:5102" },
    { id: "shopfloor3", url: "http://localhost:5103" },
    { id: "shopfloor4", url: "http://localhost:5104" },
    { id: "shopfloor5", url: "http://localhost:5105" },
  ];

  // ===== Load remaining capacities from localStorage on mount =====
  useEffect(() => {
    const savedRemaining = localStorage.getItem("remainingCapacities");
    if (savedRemaining) {
      setRemainingCapacities(JSON.parse(savedRemaining));
    }
  }, []);

  // ===== Fetch capacities from shopfloors =====
  const fetchCapacities = async (shopfloors) => {
    const newCapacities = {};
    for (const sf of shopfloors) {
      try {
        const res = await fetch(`${SHOPFLOORS.find(s => s.id === sf).url}/getCapacity`);
        const data = await res.json();
        newCapacities[sf] = data.capacity;
      } catch {
        newCapacities[sf] = 0;
      }
    }

    setCapacities(prev => ({ ...prev, ...newCapacities }));

    // Initialize remaining capacities only if undefined
    setRemainingCapacities(prev => {
      const updated = { ...prev };
      shopfloors.forEach(sf => {
        if (updated[sf] === undefined || updated[sf] === null) {
          updated[sf] = newCapacities[sf];
        }
      });
      localStorage.setItem("remainingCapacities", JSON.stringify(updated));
      return updated;
    });
  };

  // ===== Normalize ERP order =====
  const normalizeOrder = (order) => {
    if (!order) return null;

    const quantity =
      typeof order.Quantity === "object"
        ? { Requested: order.Quantity.Requested, Unit: order.Quantity.Unit }
        : { Requested: Number(order.Quantity), Unit: order.Unit || "" };

    const materialId = order.Product?.MaterialID || "Unknown";
    const description = order.Product?.Description || materialId;

    const shopfloors =
      Array.isArray(order.ShopFloors) && order.ShopFloors.length > 0
        ? order.ShopFloors
        : SHOPFLOORS.map(sf => sf.id);

    const initialAllocations = {};
    const initialLines = {};
    const initialLastActive = {};

    shopfloors.forEach((sf, index) => {
      initialAllocations[sf] = allocations[sf] ?? order.Allocations?.[sf] ?? 0;
      initialLines[sf] = order.Lines?.[sf] ?? `Line${index + 1}`;
      initialLastActive[sf] = lastActiveTime[sf] ?? null;
    });

    setAllocations(initialAllocations);
    setLineSelections(initialLines);
    setLastActiveTime(initialLastActive);

    // fetch capacities but preserve existing remaining capacities
    fetchCapacities(shopfloors);

    return {
      ProductionScheduleID: order.ProductionScheduleID || order.OrderID,
      Product: { MaterialID: materialId, Description: description },
      Quantity: quantity,
      ShopFloors: shopfloors,
      Allocations: initialAllocations,
      Lines: initialLines,
    };
  };

  const isActive = (timestamp, timeoutSec = 5) => {
    if (!timestamp) return false;
    return (new Date() - new Date(timestamp)) / 1000 <= timeoutSec;
  };

  // ===== Poll ERP orders & heartbeat =====
  useEffect(() => {
    const pollData = async () => {
      try {
        const order = await fetchLatestOrder();
        if (order) {
          const currentId = order.ProductionScheduleID || order.OrderID;
          if (currentId !== lastOrderIdRef.current) {
            lastOrderIdRef.current = currentId;
            const transformed = normalizeOrder(order);
            if (transformed) setLatestOrder(transformed);
          }
        }

        const heartbeat = await fetchShopfloorStatus();
        if (latestOrder && heartbeat) {
          const updated = {};
          latestOrder.ShopFloors.forEach(sf => {
            updated[sf] = heartbeat[sf.toLowerCase()]?.lastActive || lastActiveTime[sf] || null;
          });
          setLastActiveTime(updated);
        }
      } catch (err) {
        console.error(err);
      }
    };

    pollData();
    const interval = setInterval(pollData, 1000);
    return () => clearInterval(interval);
  }, [latestOrder, lastActiveTime]);

  // ===== Fetch MES-accepted orders for display =====
  useEffect(() => {
    const fetchMesAccepted = async () => {
      try {
        const res = await fetch("http://localhost:4000/mes-accepted-orders");
        const data = await res.json();
        setMesAcceptedOrders(data);
      } catch {
        setMesAcceptedOrders([]);
      }
    };
    fetchMesAccepted();
    const interval = setInterval(fetchMesAccepted, 2000);
    return () => clearInterval(interval);
  }, []);

  // ===== Allocation Change =====
  const handleChange = (e, sf) => {
    const value = Number(e.target.value);
    const prevAlloc = allocations[sf] ?? 0;
    const delta = value - prevAlloc;

    if (delta > remainingCapacities[sf]) {
      setError(`Allocation for ${sf} exceeds remaining capacity`);
      return;
    }

    setError("");
    setAllocations(prev => ({ ...prev, [sf]: value }));

    const updatedRemaining = { ...remainingCapacities, [sf]: remainingCapacities[sf] - delta };
    setRemainingCapacities(updatedRemaining);
    localStorage.setItem("remainingCapacities", JSON.stringify(updatedRemaining));
  };

  // ===== Line Selection =====
  const handleLineSelect = (e, sf) => {
    setLineSelections(prev => ({ ...prev, [sf]: e.target.value }));
  };

  // ===== Submit Allocation =====
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!latestOrder) return;

    const total = Object.keys(allocations)
      .filter(sf => isActive(lastActiveTime[sf]))
      .reduce((sum, sf) => sum + allocations[sf], 0);

    if (total !== latestOrder.Quantity?.Requested) {
      setError(`Allocation mismatch! Total = ${total}, requested = ${latestOrder.Quantity?.Requested}`);
      setSuccess("");
      return;
    }

    try {
      await allocateOrder({
        OrderID: latestOrder.ProductionScheduleID,
        MaterialID: latestOrder.Product?.MaterialID,
        allocations,
        lineSelections,
      });
      setSuccess("Allocations submitted successfully!");
      setError("");
    } catch {
      setError("Error submitting allocations. Try again.");
      setSuccess("");
    }
  };

  // ===== Time Formatter =====
  const formatTimeAgo = (timestamp) => {
    if (!timestamp) return "-";
    const seconds = Math.floor((Date.now() - new Date(timestamp)) / 1000);
    if (seconds < 60) return `${seconds}s ago`;
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
    return `${Math.floor(seconds / 86400)}d ago`;
  };

  // ===== Reset Week =====
  const handleResetWeek = () => {
    setAllocations({});
    setLineSelections({});
    setCapacities({});
    setRemainingCapacities({});
    setLastActiveTime({});
    setLatestOrder(null);
    localStorage.removeItem("remainingCapacities");
    setSuccess("Capacities reset for the week.");
    setError("");
  };

  return (
    <div className="mes-container">
      <h2 className="mes-title">MES - Allocate ERP Orders</h2>
      <button
        onClick={() => window.location.href = "/mes-reports"}
        className="mes-report-btn"
      >
        MES Reports
      </button>
      <button onClick={handleResetWeek} className="mes-reset-btn">Reset Week</button>

      {!latestOrder ? (
        <p className="mes-waiting">Waiting for latest ERP order...</p>
      ) : (
        <form onSubmit={handleSubmit} className="mes-form">
          <h3 className="mes-subtitle">ERP Order Details</h3>
          <p><b>Order ID:</b> {latestOrder.ProductionScheduleID}</p>
          <p><b>Material:</b> {latestOrder.Product?.MaterialID} ({latestOrder.Product?.Description})</p>
          <p><b>Requested Quantity:</b> {latestOrder.Quantity?.Requested} {latestOrder.Quantity?.Unit}</p>

          <h3 className="mes-subtitle">Allocate Targets to Shopfloors</h3>
          <table className="mes-table">
            <thead>
              <tr>
                <th>Shopfloor</th>
                <th>Capacity</th>
                <th>Remaining</th>
                <th>Allocation</th>
                <th>Assigned Line</th>
                <th>Status</th>
                <th>Last Active</th>
              </tr>
            </thead>
            <tbody>
              {latestOrder.ShopFloors.map(sf => {
                const active = isActive(lastActiveTime[sf]);
                // Show MES accepted message if this order is MES-accepted
                const isMesAccepted = mesAcceptedOrders.includes(latestOrder.ProductionScheduleID);
                return (
                  <tr key={sf} className={active ? "active-row" : "inactive-row"}>
                    <td>{sf}</td>
                    <td>{capacities[sf] ?? "-"}</td>
                    <td>{remainingCapacities[sf] ?? "-"}</td>
                    <td>
                      <input
                        type="number"
                        min="0"
                        value={allocations[sf]}
                        onChange={e => handleChange(e, sf)}
                        disabled={!active}
                        className="allocation-input"
                      />
                    </td>
                    <td>
                      <select
                        value={lineSelections[sf]}
                        onChange={e => handleLineSelect(e, sf)}
                        disabled={!active}
                        className="line-select"
                      >
                        {["Line1","Line2","Line3","Line4","Line5"].map(line => (
                          <option key={line} value={line}>{line}</option>
                        ))}
                      </select>
                    </td>
                    <td className={active ? "status-active" : "status-inactive"}>
                      {active ? "Active" : "Inactive"}
                      {isMesAccepted && (
                        <span style={{ color: "green", marginLeft: 8, fontWeight: 600 }}>
                          (Order {latestOrder.ProductionScheduleID} has been accepted by MES)
                        </span>
                      )}
                    </td>
                    <td>{formatTimeAgo(lastActiveTime[sf])}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {error && <p className="mes-error">{error}</p>}
          {success && <p className="mes-success">{success}</p>}

          <button type="submit" className="mes-submit-btn">Submit Allocation</button>
        </form>
      )}
    </div>
  );
}

export default MES;
