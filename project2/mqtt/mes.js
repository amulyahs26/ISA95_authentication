// ...existing code...
// ===== Dependencies =====
const express = require("express");
const cors = require("cors");
const mqtt = require("mqtt");
const { MongoClient } = require("mongodb");

// ===== Express Setup =====
const app = express();
const PORT = 4000;
app.use(cors({ origin: "http://localhost:3000" }));
app.use(express.json());

// ===== MQTT Setup =====
const client = mqtt.connect("mqtt://localhost:1883");

// ===== MongoDB Setup =====
const mongoUrl = "mongodb://localhost:27017";
const dbName = "ISA95_Factory";
let db, reportsCollection;

MongoClient.connect(mongoUrl)
  .then(client => {
    console.log("✅ Connected to MongoDB");
    db = client.db(dbName);
    reportsCollection = db.collection("reports");
  })
  .catch(err => console.error("MongoDB connection error:", err));

// ===== Shopfloors =====
const SHOPFLOORS = [
  { id: "shopfloor1", url: "http://localhost:5101" },
  { id: "shopfloor2", url: "http://localhost:5102" },
  { id: "shopfloor3", url: "http://localhost:5103" },
  { id: "shopfloor4", url: "http://localhost:5104" },
  { id: "shopfloor5", url: "http://localhost:5105" },
];

// ===== In-memory storage =====
let currentOrder = null;
let orders = [];
const reportsBuffer = {}; // for buffered reports (existing logic)

// ===== Initialize or Restore Shopfloor Status =====
async function initShopfloorStatus(orderID) {
  for (const sf of SHOPFLOORS) {
    try {
      const existing = await reportsCollection.findOne({
        ShopFloorID: sf.id,
        OrderID: orderID,
        type: "shopfloor_status",
      });

      if (existing) {
        console.log(`✅ Restored shopfloor status for ${sf.id} from MongoDB`);
        continue;
      }

      const res = await fetch(`${sf.url}/getCapacity?orderID=${orderID}`);
      if (!res.ok) throw new Error(`Status ${res.status}`);

      const data = await res.json();
      const remaining = data.remaining ?? data.capacity ?? 0;

      await reportsCollection.insertOne({
        ShopFloorID: sf.id,
        Capacity: data.capacity ?? 0,
        Remaining: remaining,
        OrderID: orderID,
        LastActive: null,
        type: "shopfloor_status",
      });

      console.log(
        `✅ Initialized shopfloor status for ${sf.id} with remaining=${remaining}`
      );
    } catch (err) {
      console.error(`❌ Error fetching capacity from ${sf.id}:`, err.message);

      await reportsCollection.insertOne({
        ShopFloorID: sf.id,
        Capacity: 0,
        Remaining: 0,
        OrderID: orderID,
        LastActive: null,
        type: "shopfloor_status",
      });
      console.log(`⚠️ Initialized ${sf.id} with remaining=0 as fallback`);
    }
  }
}

// ===== MQTT Handlers =====
client.on("connect", () => {
  console.log("✅ MES connected to MQTT broker");
  client.subscribe("mes/order");         // ERP -> MES order
  client.subscribe("shopfloor/report");  // Shopfloors -> MES reports
  client.subscribe("shopfloor/capacity"); // Shopfloors -> MES capacity heartbeat
});

