const API_URL = "http://localhost:4000";
const HEARTBEAT_URL = "http://localhost:4001"; // Heartbeat server

// ===== Fetch All Shopfloor Reports =====
export async function fetchReports(source = "mongo") {
  try {
    const response = await fetch(`${API_URL}/reports?source=${source}`);
    if (!response.ok) throw new Error(`Failed to fetch reports: ${response.statusText}`);
    return await response.json();
  } catch (error) {
    console.error("Error fetching reports:", error);
    return [];
  }
}

// ===== Fetch Latest Shopfloor Report =====
export async function fetchLatestReport(source = "mongo") {
  try {
    const response = await fetch(`${API_URL}/reports/latest?source=${source}`);
    if (!response.ok) throw new Error(`Failed to fetch latest report: ${response.statusText}`);
    return await response.json();
  } catch (error) {
    console.error("Error fetching latest report:", error);
    return null;
  }
}

// ===== Fetch Latest ERP Order =====
export async function fetchLatestOrder() {
  try {
    const response = await fetch(`${API_URL}/order/latest`);
    if (!response.ok) throw new Error(`Failed to fetch latest order: ${response.statusText}`);
    return await response.json();
  } catch (error) {
    console.error("Error fetching latest order:", error);
    return null;
  }
}

// ===== Submit Allocations to Backend =====
export async function allocateOrder({ OrderID, MaterialID, allocations, lineSelections }) {
  try {
    if (!OrderID || !MaterialID || !allocations || !lineSelections) {
      throw new Error("Missing required allocation fields");
    }

    const payload = { OrderID, MaterialID, allocations, lineSelections };

    const response = await fetch(`${API_URL}/allocate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Failed to submit allocation: ${response.status} ${errText}`);
    }

    return await response.json();
  } catch (error) {
    console.error("Error submitting allocation:", error);
    return null;
  }
}

// ===== Fetch Current Shopfloor Heartbeat Status =====
export async function fetchShopfloorStatus() {
  try {
    const response = await fetch(`${HEARTBEAT_URL}/status`);
    if (!response.ok) throw new Error(`Failed to fetch shopfloor status: ${response.statusText}`);
    return await response.json(); // { shopfloor1: {active, lastActive}, ... }
  } catch (error) {
    console.error("Error fetching shopfloor status:", error);
    return {};
  }
}