client.on("message", async (topic, message) => {
  if (topic === "mes/order") {
    const order = JSON.parse(message.toString());
    console.log("\nMES Received Production Order from ERP:", order);

    currentOrder = order;
    orders.push({ ...order, timestamp: new Date().toISOString() });

    initShopfloorStatus(order.ProductionScheduleID || order.OrderID);
  }

  if (topic === "shopfloor/report") {
    const report = JSON.parse(message.toString());
    console.log(`\nMES Received Report from ${report.ShopFloorID}:`, report);

    try {
      const orderId = report.OrderID || report.ProductionScheduleID;
      const sfId = (report.ShopFloorID || "").toLowerCase();

      // Find latest allocation doc for this order
      const allocationDoc = await reportsCollection.findOne(
        { type: "allocation", OrderID: orderId },
        { sort: { timestamp: -1 } }
      );

      const allocatedAmount = allocationDoc?.allocations?.[sfId] ?? 0;
      const isAllocated = Number(allocatedAmount) > 0;

      const docToInsert = { ...report, type: isAllocated ? "report" : "report_unallocated" };
      await reportsCollection.insertOne(docToInsert);
      console.log(
        isAllocated
          ? "Report stored in MongoDB (allocated)"
          : `Report stored as 'report_unallocated' (no allocation found for ${sfId} on order ${orderId})`
      );
    } catch (err) {
      console.error("Failed to insert report into MongoDB:", err);
    }

    // Buffer logic removed: Combined report is now only generated after all shopfloor reports are explicitly accepted or rejected via /updateMESStatus.
  }
});

// ===== Generate Combined Report when all MES accepted =====
const { getUserIdForOrder } = require("./lib/authdb");
async function generateAndSendCombinedReport(orderId) {
  try {
    // Fetch all accepted/rejected shopfloor reports for this order
    const reports = await reportsCollection.find({
      $or: [
        { OrderID: orderId },
        { ProductionScheduleID: orderId }
      ],
      type: "report",
      MESStatus: { $in: ["Accepted", "Rejected"] }
    }).toArray();

    // If no accepted/rejected reports yet, do nothing
    if (!reports || reports.length === 0) {
      console.log(`⚠️ No accepted/rejected reports yet for ${orderId}`);
      return;
    }

    // Deduplicate by ShopFloorID, keep the latest (by timestamp)
    const deduped = {};
    for (const r of reports) {
      if (!deduped[r.ShopFloorID] || new Date(r.timestamp) > new Date(deduped[r.ShopFloorID].timestamp)) {
        deduped[r.ShopFloorID] = r;
      }
    }
    // Split by decision
    const latestReports = Object.values(deduped);
    const acceptedReports = latestReports.filter(r => r.MESStatus === "Accepted");
    const rejectedReports = latestReports.filter(r => r.MESStatus === "Rejected");

    // Totals rule:
    // - Produced: sum of Accepted Produced
    // - Defective: sum of Accepted Defective + sum of (Produced + Defective) for Rejected
    const producedTotal = acceptedReports.reduce((sum, r) => sum + (Number(r.Produced) || 0), 0);
    const rejectedAsDefective = rejectedReports.reduce((sum, r) => sum + (Number(r.Produced) || 0) + (Number(r.Defective) || 0), 0);
    const defectiveTotal =
      acceptedReports.reduce((sum, r) => sum + (Number(r.Defective) || 0), 0) +
      rejectedAsDefective;

    // Collect equipment names from accepted reports (shopfloors)
    const equipmentList = acceptedReports
      .map(r => r.Equipment || r.EquipmentUsed)
      .filter(e => e !== undefined && e !== null && e !== "");

    // Always fetch userId from authDB.orders (ERP DB)
    let userId = null;
    try {
      userId = await getUserIdForOrder(orderId);
    } catch (err) {
      console.error("[MES] Error fetching userId from authDB.orders:", err);
    }

    // Build combined report
    const combined = {
      ProductionScheduleID: orderId,
      Status: "Completed",
      Quantity: {
        Produced: producedTotal,
        Defective: defectiveTotal,
        Unit: "bottles",
      },
      EquipmentUsed: equipmentList,
      timestamp: new Date().toISOString(),
      userId: userId || null,
    };

    // Mark order as accepted by MES (for frontend display)
    await reportsCollection.updateOne(
      { ProductionScheduleID: orderId },
      { $set: { MESAccepted: true } },
      { upsert: true }
    );

    // Publish to ERP via MQTT
    client.publish("mes/report", JSON.stringify(combined));

    // Store combined report in MongoDB
    await reportsCollection.insertOne({ ...combined, type: "combined_report" });

    console.log("✅ Combined report generated & sent to ERP (Accepted only):", combined);

  } catch (err) {
    console.error("❌ Failed to generate/send combined report:", err);
  }
}


// ===== Express API =====
app.post("/order", (req, res) => {
  const order = { ...req.body, timestamp: new Date().toISOString() };
  console.log("MES HTTP /order received:", order);
  orders.push(order);
  initShopfloorStatus(order.ProductionScheduleID || order.OrderID);
  res.status(201).json({ message: "Order received", order });
});

app.get("/order/latest", (req, res) => {
  if (orders.length === 0) return res.status(404).json({ error: "No orders yet" });
  res.json(orders[orders.length - 1]);
});

app.post("/allocate", async (req, res) => {
  try {
    const { OrderID, allocations, MaterialID, lineSelections } = req.body;
    if (!OrderID || !allocations || !lineSelections) {
      return res.status(400).json({ error: "Invalid request" });
    }

    // ✅ SAVE ALLOCATION DOCUMENT FIRST (before sending instructions)
    const allocationDoc = { OrderID, allocations, lineSelections, timestamp: new Date().toISOString(), Status: "Allocated", type: "allocation" };
    await reportsCollection.insertOne(allocationDoc);
    console.log("✅ Allocation document saved to MongoDB");

    // Now send instructions to shopfloors (upsert shopfloor_status if missing)
    for (const [sf, target] of Object.entries(allocations)) {
      const sfKey = sf.toLowerCase();
      const nowIso = new Date().toISOString();

      let sfStatus = await reportsCollection.findOne({ ShopFloorID: sfKey, OrderID, type: "shopfloor_status" });

      // If no status exists, create a minimal one so we don't skip sending instructions
      if (!sfStatus) {
        await reportsCollection.insertOne({
          ShopFloorID: sfKey,
          OrderID,
          type: "shopfloor_status",
          Capacity: 0,
          Remaining: typeof target === 'number' ? Math.max(0, target) : 0,
          LastActive: nowIso,
          timestamp: nowIso,
        });
        sfStatus = await reportsCollection.findOne({ ShopFloorID: sfKey, OrderID, type: "shopfloor_status" });
        console.log(`ℹ️ Created missing shopfloor_status for ${sfKey} on order ${OrderID}`);
      }

      // Update remaining (clamp, do not block)
      const dec = Number(target) || 0;
      const newRemaining = Math.max(0, (Number(sfStatus.Remaining) || 0) - dec);
      await reportsCollection.updateOne(
        { ShopFloorID: sfKey, OrderID, type: "shopfloor_status" },
        { $set: { Remaining: newRemaining, LastActive: nowIso, timestamp: nowIso } }
      );

      const updatedStatus = await reportsCollection.findOne({ ShopFloorID: sfKey, OrderID, type: "shopfloor_status" });

      const instruction = {
        OrderID,
        MaterialID,
        Target: target,
        Equipment: lineSelections[sf],
        ShopFloorID: sfKey,
        Remaining: updatedStatus ? updatedStatus.Remaining : null,
      };

      client.publish("shopfloor/instruction", JSON.stringify(instruction), { qos: 1 }, err => {
        if (err) console.error(`Failed to send instruction to ${sf}:`, err);
        else console.log(`Instruction sent to ${sf}:`, instruction);
      });
    }

    res.json({ message: "Allocation processed & instructions sent", allocations, lineSelections });
  } catch (err) {
    console.error("Allocation error:", err);
    res.status(500).json({ error: "Failed to allocate order" });
  }
});

app.get("/shopfloor/status", async (req, res) => {
  const orderID = req.query.orderID;
  if (!orderID) return res.status(400).json({ error: "Missing orderID" });

  try {
    const status = await reportsCollection.find({ OrderID: orderID, type: "shopfloor_status" }).toArray();
    res.json(status);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch shopfloor status" });
  }
});

// MES backend update MESStatus endpoint
app.post("/updateMESStatus", async (req, res) => {
  const { shopfloorId, orderId, status } = req.body;

  if (!shopfloorId || !orderId || !status)
    return res.status(400).json({ success: false, message: "Missing data" });


  try {
    // Enforce immutability: if MESStatus already set for this shopfloor/order, do not change it
    const existingWithDecision = await reportsCollection.findOne({
      ShopFloorID: shopfloorId,
      $or: [{ ProductionScheduleID: orderId }, { OrderID: orderId }],
      type: "report",
      MESStatus: { $in: ["Accepted", "Rejected"] },
    });

    if (existingWithDecision) {
      return res.status(409).json({ success: false, message: `Decision already made for ${shopfloorId} on ${orderId}: ${existingWithDecision.MESStatus}` });
    }

    // First-time decision: set MESStatus
    const reportResult = await reportsCollection.updateMany(
      { ShopFloorID: shopfloorId, $or: [{ ProductionScheduleID: orderId }, { OrderID: orderId }], type: "report" },
      { $set: { MESStatus: status } }
    );

    // Also update in shopfloor_status for completeness (optional, not used for combined report)
    await reportsCollection.updateMany(
      { ShopFloorID: shopfloorId, $or: [{ ProductionScheduleID: orderId }, { OrderID: orderId }], type: "shopfloor_status" },
      { $set: { MESStatus: status } }
    );

    // Notify the specific shopfloor of MES acceptance or rejection
    if (status === "Accepted" || status === "Rejected") {
      // Find the shopfloor URL from SHOPFLOORS
      let sf = null;
      if (Array.isArray(SHOPFLOORS)) {
        sf = SHOPFLOORS.find(s => s.id === shopfloorId);
      }
      if (sf && sf.url) {
        try {
          const msg = status === "Accepted"
            ? `Order ${orderId} is accepted by MES`
            : `Order ${orderId} is rejected by MES`;
          await fetch(`${sf.url}/mes-accepted`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ orderId, message: msg, status })
          });
          console.log(`✅ Notified ${shopfloorId} that order ${orderId} is ${status.toLowerCase()} by MES`);
        } catch (notifyErr) {
          console.error(`❌ Failed to notify ${shopfloorId} for MES ${status.toLowerCase()}:`, notifyErr);
        }
      }
    }

    if (reportResult.modifiedCount > 0) {
      res.json({ success: true, message: "MESStatus updated in report(s)" });
    } else {
      res.status(404).json({ success: false, message: "Report not found for this shopfloor/order" });
    }

    // ✅ Trigger combined report only when all allocated shopfloors are Accepted
    const shopfloorReports = await reportsCollection
      .find({
        $or: [ { OrderID: orderId }, { ProductionScheduleID: orderId } ],
        type: "report"
      })
      .toArray();

    // Debug: print all shopfloorReports for this order
    console.log(`\n[DEBUG] Checking combined report trigger for order ${orderId}`);
    console.log(`[DEBUG] Found ${shopfloorReports.length} shopfloor reports:`);
    shopfloorReports.forEach(r => {
      console.log(`[DEBUG] ShopFloorID: ${r.ShopFloorID}, MESStatus: ${r.MESStatus}`);
    });

    // Deduplicate by ShopFloorID, keep the latest (by timestamp)
    const deduped = {};
    for (const r of shopfloorReports) {
      if (!deduped[r.ShopFloorID] || new Date(r.timestamp) > new Date(deduped[r.ShopFloorID].timestamp)) {
        deduped[r.ShopFloorID] = r;
      }
    }
    const uniqueReports = Object.values(deduped);
    console.log(`[DEBUG] After deduplication, found ${uniqueReports.length} unique shopfloor reports:`);
    uniqueReports.forEach(r => {
      console.log(`[DEBUG] ShopFloorID: ${r.ShopFloorID}, MESStatus: ${r.MESStatus}`);
    });

    // Determine allocated shopfloors for this order
    const allocationDoc = await reportsCollection.findOne(
      { type: "allocation", OrderID: orderId },
      { sort: { timestamp: -1 } }
    );
    const allocations = allocationDoc?.allocations || {};
    const allocatedFloors = Object.keys(allocations).filter(sf => Number(allocations[sf]) > 0);

    if (allocatedFloors.length === 0) {
      console.log(`[DEBUG] No allocated shopfloors for order ${orderId}. Skipping combined report generation.`);
      return; // nothing to do
    }

    // Filter unique reports to only allocated floors
    const allocatedReports = uniqueReports.filter(r => allocatedFloors.includes((r.ShopFloorID || '').toLowerCase()));

    // Trigger combined report when all allocated floors have a decision (Accepted or Rejected)
    // The combined report will sum only the Accepted reports inside generateAndSendCombinedReport()
    if (
      allocatedReports.length === allocatedFloors.length &&
      allocatedReports.every(r => r.MESStatus === "Accepted" || r.MESStatus === "Rejected")
    ) {
      console.log(`[DEBUG] All allocated shopfloors have decisions (Accepted/Rejected). Generating combined (Accepted-only totals).`);
      await generateAndSendCombinedReport(orderId);
    } else {
      console.log(`[DEBUG] Combined not generated. Condition failed: waiting for all allocated floors to decide.`);
    }

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to update MESStatus" });
  }
});

app.get("/reports", async (req, res) => {
  try {
    if (!reportsCollection) return res.status(503).json({ error: "Database not ready" });
    const reports = await reportsCollection.find({}).sort({ timestamp: -1 }).toArray();
    res.json(reports);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch reports" });
  }
});

// Delete selected in-progress shopfloor reports
app.post("/reports/delete", async (req, res) => {
  try {
    if (!reportsCollection) return res.status(503).json({ success: false, message: "Database not ready" });
    const { items } = req.body || {};
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: "No items provided" });
    }

    // Build filters for a single batched delete
    const filters = items
      .map((it) => {
        const shopfloorId = (it.shopfloorId || "").toLowerCase();
        const orderId = it.orderId;
        if (!shopfloorId || !orderId) return null;
        return {
          type: "report",
          ShopFloorID: shopfloorId,
          $or: [{ OrderID: orderId }, { ProductionScheduleID: orderId }],
          // Status not completed (also matches missing fields)
          Status: { $ne: "Completed" },
        };
      })
      .filter(Boolean);

    if (filters.length === 0) return res.json({ success: true, deletedCount: 0 });

    const delRes = await reportsCollection.deleteMany({ $or: filters });
    const deletedTotal = delRes.deletedCount || 0;

    res.json({ success: true, deletedCount: deletedTotal });
  } catch (err) {
    console.error("/reports/delete error:", err?.message || err);
    res.status(500).json({ success: false, message: "Failed to delete reports" });
  }
});

app.get("/reports/latest", async (req, res) => {
  try {
    if (!reportsCollection) return res.status(503).json({ error: "Database not ready" });
    const latest = await reportsCollection.findOne({}, { sort: { timestamp: -1 } });
    res.json(latest);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch latest report" });
  }
});

// ===== Start Server =====
app.listen(PORT, () => console.log(`MES API running at http://localhost:${PORT}`));

// ===== Combined Reports by User Endpoint =====
app.get("/combined-reports/user/:userId", async (req, res) => {
  const { userId } = req.params;
  if (!userId) return res.status(400).json({ error: "Missing userId" });
  try {
    if (!reportsCollection) return res.status(503).json({ error: "Database not ready" });
    // Find combined reports for this user, newest first
    const reports = await reportsCollection
      .find({ type: "combined_report", userId: userId })
      .sort({ timestamp: -1 })
      .toArray();
    res.json(reports);
  } catch (err) {
    console.error("Failed to fetch combined reports for user:", err);
    res.status(500).json({ error: "Failed to fetch combined reports" });
  }
});
